import { existsSync, readFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import Fastify, { type FastifyInstance } from 'fastify';
import pino, { type Logger } from 'pino';
import { MAX_PLAYERS } from '@ichnos/engine';
import type { RoomSummaryResponse } from '@ichnos/protocol';
import { loadConfig, type ServerConfig } from './config.js';
import { openDatabase, type DatabaseHandle } from './db.js';
import { EventLog } from './event-log.js';
import { createMetrics, type ServerMetrics } from './metrics.js';
import { RoomManager } from './room-manager.js';
import { WsGateway } from './ws-gateway.js';

const MIME_TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

export interface IchnosServer {
  readonly app: FastifyInstance;
  readonly config: ServerConfig;
  readonly dbHandle: DatabaseHandle;
  readonly eventLog: EventLog;
  readonly roomManager: RoomManager;
  readonly wsGateway: WsGateway;
  readonly metrics: ServerMetrics;
  readonly logger: Logger;
  drainAndClose(reconnectAfterMs?: number): Promise<void>;
}

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&':
        return '&amp;';
      case '<':
        return '&lt;';
      case '>':
        return '&gt;';
      case '"':
        return '&quot;';
      default:
        return '&#39;';
    }
  });
}

function renderOgSvg(code: string): string {
  const safe = escapeHtml(code.toUpperCase().slice(0, 5));
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">
  <rect width="1200" height="630" fill="#09090b"/>
  <rect x="48" y="48" width="1104" height="534" rx="24" fill="#18181b" stroke="#27272a" stroke-width="2"/>
  <text x="600" y="210" font-family="ui-monospace, monospace" font-size="64" font-weight="700" fill="#f4f4f5" text-anchor="middle">ichnos</text>
  <text x="600" y="268" font-family="ui-sans-serif, system-ui, sans-serif" font-size="28" fill="#a1a1aa" text-anchor="middle">Follow the traces. Find the word.</text>
  <text x="600" y="390" font-family="ui-monospace, monospace" font-size="96" font-weight="700" letter-spacing="18" fill="#0d9488" text-anchor="middle">${safe}</text>
  <rect x="420" y="455" width="56" height="56" rx="8" fill="#0d9488"/>
  <rect x="492" y="455" width="56" height="56" rx="8" fill="#f59e0b"/>
  <rect x="564" y="455" width="56" height="56" rx="8" fill="#3f3f46"/>
  <rect x="636" y="455" width="56" height="56" rx="8" fill="#0d9488"/>
  <rect x="708" y="455" width="56" height="56" rx="8" fill="#0d9488"/>
</svg>`;
}

export function createIchnosServer(overrides: Partial<ServerConfig> = {}): IchnosServer {
  const config = { ...loadConfig(), ...overrides };
  const logger = pino({ level: config.logLevel });
  const metrics = createMetrics();
  const dbHandle = openDatabase(config.dbPath);
  const eventLog = new EventLog(dbHandle);
  const roomManager = new RoomManager(eventLog, logger, metrics, config.maxRooms);
  const restored = roomManager.replayUnfinishedRooms();
  if (restored > 0) {
    logger.info({ restored }, 'replayed unfinished rooms from event log');
  }

  const wsGateway = new WsGateway(config, roomManager, logger, metrics);
  const app = Fastify({ logger: false });

  app.get('/healthz', () => ({ status: 'ok' }));

  app.get('/metrics', async (req, reply) => {
    if (config.metricsToken !== undefined) {
      const auth = req.headers.authorization;
      if (auth !== `Bearer ${config.metricsToken}`) {
        return reply.code(401).send({ error: 'unauthorized' });
      }
    }
    reply.header('content-type', metrics.registry.contentType);
    return metrics.registry.metrics();
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code/summary', (req, reply) => {
    const code = req.params.code.toUpperCase();
    const room = roomManager.getByCode(code);
    if (room !== undefined) {
      const summary: RoomSummaryResponse = {
        code: room.code,
        phase: room.state.phase,
        playerCount: Object.keys(room.state.players).length,
        maxPlayers: MAX_PLAYERS,
      };
      return summary;
    }
    const stored = eventLog.getRoomByCode(code);
    if (stored === undefined) {
      return reply.code(404).send({ error: 'room_not_found' });
    }
    const summary: RoomSummaryResponse = {
      code: stored.code,
      phase: stored.phase as RoomSummaryResponse['phase'],
      playerCount: 0,
      maxPlayers: MAX_PLAYERS,
    };
    return summary;
  });

  app.get<{ Params: { code: string } }>('/og/:code.svg', (req, reply) => {
    reply.header('content-type', 'image/svg+xml; charset=utf-8');
    return renderOgSvg(req.params.code);
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code/history', (req, reply) => {
    const code = req.params.code.toUpperCase();
    const room = roomManager.getByCode(code);
    const stored = eventLog.getRoomByCode(code);
    const roomId = room?.roomId ?? stored?.roomId;
    if (roomId === undefined) {
      return reply.code(404).send({ error: 'room_not_found' });
    }
    const matches = eventLog.getMatchHistory(roomId);
    return { roomId, code, matches };
  });

  app.get<{ Params: { code: string } }>('/api/rooms/:code/replay', (req, reply) => {
    const code = req.params.code.toUpperCase();
    const room = roomManager.getByCode(code);
    const stored = eventLog.getRoomByCode(code);
    const roomId = room?.roomId ?? stored?.roomId;
    if (roomId === undefined) {
      return reply.code(404).send({ error: 'room_not_found' });
    }
    if (room !== undefined && room.state.phase !== 'SERIES_COMPLETE') {
      return reply.code(409).send({ error: 'series_not_complete' });
    }
    const entries = eventLog.getEventsAfter(roomId, 0);
    const players: Record<string, { name: string; avatar: string }> = {};
    if (stored !== undefined) {
      players[stored.hostId] = { name: stored.hostName, avatar: stored.hostAvatar ?? '🐺' };
    }
    if (room !== undefined) {
      for (const [pid, info] of Object.entries(room.state.players)) {
        players[pid] = { name: info.name, avatar: info.avatar ?? '🐺' };
      }
    }
    const events = entries
      .map((e) => ({ seq: e.seq, env: eventLog.parseLogEnvelope(e), createdAt: e.createdAt }))
      .filter((e) => e.env.kind === 'emitted' || e.env.kind === 'chat')
      .map((e) => {
        const data = e.env.data as {
          type?: string;
          playerId?: string;
          name?: string;
          avatar?: string;
        };
        if (data.type === 'internal.round.secret') return null;
        if (
          data.type === 'player.joined' &&
          data.playerId !== undefined &&
          data.name !== undefined
        ) {
          players[data.playerId] = { name: data.name, avatar: data.avatar ?? '🐺' };
        }
        // Strip guessed words from timeline events so only color patterns & timings are exposed.
        if (data.type === 'guess.accepted') {
          const rest = Object.fromEntries(
            Object.entries(e.env.data as Record<string, unknown>).filter(([k]) => k !== 'word'),
          );
          return { seq: e.seq, kind: e.env.kind, data: rest, createdAt: e.createdAt };
        }
        return { seq: e.seq, kind: e.env.kind, data: e.env.data, createdAt: e.createdAt };
      })
      .filter((e) => e !== null);
    return { roomId, code, players, events };
  });

  const staticDir = config.staticDir;
  if (staticDir !== undefined && existsSync(staticDir)) {
    const indexHtmlPath = join(staticDir, 'index.html');
    const indexHtml = existsSync(indexHtmlPath) ? readFileSync(indexHtmlPath, 'utf8') : undefined;

    app.get<{ Params: { code: string } }>('/r/:code', (req, reply) => {
      if (indexHtml === undefined) return reply.code(404).send('Not built');
      const code = escapeHtml(req.params.code.toUpperCase());
      const metaTags = [
        `<meta property="og:title" content="ichnos — room ${code}" />`,
        `<meta property="og:description" content="Follow the traces. Find the word. Join room ${code}." />`,
        `<meta property="og:image" content="/og/${code}.svg" />`,
      ].join('\n    ');
      const injected = indexHtml.replace('</head>', `    ${metaTags}\n  </head>`);
      reply.header('content-type', 'text/html; charset=utf-8');
      return injected;
    });

    app.setNotFoundHandler((req, reply) => {
      const urlPath = req.url.split('?')[0] ?? '/';
      if (urlPath.startsWith('/api/') || urlPath === '/ws') {
        return reply.code(404).send({ error: 'not_found' });
      }
      const safeRel = normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const candidate = join(staticDir, safeRel);
      if (existsSync(candidate) && extname(candidate).length > 0) {
        const mime = MIME_TYPES[extname(candidate)] ?? 'application/octet-stream';
        reply.header('content-type', mime);
        return readFileSync(candidate);
      }
      if (indexHtml !== undefined) {
        reply.header('content-type', 'text/html; charset=utf-8');
        return indexHtml;
      }
      return reply.code(404).send('Not found');
    });
  }

  app.server.on('upgrade', (req, socket, head) => {
    wsGateway.handleUpgrade(req, socket, head);
  });

  const drainAndClose = async (reconnectAfterMs = 1_500): Promise<void> => {
    roomManager.broadcastDraining(reconnectAfterMs);
    await new Promise((resolve) => setTimeout(resolve, 25));
    wsGateway.closeAll();
    roomManager.shutdown();
    await app.close();
    dbHandle.close();
  };

  return {
    app,
    config,
    dbHandle,
    eventLog,
    roomManager,
    wsGateway,
    metrics,
    logger,
    drainAndClose,
  };
}
