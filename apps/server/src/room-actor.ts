import type { Logger } from 'pino';
import {
  PRESENCE_GRACE_MS,
  ROOM_INACTIVITY_TTL_MS,
  TEAM_LABELS,
  getPlayerTeamId,
  graceKey,
  hardCapKey,
  readyEndKey,
  reduce,
  scheduleTimer,
  suddenDeathKey,
  turnTimeoutKey,
  type Ctx,
  type DomainEvent,
  type EmittedEvent,
  type PlayerId,
  type RoomState,
  type TeamId,
  type TimerKind,
  type TimerOp,
} from '@ichnos/engine';
import type {
  ChatChannel,
  ChatMessagePayload,
  ErrorCode,
  MatchHistoryStanding,
  ReactionEmoji,
  ServerEnvelope,
} from '@ichnos/protocol';
import {
  DICT_VERSION,
  PING_INTERVAL_MS,
  createRoundSecret,
  generateSeriesSeed,
  getHintForWord,
  isValidWord,
  recordRttSample,
  selectRoundWord,
  type RoundSecret,
  type RttTrackerState,
  createRttTracker,
} from '@ichnos/words';
import type { EventLog, LogEnvelope } from './event-log.js';
import type { ServerMetrics } from './metrics.js';
import { projectFor, projectStateFor } from './projection.js';
import { RATE_LIMITS, SlidingWindowLimiter } from './rate-limit.js';
import { RoomScheduler } from './scheduler.js';

export interface ClientSocket {
  readonly bufferedAmount: number;
  readonly readyState: number;
  send(data: string): void;
  close(code?: number, reason?: string): void;
}

const WS_OPEN = 1;
const CMD_DEDUPE_LIMIT = 64;
const REACTION_COALESCE_MS = 250;
const BACKPRESSURE_DROP_REACTIONS = 64 * 1024;
const BACKPRESSURE_DROP_CHAT = 256 * 1024;

interface DedupeEntry {
  readonly cmdId: string;
  readonly frames: readonly ServerEnvelope[];
}

export interface RoomActorOptions {
  readonly initialState: RoomState;
  readonly createdAt: number;
  readonly eventLog: EventLog;
  readonly logger: Logger;
  readonly metrics: ServerMetrics;
  readonly onEmpty: (roomId: string) => void;
}

export class RoomActor {
  state: RoomState;
  private readonly secrets = new Map<number, RoundSecret>();
  private readonly sockets = new Map<PlayerId, ClientSocket>();
  private readonly graceScheduledAt = new Map<PlayerId, number>();
  private readonly rttTrackers = new Map<PlayerId, RttTrackerState>();
  private readonly dedupe = new Map<PlayerId, DedupeEntry[]>();
  private readonly reactionBuckets = new Map<
    string,
    { playerId: PlayerId; emoji: ReactionEmoji; count: number; targetPlayerId?: PlayerId }
  >();
  private reactionFlushTimer: NodeJS.Timeout | undefined;
  private pingTimer: NodeJS.Timeout | undefined;
  private readonly limiter = new SlidingWindowLimiter();
  private readonly scheduler: RoomScheduler;
  private readonly createdAt: number;
  private queue: Promise<void> = Promise.resolve();
  private emptySince: number | undefined;
  lastActivityAt: number;
  private lastPersistedActivityAt = 0;
  private readonly onEmpty: (roomId: string) => void;
  private lastEventLogSeq = 0;
  private destroyed = false;

  constructor(private readonly opts: RoomActorOptions) {
    this.state = opts.initialState;
    this.createdAt = opts.createdAt;
    this.lastActivityAt = opts.createdAt;
    this.onEmpty = opts.onEmpty;
    this.scheduler = new RoomScheduler((kind, payload, scheduledAt) => {
      void this.enqueue(() => {
        this.handleTimerFire(kind, payload, scheduledAt);
      });
    });
    this.startPingLoop();
  }

  get roomId(): string {
    return this.state.roomId;
  }

  get code(): string {
    return this.state.code;
  }

  get isDestroyed(): boolean {
    return this.destroyed;
  }

  get connectedSocketCount(): number {
    return this.sockets.size;
  }

  get emptyDurationMs(): number | undefined {
    return this.emptySince === undefined ? undefined : Date.now() - this.emptySince;
  }

  get inactivityExpiresAt(): number {
    return this.lastActivityAt + ROOM_INACTIVITY_TTL_MS;
  }

  touchActivity(now: number = Date.now(), broadcast = true): void {
    if (this.destroyed) return;
    this.lastActivityAt = now;
    // Persist activity timestamps (throttled) so server restarts never roll back lastActivityAt.
    if (now - this.lastPersistedActivityAt >= 15_000) {
      this.lastPersistedActivityAt = now;
      this.opts.eventLog.touchRoomUpdatedAt(this.roomId, now);
    }
    if (!broadcast) return;
    const frame: ServerEnvelope = {
      v: 1,
      seq: this.state.seq,
      roomId: this.roomId,
      type: 'room.activity',
      payload: { inactivityExpiresAt: this.inactivityExpiresAt },
    };
    for (const socket of this.sockets.values()) {
      this.sendRaw(socket, frame, 'control');
    }
  }

