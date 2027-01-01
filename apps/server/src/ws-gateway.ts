import type { IncomingMessage } from 'node:http';
import type { Duplex } from 'node:stream';
import type { Logger } from 'pino';
import { WebSocketServer, type WebSocket } from 'ws';
import {
  ClientCommandSchema,
  PROTOCOL_VERSION,
  SUBPROTOCOL,
  type ErrorCode,
} from '@ichnos/protocol';
import {
  SESSION_COOKIE_NAME,
  formatSessionCookie,
  generateId,
  parseCookieHeader,
  signResumeToken,
  signSessionId,
  verifyResumeToken,
  verifySessionId,
} from './codes.js';
import type { ServerConfig } from './config.js';
import type { ServerMetrics } from './metrics.js';
import { projectStateFor } from './projection.js';
import type { RoomActor } from './room-actor.js';
import type { RoomManager } from './room-manager.js';

interface SocketSession {
  readonly playerId: string;
  room: RoomActor | undefined;
}

const HEARTBEAT_INTERVAL_MS = 15_000;
const MAX_MISSED_PONGS = 3;

export class WsGateway {
  private readonly wss: WebSocketServer;
  private readonly sessions = new Map<WebSocket, SocketSession>();
  private readonly missedPongs = new WeakMap<WebSocket, number>();
  private readonly pendingCookies = new WeakMap<IncomingMessage, string>();
  private readonly heartbeatTimer: NodeJS.Timeout;

  constructor(
    private readonly config: ServerConfig,
    private readonly roomManager: RoomManager,
    private readonly logger: Logger,
    private readonly metrics: ServerMetrics,
  ) {
    this.wss = new WebSocketServer({
      noServer: true,
      handleProtocols: (protocols) => (protocols.has(SUBPROTOCOL) ? SUBPROTOCOL : false),
    });

    this.wss.on('headers', (headers, req) => {
      const setCookie = this.pendingCookies.get(req);
      if (setCookie !== undefined) {
        headers.push(`Set-Cookie: ${setCookie}`);
        this.pendingCookies.delete(req);
      }
    });

    // Protocol-level WS ping every 15s keeps Fly.io proxy & NATs from dropping idle sockets.
    // Closes only after 3 consecutive missed pongs (4th tick, ~60s) for mobile backgrounding.
    this.heartbeatTimer = setInterval(() => {
      for (const ws of this.sessions.keys()) {
        if (ws.readyState !== 1) continue;
        const missed = this.missedPongs.get(ws) ?? 0;
        if (missed >= MAX_MISSED_PONGS) {
          ws.terminate();
          continue;
        }
        this.missedPongs.set(ws, missed + 1);
        ws.ping();
      }
    }, HEARTBEAT_INTERVAL_MS);
    this.heartbeatTimer.unref();

    this.wss.on('connection', (ws: WebSocket, _req: IncomingMessage, playerId: string) => {
      const session: SocketSession = { playerId, room: undefined };
      this.sessions.set(ws, session);
      this.missedPongs.set(ws, 0);
      this.metrics.socketsConnected.set(this.sessions.size);

      ws.on('pong', () => {
        this.missedPongs.set(ws, 0);
      });

      ws.on('message', (data) => {
        this.missedPongs.set(ws, 0);
        const text =
          typeof data === 'string'
            ? data
            : Buffer.isBuffer(data)
              ? data.toString('utf8')
              : Array.isArray(data)
                ? Buffer.concat(data).toString('utf8')
                : Buffer.from(data).toString('utf8');
        this.onMessage(ws, session, text);
      });

      ws.on('close', () => {
        this.sessions.delete(ws);
        this.metrics.socketsConnected.set(this.sessions.size);
        const room = session.room;
        session.room = undefined;
        if (room !== undefined && !room.isDestroyed) {
          room.handleDisconnect(session.playerId, ws);
        }
      });

      ws.on('error', (err) => {
        this.logger.warn({ err, playerId }, 'websocket error');
      });
    });
  }

