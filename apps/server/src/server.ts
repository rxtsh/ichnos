import { createHash } from 'node:crypto';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { gzipSync } from 'node:zlib';
import Fastify, { type FastifyInstance, type FastifyReply, type FastifyRequest } from 'fastify';
import pino, { type Logger } from 'pino';
import { MAX_PLAYERS } from '@ichnos/engine';
import type { RoomSummaryResponse } from '@ichnos/protocol';
import {
  SESSION_COOKIE_NAME,
  formatSessionCookie,
  generateId,
  parseCookieHeader,
  signSessionId,
  verifySessionId,
} from './codes.js';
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

const COMPRESSIBLE_EXTS = new Set(['.html', '.js', '.css', '.json', '.svg']);
const GZIP_MIN_BYTES = 1024;
const STATIC_CACHE_MAX_ENTRIES = 32;

function acceptsGzip(req: FastifyRequest): boolean {
  const header = req.headers['accept-encoding'];
  return typeof header === 'string' && header.includes('gzip');
}

function sendBody(
  req: FastifyRequest,
  reply: FastifyReply,
  contentType: string,
  raw: Buffer,
  gzipped: Buffer | undefined,
  cacheControl: string,
): Buffer {
  reply.header('content-type', contentType);
  reply.header('cache-control', cacheControl);
  if (gzipped !== undefined) {
    reply.header('vary', 'Accept-Encoding');
    if (acceptsGzip(req)) {
      reply.header('content-encoding', 'gzip');
      return gzipped;
    }
  }
  return raw;
}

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
  <text x="600" y="210" font-family="ui-monospace, monospace" font-size="64" font-weight="700" fill="#f4f4f5" text-anchor="middle">Ichnos</text>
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
  if (
    process.env['NODE_ENV'] === 'production' &&
    overrides.cookieSecret === undefined &&
    (process.env['COOKIE_SECRET'] === undefined || process.env['COOKIE_SECRET'].length === 0)
  ) {
    logger.warn(
      'COOKIE_SECRET is not set in production; using dev default. Set it via `fly secrets set COOKIE_SECRET=...`.',
    );
  }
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

  app.get('/api/visitors', (req, reply) => {
    const cookies = parseCookieHeader(req.headers.cookie);
    const verified = verifySessionId(config.cookieSecret, cookies.get(SESSION_COOKIE_NAME));
    const visitorId = verified ?? generateId();
    if (verified === undefined) {
      const signed = signSessionId(config.cookieSecret, visitorId);
      reply.header('set-cookie', formatSessionCookie(signed, config.secureCookie));
    }
    const visitorHash = createHash('sha256').update(visitorId, 'utf8').digest('hex');
    const uniqueVisitors = eventLog.recordVisitor(visitorHash, Date.now());
    reply.header('cache-control', 'no-store');
    return { uniqueVisitors };
  });

  app.get('/robots.txt', (_req, reply) => {
    reply.header('content-type', 'text/plain; charset=utf-8');
    reply.header('cache-control', 'public, max-age=86400');
    return 'User-agent: *\nDisallow: /\n';
  });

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
    reply.header('cache-control', 'public, max-age=3600');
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

  app.get<{ Params: { code: string }; Querystring: { matchId?: string } }>(
    '/api/rooms/:code/replay',
    (req, reply) => {
      const code = req.params.code.toUpperCase();
      const room = roomManager.getByCode(code);
      const stored = eventLog.getRoomByCode(code);
      const roomId = room?.roomId ?? stored?.roomId;
      if (roomId === undefined) {
        return reply.code(404).send({ error: 'room_not_found' });
      }
      const matchIdRaw = req.query.matchId;
      const requestedMatchId =
        matchIdRaw !== undefined && /^\d+$/.test(matchIdRaw) ? Number(matchIdRaw) : undefined;
      if (
        requestedMatchId === undefined &&
        room !== undefined &&
        room.state.phase !== 'SERIES_COMPLETE'
      ) {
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
      const allEvents = entries
        .map((e) => ({ seq: e.seq, env: eventLog.parseLogEnvelope(e), createdAt: e.createdAt }))
        .filter(
          (e) =>
            e.env.kind === 'emitted' ||
            (e.env.kind === 'chat' &&
              (e.env.data as { channel?: string } | undefined)?.channel !== 'team'),
        )
        .map((e) => {
          const data = e.env.data as {
            type?: string;
            playerId?: string;
            name?: string;
            avatar?: string;
          };
          if (data.type === 'internal.round.secret' || data.type === 'hint.revealed') return null;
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
          if (data.type === 'round.settled') {
            const settledData = e.env.data as Record<string, unknown>;
            const rawBoards = settledData['boards'] as
              Readonly<Record<string, readonly Record<string, unknown>[]>> | undefined;
            const rawStandings = settledData['standings'] as
              readonly Record<string, unknown>[] | undefined;
            const maskedBoards: Record<string, readonly Record<string, unknown>[]> = {};
            if (rawBoards !== undefined) {
              for (const [ownerId, rows] of Object.entries(rawBoards)) {
                maskedBoards[ownerId] = rows.map((row) => ({ ...row, word: '' }));
              }
            }
            const sanitizedStandings =
              rawStandings !== undefined
                ? rawStandings.map((s) =>
                    Object.fromEntries(
                      Object.entries(s).filter(([k]) => k !== 'hintUsed' && k !== 'hintPenalty'),
                    ),
                  )
                : undefined;
            return {
              seq: e.seq,
              kind: e.env.kind,
              data: {
                ...settledData,
                ...(rawBoards !== undefined ? { boards: maskedBoards } : {}),
                ...(sanitizedStandings !== undefined ? { standings: sanitizedStandings } : {}),
              },
              createdAt: e.createdAt,
            };
          }
          return { seq: e.seq, kind: e.env.kind, data: e.env.data, createdAt: e.createdAt };
        })
        .filter((e) => e !== null);

      // Partition emitted events into completed series segments delimited by series.completed.
      const completedSegments: (typeof allEvents)[] = [];
      let current: typeof allEvents = [];
      for (const ev of allEvents) {
        const type = (ev.data as { type?: string }).type;
        if (type === 'series.started' || type === 'series.restarted') {
          current = [];
        }
        current.push(ev);
        if (type === 'series.completed') {
          completedSegments.push(current);
          current = [];
        }
      }

      const extractTeamLabels = (
        segment: readonly { readonly data: unknown }[],
      ): Record<string, string> => {
        const labels: Record<string, string> = {};
        for (const ev of segment) {
          const data = ev.data as {
            type?: string;
            teams?: readonly { teamId: string; label: string }[];
          };
          if (data.type === 'teams.assigned' && data.teams !== undefined) {
            for (const t of data.teams) {
              if (t.teamId.length > 0 && t.label.length > 0) {
                labels[t.teamId] =
                  t.label === 'TEAM ■'
                    ? 'Team Alpha'
                    : t.label === 'TEAM □'
                      ? 'Team Bravo'
                      : t.label;
              }
            }
          }
        }
        return labels;
      };

      if (requestedMatchId !== undefined) {
        // match_history is returned newest-first; reverse to match chronological segment order.
        const historyAsc = [...eventLog.getMatchHistory(roomId)].reverse();
        const segIdx = historyAsc.findIndex((m) => m.id === requestedMatchId);
        if (segIdx < 0 || segIdx >= completedSegments.length) {
          return reply.code(404).send({ error: 'match_not_found' });
        }
        const segment = completedSegments[segIdx] ?? [];
        const teamLabels = extractTeamLabels(segment);
        return {
          roomId,
          code,
          players,
          ...(Object.keys(teamLabels).length > 0 ? { teamLabels } : {}),
          events: segment,
        };
      }

      const latest = completedSegments[completedSegments.length - 1] ?? [];
      const teamLabels = extractTeamLabels(latest);
      return {
        roomId,
        code,
        players,
        ...(Object.keys(teamLabels).length > 0 ? { teamLabels } : {}),
        events: latest,
      };
    },
  );

  const staticDir = config.staticDir;
  if (staticDir !== undefined && existsSync(staticDir)) {
    const resolvedStatic = resolve(staticDir);
    const indexHtmlPath = join(resolvedStatic, 'index.html');
    const indexHtml = existsSync(indexHtmlPath) ? readFileSync(indexHtmlPath, 'utf8') : undefined;
    const indexBuf = indexHtml !== undefined ? Buffer.from(indexHtml, 'utf8') : undefined;
    const indexGzip =
      indexBuf !== undefined && indexBuf.length >= GZIP_MIN_BYTES ? gzipSync(indexBuf) : undefined;
    const assetCache = new Map<
      string,
      { readonly raw: Buffer; readonly gzipped: Buffer | undefined; readonly mime: string }
    >();

    app.get<{ Params: { code: string } }>('/r/:code', (req, reply) => {
      if (indexHtml === undefined) return reply.code(404).send('Not built');
      const code = escapeHtml(req.params.code.toUpperCase());
      const metaTags = [
        `<meta property="og:title" content="Ichnos — room ${code}" />`,
        `<meta property="og:description" content="Follow the traces. Find the word. Join room ${code}." />`,
        `<meta property="og:image" content="/og/${code}.svg" />`,
      ].join('\n    ');
      const injected = Buffer.from(
        indexHtml.replace('</head>', `    ${metaTags}\n  </head>`),
        'utf8',
      );
      const gz = injected.length >= GZIP_MIN_BYTES ? gzipSync(injected) : undefined;
      return sendBody(req, reply, 'text/html; charset=utf-8', injected, gz, 'no-cache');
    });

    app.setNotFoundHandler((req, reply) => {
      const urlPath = req.url.split('?')[0] ?? '/';
      if (urlPath.startsWith('/api/') || urlPath === '/ws') {
        return reply.code(404).send({ error: 'not_found' });
      }
      const safeRel = normalize(urlPath).replace(/^(\.\.(\/|\\|$))+/, '');
      const candidate = resolve(resolvedStatic, safeRel.replace(/^[/\\]+/, ''));
      const withinStatic = candidate.startsWith(resolvedStatic + sep);
      const ext = extname(candidate);
      if (withinStatic && ext.length > 0 && existsSync(candidate) && statSync(candidate).isFile()) {
        let cached = assetCache.get(candidate);
        if (cached === undefined) {
          const raw = readFileSync(candidate);
          const mime = MIME_TYPES[ext] ?? 'application/octet-stream';
          const gzipped =
            COMPRESSIBLE_EXTS.has(ext) && raw.length >= GZIP_MIN_BYTES ? gzipSync(raw) : undefined;
          cached = { raw, gzipped, mime };
          if (assetCache.size >= STATIC_CACHE_MAX_ENTRIES) {
            const oldestKey = assetCache.keys().next().value;
            if (oldestKey !== undefined) assetCache.delete(oldestKey);
          }
          assetCache.set(candidate, cached);
        }
        const cacheControl = candidate.startsWith(join(resolvedStatic, 'assets') + sep)
          ? 'public, max-age=31536000, immutable'
          : 'public, max-age=3600';
        return sendBody(req, reply, cached.mime, cached.raw, cached.gzipped, cacheControl);
      }
      if (indexBuf !== undefined) {
        return sendBody(req, reply, 'text/html; charset=utf-8', indexBuf, indexGzip, 'no-cache');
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