  getHintForRound(roundIndex: number): string | undefined {
    const secret = this.buildSecretForRound(roundIndex);
    return secret !== undefined ? getHintForWord(secret.word) : undefined;
  }

  getSecretForTest(roundIndex: number): RoundSecret | undefined {
    return this.secrets.get(roundIndex);
  }

  enqueue(fn: () => void): Promise<void> {
    this.queue = this.queue.then(() => {
      try {
        fn();
      } catch (err) {
        this.opts.logger.error({ err, roomId: this.roomId }, 'room actor task failed');
      }
    });
    return this.queue;
  }

  attachSocket(playerId: PlayerId, socket: ClientSocket): void {
    if (this.destroyed) return;
    this.sockets.set(playerId, socket);
    if (!this.rttTrackers.has(playerId)) {
      this.rttTrackers.set(playerId, createRttTracker());
    }
    this.emptySince = undefined;
  }

  detachSocket(playerId: PlayerId, socket: ClientSocket): boolean {
    const current = this.sockets.get(playerId);
    if (current !== socket) return false;
    this.sockets.delete(playerId);
    if (this.sockets.size === 0) {
      this.emptySince = Date.now();
      this.onEmpty(this.roomId);
    }
    return true;
  }

  handleDisconnect(playerId: PlayerId, socket: ClientSocket): void {
    if (this.destroyed) return;
    // Only mark player disconnected if this socket is still their active socket.
    if (!this.detachSocket(playerId, socket)) return;
    void this.enqueue(() => {
      // Re-check inside serial queue in case room expired or a replacement socket attached.
      if (this.destroyed || this.sockets.has(playerId)) return;
      this.applyEngineEvent({ type: 'player.disconnected', playerId }, { now: Date.now() });
    });
  }

  private startPingLoop(): void {
    this.pingTimer = setInterval(() => {
      const t0 = Date.now();
      for (const socket of this.sockets.values()) {
        if (socket.readyState !== WS_OPEN) continue;
        this.sendRaw(
          socket,
          {
            v: 1,
            seq: this.state.seq,
            roomId: this.roomId,
            type: 'ping',
            payload: { t0 },
          },
          'control',
        );
      }
    }, PING_INTERVAL_MS);
    this.pingTimer.unref();
  }

  recordPong(playerId: PlayerId, t0: number): void {
    const rtt = Date.now() - t0;
    const prev = this.rttTrackers.get(playerId) ?? createRttTracker();
    this.rttTrackers.set(playerId, recordRttSample(prev, rtt));
  }

  getRttCreditMs(playerId: PlayerId): number {
    return this.rttTrackers.get(playerId)?.creditMs ?? 0;
  }

  private getPingMap(): Map<PlayerId, number> {
    const map = new Map<PlayerId, number>();
    for (const [pid, tracker] of this.rttTrackers) {
      if (tracker.minRttMs !== undefined) {
        map.set(pid, Math.round(tracker.minRttMs));
      }
    }
    return map;
  }

  private getDedupeFrames(
    playerId: PlayerId,
    cmdId: string,
  ): readonly ServerEnvelope[] | undefined {
    const list = this.dedupe.get(playerId);
    if (list === undefined) return undefined;
    return list.find((e) => e.cmdId === cmdId)?.frames;
  }

  private storeDedupeFrames(
    playerId: PlayerId,
    cmdId: string,
    frames: readonly ServerEnvelope[],
  ): void {
    const list = this.dedupe.get(playerId) ?? [];
    list.push({ cmdId, frames });
    if (list.length > CMD_DEDUPE_LIMIT) {
      list.splice(0, list.length - CMD_DEDUPE_LIMIT);
    }
    this.dedupe.set(playerId, list);
  }

  private buildSecretForRound(roundIndex: number): RoundSecret | undefined {
    const existing = this.secrets.get(roundIndex);
    if (existing !== undefined) return existing;
    const series = this.state.series;
    if (series === undefined) return undefined;
    const picked = selectRoundWord(
      series.seed,
      series.roundCount,
      roundIndex,
      this.state.settings.difficulty,
    );
    const secret = createRoundSecret(picked.word);
    this.secrets.set(roundIndex, secret);
    return secret;
  }