  handleUpgrade(req: IncomingMessage, socket: Duplex, head: Buffer): void {
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const verified = verifySessionId(this.config.cookieSecret, cookies.get(SESSION_COOKIE_NAME));
    const playerId = verified ?? generateId();
    const isNewCookie = verified === undefined;

    if (isNewCookie) {
      const signed = signSessionId(this.config.cookieSecret, playerId);
      const setCookie = formatSessionCookie(signed, this.config.secureCookie);
      this.pendingCookies.set(req, setCookie);
    }

    this.wss.handleUpgrade(req, socket, head, (ws) => {
      this.wss.emit('connection', ws, req, playerId);
    });
  }

  private sendDirectError(
    ws: WebSocket,
    code: ErrorCode,
    message: string,
    retryable = false,
  ): void {
    if (ws.readyState !== 1) return;
    ws.send(
      JSON.stringify({
        v: PROTOCOL_VERSION,
        seq: 0,
        roomId: '',
        type: 'error',
        payload: { code, message, retryable },
      }),
    );
  }

  private detachFromPreviousRoom(
    ws: WebSocket,
    session: SocketSession,
    nextRoom?: RoomActor,
  ): void {
    const prev = session.room;
    if (prev !== undefined && prev !== nextRoom) {
      if (!prev.isDestroyed) {
        prev.handleDisconnect(session.playerId, ws);
      }
      session.room = undefined;
    }
  }

  private onMessage(ws: WebSocket, session: SocketSession, raw: string): void {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(raw);
    } catch {
      this.sendDirectError(ws, 'invalid_payload', 'Invalid JSON');
      return;
    }

    if (
      typeof parsedJson === 'object' &&
      parsedJson !== null &&
      'v' in parsedJson &&
      parsedJson.v !== PROTOCOL_VERSION
    ) {
      this.sendDirectError(ws, 'protocol_version', `Expected protocol version ${PROTOCOL_VERSION}`);
      return;
    }

    const parsed = ClientCommandSchema.safeParse(parsedJson);
    if (!parsed.success) {
      this.sendDirectError(ws, 'invalid_payload', 'Command failed schema validation');
      return;
    }

