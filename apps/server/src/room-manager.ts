import type { Logger } from 'pino';
import { EMPTY_ROOM_TTL_MS, ROOM_INACTIVITY_TTL_MS, createRoomState } from '@ichnos/engine';
import { isValidWord } from '@ichnos/words';
import { generateId, generateRoomCode } from './codes.js';
import type { EventLog } from './event-log.js';
import type { ServerMetrics } from './metrics.js';
import { RoomActor } from './room-actor.js';

export class RoomManager {
  private readonly byId = new Map<string, RoomActor>();
  private readonly byCode = new Map<string, RoomActor>();
  private readonly ttlTimer: NodeJS.Timeout;

  constructor(
    private readonly eventLog: EventLog,
    private readonly logger: Logger,
    private readonly metrics: ServerMetrics,
    private readonly maxRooms: number,
  ) {
    this.ttlTimer = setInterval(() => {
      this.sweepInactiveRooms();
    }, 10_000);
    this.ttlTimer.unref();
  }

  get activeCount(): number {
    return this.byId.size;
  }

  createRoom(
    hostId: string,
    hostName: string,
    hostAvatar?: string,
    now: number = Date.now(),
  ): RoomActor | undefined {
    if (this.byId.size >= this.maxRooms) {
      return undefined;
    }

    let code = generateRoomCode();
    let attempts = 0;
    while (this.byCode.has(code) || this.eventLog.getRoomByCode(code) !== undefined) {
      attempts++;
      if (attempts >= 1_000) {
        return undefined;
      }
      code = generateRoomCode();
    }

    const roomId = generateId();
    const initialState = createRoomState({
      roomId,
      code,
      hostId,
      hostName,
      ...(hostAvatar !== undefined ? { hostAvatar } : {}),
      now,
    });
    this.eventLog.upsertRoom(initialState, now, null);

    const actor = new RoomActor({
      initialState,
      createdAt: now,
      eventLog: this.eventLog,
      logger: this.logger,
      metrics: this.metrics,
      onEmpty: () => {
        // TTL sweep checks emptyDurationMs.
      },
    });
    this.byId.set(roomId, actor);
    this.byCode.set(code, actor);
    this.metrics.roomsActive.set(this.byId.size);
    return actor;
  }

  getById(roomId: string): RoomActor | undefined {
    return this.byId.get(roomId);
  }

  getByCode(code: string): RoomActor | undefined {
    return this.byCode.get(code.toUpperCase());
  }

  replayUnfinishedRooms(): number {
    const records = this.eventLog.listUnfinishedRooms();
    let restored = 0;

    for (const rec of records) {
      if (this.byId.has(rec.roomId)) continue;
      const settings = this.eventLog.parseSettings(rec.settingsJson);
      const initialState = createRoomState({
        roomId: rec.roomId,
        code: rec.code,
        hostId: rec.hostId,
        hostName: rec.hostName,
        ...(rec.hostAvatar !== null ? { hostAvatar: rec.hostAvatar } : {}),
        now: rec.createdAt,
        settings,
      });
      const actor = new RoomActor({
        initialState,
        createdAt: rec.createdAt,
        eventLog: this.eventLog,
        logger: this.logger,
        metrics: this.metrics,
        onEmpty: () => {
          // Sweepable after TTL.
        },
      });

      const entries = this.eventLog.getEventsAfter(rec.roomId, 0);
      let maxSeq = 0;
      let latestAt = rec.updatedAt;
      for (const entry of entries) {
        if (entry.seq > maxSeq) maxSeq = entry.seq;
        if (entry.createdAt > latestAt) latestAt = entry.createdAt;
        const env = this.eventLog.parseLogEnvelope(entry);
        if (env.kind === 'input' && env.event !== undefined) {
          const ctx = this.eventLog.parseInputCtx(env);
          if (ctx !== undefined) {
            actor.applyEngineEvent(env.event, { ...ctx, isValidWord }, undefined, {
              replayOnly: true,
            });
          }
        }
      }
      actor.state = { ...actor.state, seq: maxSeq };
      // Restore actual last activity (not createdAt) so restarts never prematurely close live rooms.
      actor.lastActivityAt = Math.max(actor.lastActivityAt, latestAt);
      // Give recently active rooms a brief grace window after server restart so reconnecting
      // players aren't kicked on the first sweep tick.
      const bootNow = Date.now();
      if (bootNow - actor.lastActivityAt < ROOM_INACTIVITY_TTL_MS) {
        actor.lastActivityAt = Math.max(
          actor.lastActivityAt,
          bootNow - ROOM_INACTIVITY_TTL_MS + 60_000,
        );
      }
      actor.rescheduleTimersAfterReplay(bootNow);
      this.byId.set(rec.roomId, actor);
      this.byCode.set(rec.code, actor);
      restored++;
    }

    this.metrics.roomsActive.set(this.byId.size);
    return restored;
  }

  private sweepInactiveRooms(): void {
    const now = Date.now();
    for (const [roomId, actor] of this.byId) {
      const emptyMs = actor.emptyDurationMs;
      const inactiveMs = now - actor.lastActivityAt;
      const expiredByEmpty = emptyMs !== undefined && emptyMs >= EMPTY_ROOM_TTL_MS;
      const isRoundActive =
        (actor.state.phase === 'ROUND_LIVE' || actor.state.phase === 'ROUND_READY') &&
        actor.connectedSocketCount > 0;
      const expiredByInactivity = !isRoundActive && inactiveMs >= ROOM_INACTIVITY_TTL_MS;
      if (expiredByEmpty || expiredByInactivity) {
        actor.broadcastClosed('Room closed after 5 minutes of inactivity.');
        actor.destroy();
        this.byId.delete(roomId);
        this.byCode.delete(actor.code);
        this.eventLog.markRoomFinished(roomId, now);
        this.logger.info(
          {
            roomId,
            code: actor.code,
            phase: actor.state.phase,
            connectedSockets: actor.connectedSocketCount,
            inactiveMs,
            emptyMs,
          },
          'destroyed room after 5m inactivity TTL',
        );
      }
    }
    this.metrics.roomsActive.set(this.byId.size);
  }

  broadcastDraining(reconnectAfterMs: number): void {
    for (const actor of this.byId.values()) {
      actor.broadcastDraining(reconnectAfterMs);
    }
  }

  shutdown(): void {
    clearInterval(this.ttlTimer);
    for (const actor of this.byId.values()) {
      actor.destroy();
    }
    this.byId.clear();
    this.byCode.clear();
    this.metrics.roomsActive.set(0);
  }
}