  sendSnapshot(playerId: PlayerId, socket?: ClientSocket): void {
    const target = socket ?? this.sockets.get(playerId);
    if (target === undefined || target.readyState !== WS_OPEN) return;
    const player = this.state.players[playerId];
    const role = player?.role ?? 'spectator';
    const snapshot = projectStateFor(
      this.state,
      { playerId, role },
      {
        pingByPlayer: this.getPingMap(),
        rttCreditMs: this.getRttCreditMs(playerId),
        inactivityExpiresAt: this.inactivityExpiresAt,
        getHintForRound: (roundIndex) => {
          const secret = this.buildSecretForRound(roundIndex);
          return secret !== undefined ? getHintForWord(secret.word) : undefined;
        },
      },
    );
    this.sendRaw(
      target,
      {
        v: 1,
        seq: this.state.seq,
        roomId: this.roomId,
        type: 'snapshot',
        payload: snapshot,
      },
      'control',
    );
  }

  sendReplayOrSnapshot(playerId: PlayerId, lastSeq: number, socket: ClientSocket): void {
    if (lastSeq === this.state.seq) {
      this.sendRaw(
        socket,
        {
          v: 1,
          seq: this.state.seq,
          roomId: this.roomId,
          type: 'replay',
          payload: { events: [] },
        },
        'control',
      );
      return;
    }
    const entries = this.opts.eventLog.getEventsAfter(this.roomId, lastSeq);
    if (entries.length === 0 || lastSeq <= 0) {
      this.sendSnapshot(playerId, socket);
      return;
    }
    const firstSeq = entries[0]?.seq ?? 0;
    if (firstSeq > lastSeq + 1) {
      this.sendSnapshot(playerId, socket);
      return;
    }

    const role = this.state.players[playerId]?.role ?? 'spectator';
    const projected: ServerEnvelope[] = [];
    for (const entry of entries) {
      // Never replay across a series restart or team reshuffle: projecting old-series
      // team events or lobby team chat against current teams could leak or desync state.
      if (entry.type === 'series.restarted' || entry.type === 'teams.updated') {
        this.sendSnapshot(playerId, socket);
        return;
      }
      const env = this.opts.eventLog.parseLogEnvelope(entry);
      if (env.kind === 'emitted' && env.data !== undefined) {
        const frame = projectFor(
          env.data as EmittedEvent,
          { playerId, role },
          this.state,
          entry.seq,
        );
        if (frame !== null) projected.push(frame);
      } else if (env.kind === 'chat' && env.data !== undefined) {
        const chatData = env.data as ChatMessagePayload;
        if (
          chatData.channel === 'team' &&
          (chatData.teamId === undefined ||
            getPlayerTeamId(this.state, playerId) !== chatData.teamId)
        ) {
          continue;
        }
        projected.push({
          v: 1,
          seq: entry.seq,
          roomId: this.roomId,
          type: 'chat.message',
          payload: chatData,
        });
      }
    }

    this.sendRaw(
      socket,
      {
        v: 1,
        seq: this.state.seq,
        roomId: this.roomId,
        type: 'replay',
        payload: { events: projected },
      },
      'control',
    );
  }

  sendError(
    playerId: PlayerId,
    code: ErrorCode,
    message: string,
    retryable = false,
    cmdId?: string,
  ): void {
    const socket = this.sockets.get(playerId);
    if (socket === undefined || socket.readyState !== WS_OPEN) return;
    const frame: ServerEnvelope = {
      v: 1,
      seq: this.state.seq,
      roomId: this.roomId,
      type: 'error',
      payload: { code, message, retryable },
    };
    if (cmdId !== undefined) {
      this.storeDedupeFrames(playerId, cmdId, [frame]);
    }
    this.sendRaw(socket, frame, 'control');
  }