    const cmd = parsed.data;
    switch (cmd.type) {
      case 'room.create': {
        const room = this.roomManager.createRoom(
          session.playerId,
          cmd.payload.name,
          cmd.payload.avatar,
        );
        if (room === undefined) {
          this.sendDirectError(ws, 'room_full', 'Server room capacity reached', true);
          return;
        }
        this.detachFromPreviousRoom(ws, session, room);
        session.room = room;
        room.attachSocket(session.playerId, ws);
        const resumeToken = signResumeToken(
          this.config.cookieSecret,
          room.roomId,
          session.playerId,
        );
        const snapshot = projectStateFor(
          room.state,
          { playerId: session.playerId, role: 'player' },
          { inactivityExpiresAt: room.inactivityExpiresAt },
        );
        if (ws.readyState === 1) {
          ws.send(
            JSON.stringify({
              v: PROTOCOL_VERSION,
              seq: room.state.seq,
              roomId: room.roomId,
              type: 'room.created',
              payload: {
                roomId: room.roomId,
                code: room.code,
                playerId: session.playerId,
                resumeToken,
                snapshot,
              },
            }),
          );
        }
        return;
      }

      case 'room.join': {
        const room = this.roomManager.getByCode(cmd.payload.code);
        if (room === undefined) {
          this.sendDirectError(ws, 'room_not_found', 'Room not found');
          return;
        }
        void room.enqueue(() => {
          if (room.isDestroyed) {
            this.sendDirectError(ws, 'room_not_found', 'Room not found');
            return;
          }
          const now = Date.now();
          const existing = room.state.players[session.playerId];
          if (existing === undefined) {
            const ownerFrames = room.applyEngineEvent(
              {
                type: 'player.join',
                playerId: session.playerId,
                name: cmd.payload.name,
                ...(cmd.payload.avatar !== undefined ? { avatar: cmd.payload.avatar } : {}),
                ...(cmd.payload.asSpectator !== undefined
                  ? { asSpectator: cmd.payload.asSpectator }
                  : {}),
              },
              { now },
              session.playerId,
            );
            // If join failed (e.g. room_full or invalid_team_size), forward the exact error without attaching socket.
            if (room.state.players[session.playerId] === undefined) {
              const errFrame = ownerFrames.find((f) => f.type === 'error');
              const errPayload = errFrame?.payload as
                { code?: ErrorCode; message?: string } | undefined;
              this.sendDirectError(
                ws,
                errPayload?.code ?? 'room_full',
                errPayload?.message ?? 'Room is full',
              );
              return;
            }
          } else if (existing.presence !== 'connected') {
            room.applyEngineEvent(
              { type: 'player.reconnected', playerId: session.playerId },
              { now },
            );
          }
          this.detachFromPreviousRoom(ws, session, room);
          session.room = room;
          room.attachSocket(session.playerId, ws);
          room.touchActivity(now);
          const resumeToken = signResumeToken(
            this.config.cookieSecret,
            room.roomId,
            session.playerId,
          );
          const role = room.state.players[session.playerId]?.role ?? 'spectator';
          const snapshot = projectStateFor(
            room.state,
            { playerId: session.playerId, role },
            {
              inactivityExpiresAt: room.inactivityExpiresAt,
              getHintForRound: (roundIndex) => room.getHintForRound(roundIndex),
            },
          );
          if (ws.readyState === 1) {
            ws.send(
              JSON.stringify({
                v: PROTOCOL_VERSION,
                seq: room.state.seq,
                roomId: room.roomId,
                type: 'snapshot',
                payload: { ...snapshot, resumeToken },
              }),
            );
          }
        });
        return;
      }

      case 'resume': {
        const room = this.roomManager.getById(cmd.payload.roomId);
        if (room === undefined) {
          this.sendDirectError(ws, 'room_not_found', 'Room not found');
          return;
        }
        if (
          !verifyResumeToken(
            this.config.cookieSecret,
            cmd.payload.roomId,
            session.playerId,
            cmd.payload.resumeToken,
          )
        ) {
          this.sendDirectError(ws, 'invalid_payload', 'Invalid resume token');
          return;
        }
        void room.enqueue(() => {
          if (room.isDestroyed) {
            this.sendDirectError(ws, 'room_not_found', 'Room not found');
            return;
          }
          if (room.state.players[session.playerId] === undefined) {
            this.sendDirectError(ws, 'room_not_found', 'You are no longer in this room');
            return;
          }
          this.detachFromPreviousRoom(ws, session, room);
          session.room = room;
          room.attachSocket(session.playerId, ws);
          const now = Date.now();
          room.touchActivity(now);
          room.applyEngineEvent(
            { type: 'player.reconnected', playerId: session.playerId },
            { now },
          );
          room.sendReplayOrSnapshot(session.playerId, cmd.payload.lastSeq, ws);
        });
        return;
      }

      case 'request_snapshot': {
        const room = session.room;
        if (room === undefined || room.isDestroyed) {
          session.room = undefined;
          this.sendDirectError(ws, 'room_not_found', 'Not in a room');
          return;
        }
        void room.enqueue(() => {
          if (room.isDestroyed) {
            session.room = undefined;
            this.sendDirectError(ws, 'room_not_found', 'Room not found');
            return;
          }
          room.touchActivity(Date.now());
          room.sendSnapshot(session.playerId, ws);
        });
        return;
      }

      case 'pong': {
        const room = session.room;
        if (room !== undefined && !room.isDestroyed) {
          room.recordPong(session.playerId, cmd.payload.t0);
        }
        return;
      }

      default: {
        const room = session.room;
        if (room === undefined || room.isDestroyed) {
          session.room = undefined;
          this.sendDirectError(ws, 'room_not_found', 'Not in a room');
          return;
        }
        if (cmd.type === 'room.leave') {
          session.room = undefined;
        }
        void room.enqueue(() => {
          if (room.isDestroyed) {
            if (session.room === room) session.room = undefined;
            return;
          }
          room.handleCommand(session.playerId, cmd.cmdId, cmd.type, cmd.payload);
        });
      }
    }
  }

  closeAll(): void {
    clearInterval(this.heartbeatTimer);
    for (const ws of this.sessions.keys()) {
      ws.close(1001, 'server shutting down');
    }
    this.wss.close();
  }
}
