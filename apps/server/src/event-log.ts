import { and, asc, eq, gt, isNull } from 'drizzle-orm';
import type { Ctx, DomainEvent, RoomState, Settings } from '@ichnos/engine';
import { eventsTable, roomsTable, type DatabaseHandle } from './db.js';

export interface StoredLogEntry {
  readonly roomId: string;
  readonly seq: number;
  readonly type: string;
  readonly payloadJson: string;
  readonly createdAt: number;
}

export interface StoredRoomRecord {
  readonly roomId: string;
  readonly code: string;
  readonly phase: string;
  readonly hostId: string;
  readonly hostName: string;
  readonly hostAvatar: string | null;
  readonly settingsJson: string;
  readonly seriesSeed: string | null;
  readonly dictVersion: string | null;
  readonly createdAt: number;
  readonly updatedAt: number;
  readonly finishedAt: number | null;
}

export interface LogEnvelope {
  readonly kind: 'input' | 'emitted' | 'chat' | 'reaction';
  readonly event?: DomainEvent;
  readonly ctx?: {
    readonly now: number;
    readonly rttCreditMs?: number;
    readonly nextCommitment?: string;
    readonly secret?: { readonly word: string; readonly salt: string };
  };
  readonly data?: unknown;
}

export class EventLog {
  constructor(private readonly handle: DatabaseHandle) {}

  upsertRoom(state: RoomState, createdAt: number, finishedAt: number | null): void {
    const hostName = state.players[state.hostId]?.name ?? 'Host';
    const hostAvatar = state.players[state.hostId]?.avatar ?? null;
    this.handle.db
      .insert(roomsTable)
      .values({
        roomId: state.roomId,
        code: state.code,
        phase: state.phase,
        hostId: state.hostId,
        hostName,
        hostAvatar,
        settingsJson: JSON.stringify(state.settings),
        seriesSeed: state.series?.seed ?? null,
        dictVersion: state.series?.dictVersion ?? null,
        createdAt,
        updatedAt: Date.now(),
        finishedAt,
      })
      .onConflictDoUpdate({
        target: roomsTable.roomId,
        set: {
          phase: state.phase,
          hostId: state.hostId,
          hostName,
          hostAvatar,
          settingsJson: JSON.stringify(state.settings),
          seriesSeed: state.series?.seed ?? null,
          dictVersion: state.series?.dictVersion ?? null,
          updatedAt: Date.now(),
          finishedAt,
        },
      })
      .run();
  }

  append(roomId: string, seq: number, type: string, payload: unknown, createdAt: number): void {
    this.handle.db
      .insert(eventsTable)
      .values({
        roomId,
        seq,
        type,
        payloadJson: JSON.stringify(payload),
        createdAt,
      })
      .run();
  }

  getEventsAfter(roomId: string, afterSeq: number): StoredLogEntry[] {
    return this.handle.db
      .select()
      .from(eventsTable)
      .where(and(eq(eventsTable.roomId, roomId), gt(eventsTable.seq, afterSeq)))
      .orderBy(asc(eventsTable.seq))
      .all();
  }

  getRoomByCode(code: string): StoredRoomRecord | undefined {
    return this.handle.db
      .select()
      .from(roomsTable)
      .where(eq(roomsTable.code, code.toUpperCase()))
      .get();
  }

  getRoomById(roomId: string): StoredRoomRecord | undefined {
    return this.handle.db.select().from(roomsTable).where(eq(roomsTable.roomId, roomId)).get();
  }

  listUnfinishedRooms(): StoredRoomRecord[] {
    return this.handle.db.select().from(roomsTable).where(isNull(roomsTable.finishedAt)).all();
  }

  parseSettings(json: string): Partial<Settings> {
    return JSON.parse(json) as Partial<Settings>;
  }

  parseLogEnvelope(entry: StoredLogEntry): LogEnvelope {
    return JSON.parse(entry.payloadJson) as LogEnvelope;
  }

  parseInputCtx(env: LogEnvelope): Ctx | undefined {
    if (env.ctx === undefined) return undefined;
    return {
      now: env.ctx.now,
      ...(env.ctx.rttCreditMs !== undefined ? { rttCreditMs: env.ctx.rttCreditMs } : {}),
      ...(env.ctx.nextCommitment !== undefined ? { nextCommitment: env.ctx.nextCommitment } : {}),
      ...(env.ctx.secret !== undefined ? { secret: env.ctx.secret } : {}),
    };
  }
}