  handleCommand(playerId: PlayerId, cmdId: string, type: string, payload: unknown): void {
    if (this.destroyed) return;
    // Idempotency check (cmdId dedupe ring, last 64 per player).
    const cached = this.getDedupeFrames(playerId, cmdId);
    if (cached !== undefined) {
      const socket = this.sockets.get(playerId);
      if (socket !== undefined && socket.readyState === WS_OPEN) {
        for (const frame of cached) {
          this.sendRaw(socket, frame, 'control');
        }
      }
      return;
    }

    const now = Date.now();
    this.touchActivity(now);
    switch (type) {
      case 'guess.submit': {
        const started = performance.now();
        if (!this.limiter.allow(`guess:${playerId}`, RATE_LIMITS.guess, now)) {
          this.sendError(playerId, 'rate_limited', 'Slow down: 1 guess per second', true, cmdId);
          return;
        }
        const p = payload as { roundIndex: number; guessId: string; word: string };
        const roundIndex = this.state.series?.current ?? p.roundIndex;
        const secret = this.buildSecretForRound(roundIndex);
        const ownerFrames = this.applyEngineEvent(
          {
            type: 'guess.submit',
            playerId,
            roundIndex: p.roundIndex,
            guessId: p.guessId,
            word: p.word,
          },
          {
            now,
            rttCreditMs: this.getRttCreditMs(playerId),
            isValidWord,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        this.opts.metrics.guessAckSeconds.observe((performance.now() - started) / 1000);
        break;
      }

      case 'series.start': {
        const seed = generateSeriesSeed();
        const roundCount = this.state.settings.rounds;
        const picked = selectRoundWord(seed, roundCount, 0, this.state.settings.difficulty);
        const secret = createRoundSecret(picked.word);
        const ownerFrames = this.applyEngineEvent(
          {
            type: 'series.start',
            playerId,
            seed,
            dictVersion: DICT_VERSION,
            commitment: secret.commitment,
          },
          { now },
          playerId,
        );
        if (this.state.series?.seed === seed) {
          this.secrets.set(0, secret);
        }
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'settings.update': {
        const ownerFrames = this.applyEngineEvent(
          { type: 'settings.update', playerId, settings: payload as RoomState['settings'] },
          { now },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'teams.swap': {
        const p = payload as { playerA: string; playerB: string };
        const ownerFrames = this.applyEngineEvent(
          { type: 'teams.swap', playerId, playerA: p.playerA, playerB: p.playerB },
          { now },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'player.rename': {
        const p = payload as { name: string };
        const ownerFrames = this.applyEngineEvent(
          { type: 'player.rename', playerId, name: p.name },
          { now },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'hint.request': {
        if (!this.limiter.allow(`hint:${playerId}`, RATE_LIMITS.hint, now)) {
          this.sendError(playerId, 'rate_limited', 'Hint limit: slow down', true, cmdId);
          return;
        }
        const p = payload as { roundIndex: number };
        const currentIdx = this.state.series?.current;
        const secret =
          currentIdx !== undefined && p.roundIndex === currentIdx
            ? this.buildSecretForRound(currentIdx)
            : undefined;
        const hint = secret !== undefined ? getHintForWord(secret.word) : undefined;
        const ownerFrames = this.applyEngineEvent(
          { type: 'hint.request', playerId, roundIndex: p.roundIndex },
          { now, ...(hint !== undefined ? { hint } : {}) },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'round.skip_settled': {
        const nextIdx = (this.state.series?.current ?? 0) + 1;
        const nextSecret =
          this.state.series !== undefined && nextIdx < this.state.series.roundCount
            ? this.buildSecretForRound(nextIdx)
            : undefined;
        const ownerFrames = this.applyEngineEvent(
          { type: 'round.skip_settled', playerId },
          { now, ...(nextSecret !== undefined ? { nextCommitment: nextSecret.commitment } : {}) },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'series.restart': {
        const ownerFrames = this.applyEngineEvent(
          { type: 'series.restart', playerId },
          { now },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'vote_kick.cast': {
        const p = payload as { targetPlayerId: string };
        const ownerFrames = this.applyEngineEvent(
          { type: 'vote_kick.cast', playerId, targetPlayerId: p.targetPlayerId },
          { now },
          playerId,
        );
        this.storeDedupeFrames(playerId, cmdId, ownerFrames);
        break;
      }

      case 'room.leave': {
        this.applyEngineEvent({ type: 'player.leave', playerId }, { now });
        const socket = this.sockets.get(playerId);
        if (socket !== undefined) {
          this.detachSocket(playerId, socket);
        }
        break;
      }

      case 'chat.send': {
        if (!this.sockets.has(playerId)) return;
        const p = payload as { text: string; channel?: ChatChannel };
        const channel: ChatChannel = p.channel === 'team' ? 'team' : 'all';
        const senderTeamId = channel === 'team' ? getPlayerTeamId(this.state, playerId) : undefined;
        if (channel === 'team' && senderTeamId === undefined) {
          this.sendError(
            playerId,
            'invalid_payload',
            'Team chat is only available when assigned to a team',
          );
          return;
        }
        if (!this.limiter.allow(`chat:${playerId}`, RATE_LIMITS.chat, now)) {
          this.sendError(playerId, 'rate_limited', 'Chat limit: 5 per 10s', true);
          return;
        }
        const info = this.state.players[playerId];
        const name = info?.name ?? 'Player';
        const avatar = info?.avatar;
        const seq = this.nextSeq();
        const chatPayload: ChatMessagePayload = {
          playerId,
          name,
          ...(avatar !== undefined ? { avatar } : {}),
          text: p.text,
          sentAt: now,
          channel,
          ...(senderTeamId !== undefined ? { teamId: senderTeamId } : {}),
        };
        this.appendLog(seq, 'chat.message', { kind: 'chat', data: chatPayload }, now);
        this.state = { ...this.state, seq };
        const frame: ServerEnvelope = {
          v: 1,
          seq,
          roomId: this.roomId,
          type: 'chat.message',
          payload: chatPayload,
        };
        for (const [pid, socket] of this.sockets) {
          if (channel === 'team' && getPlayerTeamId(this.state, pid) !== senderTeamId) {
            continue;
          }
          this.sendRaw(socket, frame, 'chat');
        }
        break;
      }

      case 'reaction.send': {
        if (!this.sockets.has(playerId)) return;
        if (!this.limiter.allow(`reaction:${playerId}`, RATE_LIMITS.reaction, now)) {
          this.sendError(playerId, 'rate_limited', 'Reaction limit: 10/s', true);
          return;
        }
        const p = payload as { emoji: ReactionEmoji; targetPlayerId?: PlayerId };
        const bucketKey = `${playerId}:${p.emoji}:${p.targetPlayerId ?? ''}`;
        const existing = this.reactionBuckets.get(bucketKey);
        if (existing !== undefined) {
          existing.count += 1;
        } else {
          this.reactionBuckets.set(bucketKey, {
            playerId,
            emoji: p.emoji,
            count: 1,
            ...(p.targetPlayerId !== undefined ? { targetPlayerId: p.targetPlayerId } : {}),
          });
        }
        this.scheduleReactionFlush();
        break;
      }
    }
  }

  private scheduleReactionFlush(): void {
    if (this.reactionFlushTimer !== undefined) return;
    this.reactionFlushTimer = setTimeout(() => {
      this.reactionFlushTimer = undefined;
      void this.enqueue(() => {
        this.flushReactions();
      });
    }, REACTION_COALESCE_MS);
    this.reactionFlushTimer.unref();
  }

  private flushReactions(): void {
    if (this.destroyed || this.reactionBuckets.size === 0) return;
    const batches = [...this.reactionBuckets.values()];
    this.reactionBuckets.clear();
    for (const batch of batches) {
      const seq = this.nextSeq();
      this.state = { ...this.state, seq };
      const frame: ServerEnvelope = {
        v: 1,
        seq,
        roomId: this.roomId,
        type: 'reaction.burst',
        payload: batch,
      };
      for (const socket of this.sockets.values()) {
        this.sendRaw(socket, frame, 'reaction');
      }
    }
  }

  private trackGraceTimerOps(ops: readonly TimerOp[]): void {
    for (const op of ops) {
      if (op.op === 'schedule' && op.kind === 'grace_expired') {
        this.graceScheduledAt.set(String(op.payload['playerId'] ?? ''), op.at);
      } else if (
        op.op === 'cancel' &&
        op.key.startsWith('player:') &&
        op.key.endsWith(':grace_expired')
      ) {
        const pid = op.key.slice('player:'.length, -':grace_expired'.length);
        this.graceScheduledAt.delete(pid);
      }
    }
  }

  private handleTimerFire(
    kind: TimerKind,
    payload: Readonly<Record<string, string | number>>,
    scheduledAt: number,
  ): void {
    if (this.destroyed) return;
    const now = Date.now();
    const series = this.state.series;
    const round = series !== undefined ? series.rounds[series.current] : undefined;
    switch (kind) {
      case 'ready_end': {
        if (
          this.state.phase !== 'ROUND_READY' ||
          series === undefined ||
          this.state.readyEndsAt === undefined ||
          payload['roundIndex'] !== series.current ||
          scheduledAt !== this.state.readyEndsAt
        ) {
          return;
        }
        if (now < this.state.readyEndsAt) {
          this.scheduler.schedule(
            readyEndKey(series.current),
            'ready_end',
            this.state.readyEndsAt,
            payload,
            now,
          );
          return;
        }
        const roundIndex = series.current;
        const secret = this.buildSecretForRound(roundIndex);
        this.applyEngineEvent(
          { type: 'timer.ready_end' },
          {
            now,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
        );
        break;
      }
      case 'turn_timeout': {
        const teamId = payload['teamId'] === 'team_b' ? 'team_b' : 'team_a';
        const team = round?.teams?.[teamId];
        if (
          this.state.phase !== 'ROUND_LIVE' ||
          round === undefined ||
          team === undefined ||
          team.status !== 'racing' ||
          payload['roundIndex'] !== round.index ||
          scheduledAt !== team.turnEndsAt
        ) {
          return;
        }
        if (now < team.turnEndsAt) {
          this.scheduler.schedule(
            turnTimeoutKey(round.index, teamId),
            'turn_timeout',
            team.turnEndsAt,
            payload,
            now,
          );
          return;
        }
        const secret = this.buildSecretForRound(round.index);
        this.opts.logger.info(
          { roomId: this.roomId, roundIndex: round.index, teamId },
          'turn_timeout fired',
        );
        this.applyEngineEvent(
          { type: 'timer.turn_timeout', teamId },
          {
            now,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
        );
        break;
      }
      case 'sudden_death_end': {
        if (
          this.state.phase !== 'ROUND_LIVE' ||
          round === undefined ||
          round.suddenDeathEndsAt === undefined ||
          payload['roundIndex'] !== round.index ||
          scheduledAt !== round.suddenDeathEndsAt
        ) {
          return;
        }
        if (now < round.suddenDeathEndsAt) {
          this.scheduler.schedule(
            suddenDeathKey(round.index),
            'sudden_death_end',
            round.suddenDeathEndsAt,
            payload,
            now,
          );
          return;
        }
        const secret = this.buildSecretForRound(round.index);
        this.opts.logger.info(
          { roomId: this.roomId, roundIndex: round.index },
          'sudden_death_end fired',
        );
        this.applyEngineEvent(
          { type: 'timer.sudden_death_end' },
          {
            now,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
        );
        break;
      }
      case 'hard_cap': {
        if (
          this.state.phase !== 'ROUND_LIVE' ||
          round === undefined ||
          payload['roundIndex'] !== round.index ||
          scheduledAt !== round.hardEndsAt
        ) {
          return;
        }
        if (now < round.hardEndsAt) {
          this.scheduler.schedule(
            hardCapKey(round.index),
            'hard_cap',
            round.hardEndsAt,
            payload,
            now,
          );
          return;
        }
        const secret = this.buildSecretForRound(round.index);
        this.opts.logger.info({ roomId: this.roomId, roundIndex: round.index }, 'hard_cap fired');
        this.applyEngineEvent(
          { type: 'timer.hard_cap' },
          {
            now,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
        );
        break;
      }
      case 'settled_end': {
        const nextIdx = (this.state.series?.current ?? 0) + 1;
        const nextSecret =
          this.state.series !== undefined && nextIdx < this.state.series.roundCount
            ? this.buildSecretForRound(nextIdx)
            : undefined;
        this.applyEngineEvent(
          { type: 'timer.settled_end' },
          { now, ...(nextSecret !== undefined ? { nextCommitment: nextSecret.commitment } : {}) },
        );
        break;
      }
      case 'grace_expired': {
        const playerId = String(payload['playerId'] ?? '');
        if (
          this.state.players[playerId]?.presence !== 'reconnecting' ||
          this.graceScheduledAt.get(playerId) !== scheduledAt
        ) {
          return;
        }
        if (now < scheduledAt) {
          this.scheduler.schedule(graceKey(playerId), 'grace_expired', scheduledAt, payload, now);
          return;
        }
        this.graceScheduledAt.delete(playerId);
        const roundIndex = this.state.series?.current ?? 0;
        const secret = this.buildSecretForRound(roundIndex);
        this.opts.logger.info(
          { roomId: this.roomId, playerId, phase: this.state.phase },
          'grace_expired fired',
        );
        this.applyEngineEvent(
          { type: 'timer.grace_expired', playerId },
          {
            now,
            ...(secret !== undefined ? { secret: { word: secret.word, salt: secret.salt } } : {}),
          },
        );
        break;
      }
    }
  }

  applyEngineEvent(
    event: DomainEvent,
    ctx: Ctx,
    dedupeOwnerId?: PlayerId,
    options: { readonly replayOnly?: boolean } = {},
  ): ServerEnvelope[] {
    if (this.destroyed && !options.replayOnly) {
      return [];
    }
    const t0 = performance.now();
    const result = reduce(this.state, event, ctx);
    this.opts.metrics.reducerDurationSeconds.observe((performance.now() - t0) / 1000);

    const ownerFrames: ServerEnvelope[] = [];
    const isNoop =
      result.state === this.state && result.events.length === 0 && result.timers.length === 0;
    if (isNoop) {
      return ownerFrames;
    }

    // Persist input event so boot replay can reconstruct exact state + secrets.
    if (!options.replayOnly) {
      const inputSeq = this.nextSeq();
      const inputEnv: LogEnvelope = {
        kind: 'input',
        event,
        ctx: {
          now: ctx.now,
          ...(ctx.rttCreditMs !== undefined ? { rttCreditMs: ctx.rttCreditMs } : {}),
          ...(ctx.hint !== undefined ? { hint: ctx.hint } : {}),
          ...(ctx.nextCommitment !== undefined ? { nextCommitment: ctx.nextCommitment } : {}),
          ...(ctx.secret !== undefined ? { secret: ctx.secret } : {}),
        },
      };
      this.appendLog(inputSeq, `input.${event.type}`, inputEnv, ctx.now);
      this.state = { ...result.state, seq: inputSeq };
    } else {
      this.state = result.state;
    }

    for (const emitted of result.events) {
      if (options.replayOnly) {
        if (emitted.type === 'internal.round.secret') {
          this.secrets.set(emitted.roundIndex, {
            word: emitted.word,
            salt: emitted.salt,
            commitment: this.state.series?.rounds[emitted.roundIndex]?.commitment ?? '',
          });
        } else if (emitted.type === 'series.restarted') {
          this.secrets.clear();
        }
        continue;
      }

      if (emitted.type === 'series.restarted') {
        this.secrets.clear();
        this.graceScheduledAt.clear();
        this.scheduler.cancelAll();
      }

      const seq = this.nextSeq();
      this.appendLog(seq, emitted.type, { kind: 'emitted', data: emitted }, ctx.now);
      this.state = { ...this.state, seq };

      if (
        emitted.type === 'round.ready' ||
        emitted.type === 'round.started' ||
        emitted.type === 'round.settled' ||
        emitted.type === 'series.completed' ||
        emitted.type === 'series.restarted'
      ) {
        this.touchActivity(ctx.now, true);
      }

      if (emitted.type === 'round.settled') {
        const settledRound = this.state.series?.rounds[emitted.roundIndex];
        this.opts.logger.info(
          {
            roomId: this.roomId,
            code: this.code,
            roundIndex: emitted.roundIndex,
            trigger: event.type,
            suddenDeathEndsAt: settledRound?.suddenDeathEndsAt,
            hardEndsAt: settledRound?.hardEndsAt,
            now: ctx.now,
          },
          'round settled',
        );
      }

      if (emitted.type === 'series.completed') {
        this.recordSeriesHistory(emitted, ctx.now);
      }

      // Fan out STRICTLY through projectFor().
      let sentToDedupeOwner = false;
      for (const [pid, socket] of this.sockets) {
        const role = this.state.players[pid]?.role ?? 'spectator';
        const frame = projectFor(emitted, { playerId: pid, role }, this.state, seq);
        if (frame === null) continue;
        if (pid === dedupeOwnerId) {
          ownerFrames.push(frame);
          sentToDedupeOwner = true;
        }
        this.sendRaw(socket, frame, 'control');
      }
      // Capture owner-targeted errors (e.g. rejected room.join) even before socket attachment.
      if (!sentToDedupeOwner && dedupeOwnerId !== undefined && emitted.type === 'error') {
        const frame = projectFor(
          emitted,
          { playerId: dedupeOwnerId, role: this.state.players[dedupeOwnerId]?.role ?? 'spectator' },
          this.state,
          seq,
        );
        if (frame !== null) {
          ownerFrames.push(frame);
        }
      }

      if (emitted.type === 'player.kicked') {
        const kickedSocket = this.sockets.get(emitted.playerId);
        if (kickedSocket !== undefined) {
          this.detachSocket(emitted.playerId, kickedSocket);
        }
      }
    }

    if (!options.replayOnly) {
      this.trackGraceTimerOps(result.timers);
      this.scheduler.apply(result.timers, ctx.now);
      const finishedAt = this.state.phase === 'SERIES_COMPLETE' ? ctx.now : null;
      this.opts.eventLog.upsertRoom(this.state, this.createdAt, finishedAt);
    }

    return ownerFrames;
  }

  private recordSeriesHistory(
    event: Extract<EmittedEvent, { type: 'series.completed' }>,
    completedAt: number,
  ): void {
    const series = this.state.series;
    if (series === undefined) return;
    const roundCount = series.rounds.length;
    const standings: MatchHistoryStanding[] = event.finalStandings.map((s) => {
      if (series.teams !== undefined && s.teamId !== undefined) {
        const teamDef = series.teams.find((t) => t.teamId === s.teamId);
        let wordsSolved = 0;
        let solvedTimeSum = 0;
        let totalGuesses = 0;
        for (const r of series.rounds) {
          const tr = r.teams?.[s.teamId];
          if (tr === undefined) continue;
          totalGuesses += tr.board.length;
          if (tr.status === 'solved') {
            wordsSolved += 1;
            solvedTimeSum += tr.board[tr.board.length - 1]?.solveMs ?? 0;
          }
        }
        return {
          playerId: s.teamId,
          name: teamDef?.label ?? this.state.teamLabels?.[s.teamId] ?? TEAM_LABELS[s.teamId],
          avatar: '',
          rank: s.rank,
          totalPoints: s.totalPoints,
          wordsSolved,
          roundCount,
          totalSolveMs: s.totalSolveMs,
          avgSolveMs: wordsSolved > 0 ? solvedTimeSum / wordsSolved : null,
          avgGuesses: roundCount > 0 ? totalGuesses / roundCount : 0,
          totalGuesses,
        };
      }
      const info = this.state.players[s.playerId];
      let wordsSolved = 0;
      let solvedTimeSum = 0;
      let totalGuesses = 0;
      for (const r of series.rounds) {
        const pr = r.players[s.playerId];
        if (pr === undefined) continue;
        totalGuesses += pr.rows.length;
        if (pr.status === 'solved') {
          wordsSolved += 1;
          solvedTimeSum += pr.rows[pr.rows.length - 1]?.solveMs ?? 0;
        }
      }
      return {
        playerId: s.playerId,
        name: info?.name ?? s.playerId.slice(0, 6),
        avatar: info?.avatar ?? '🐺',
        rank: s.rank,
        totalPoints: s.totalPoints,
        wordsSolved,
        roundCount,
        totalSolveMs: s.totalSolveMs,
        avgSolveMs: wordsSolved > 0 ? solvedTimeSum / wordsSolved : null,
        avgGuesses: roundCount > 0 ? totalGuesses / roundCount : 0,
        totalGuesses,
      };
    });
    this.opts.eventLog.recordMatchHistory({
      roomId: this.roomId,
      code: this.code,
      completedAt,
      roundCount,
      words: event.words,
      standings,
    });
  }

  private nextSeq(): number {
    this.lastEventLogSeq = Math.max(this.lastEventLogSeq, this.state.seq) + 1;
    return this.lastEventLogSeq;
  }

  private appendLog(seq: number, type: string, env: LogEnvelope, now: number): void {
    const t0 = performance.now();
    this.opts.eventLog.append(this.roomId, seq, type, env, now);
    this.opts.metrics.logAppendSeconds.observe((performance.now() - t0) / 1000);
  }

  private sendRaw(
    socket: ClientSocket,
    frame: ServerEnvelope,
    priority: 'control' | 'chat' | 'reaction',
  ): void {
    if (socket.readyState !== WS_OPEN) return;
    if (priority === 'reaction' && socket.bufferedAmount > BACKPRESSURE_DROP_REACTIONS) {
      this.opts.metrics.droppedFramesTotal.inc({ type: 'reaction.burst' });
      return;
    }
    if (priority === 'chat' && socket.bufferedAmount > BACKPRESSURE_DROP_CHAT) {
      this.opts.metrics.droppedFramesTotal.inc({ type: 'chat.message' });
      return;
    }
    socket.send(JSON.stringify(frame));
  }

  broadcastDraining(reconnectAfterMs: number): void {
    const frame: ServerEnvelope = {
      v: 1,
      seq: this.state.seq,
      roomId: this.roomId,
      type: 'server.draining',
      payload: { reconnectAfterMs },
    };
    for (const socket of this.sockets.values()) {
      this.sendRaw(socket, frame, 'control');
    }
  }

  broadcastClosed(reason: string): void {
    const frame: ServerEnvelope = {
      v: 1,
      seq: this.state.seq,
      roomId: this.roomId,
      type: 'room.closed',
      payload: { reason },
    };
    for (const socket of this.sockets.values()) {
      this.sendRaw(socket, frame, 'control');
    }
  }

  rescheduleTimersAfterReplay(now: number = Date.now()): void {
    const ops: TimerOp[] = [];
    const series = this.state.series;
    const round = series !== undefined ? series.rounds[series.current] : undefined;

    if (this.state.phase === 'ROUND_READY' && this.state.readyEndsAt !== undefined) {
      const roundIndex = series?.current ?? 0;
      ops.push(
        scheduleTimer(readyEndKey(roundIndex), 'ready_end', this.state.readyEndsAt, { roundIndex }),
      );
    } else if (
      this.state.phase === 'ROUND_LIVE' &&
      round !== undefined &&
      round.settled === undefined
    ) {
      ops.push(
        scheduleTimer(hardCapKey(round.index), 'hard_cap', round.hardEndsAt, {
          roundIndex: round.index,
        }),
      );
      if (round.suddenDeathEndsAt !== undefined) {
        ops.push(
          scheduleTimer(suddenDeathKey(round.index), 'sudden_death_end', round.suddenDeathEndsAt, {
            roundIndex: round.index,
          }),
        );
      }
      if (round.teams !== undefined) {
        for (const [teamId, team] of Object.entries(round.teams) as [
          TeamId,
          NonNullable<typeof round.teams>[TeamId],
        ][]) {
          if (team.status === 'racing') {
            ops.push(
              scheduleTimer(turnTimeoutKey(round.index, teamId), 'turn_timeout', team.turnEndsAt, {
                roundIndex: round.index,
                teamId,
              }),
            );
          }
        }
      }
    }

    for (const [playerId, info] of Object.entries(this.state.players)) {
      if (info.presence === 'reconnecting') {
        ops.push(
          scheduleTimer(graceKey(playerId), 'grace_expired', now + PRESENCE_GRACE_MS, { playerId }),
        );
      }
    }

    if (ops.length > 0) {
      this.trackGraceTimerOps(ops);
      this.scheduler.apply(ops, now);
    }
  }

  destroy(): void {
    this.destroyed = true;
    this.scheduler.cancelAll();
    this.graceScheduledAt.clear();
    this.reactionBuckets.clear();
    this.sockets.clear();
    if (this.pingTimer !== undefined) {
      clearInterval(this.pingTimer);
      this.pingTimer = undefined;
    }
    if (this.reactionFlushTimer !== undefined) {
      clearTimeout(this.reactionFlushTimer);
      this.reactionFlushTimer = undefined;
    }
  }
}
