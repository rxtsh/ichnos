import { and, asc, count, desc, eq, gt, isNull } from 'drizzle-orm';
import type { Ctx, DomainEvent, RoomState, Settings } from '@ichnos/engine';
import type { MatchHistoryEntry, MatchHistoryStanding } from '@ichnos/protocol';
import {
  eventsTable,
  matchHistoryTable,
  roomsTable,
  visitorsTable,
  type DatabaseHandle,
} from './db.js';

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
    readonly hint?: string;
    readonly nextCommitment?: string;
    readonly secret?: { readonly word: string; readonly salt: string };
  };
  readonly data?: unknown;
}

const LEGACY_TEAM_NAMES: Readonly<Record<string, string>> = {
  'TEAM ■': 'Team Alpha',
  'TEAM □': 'Team Bravo',
};

function sanitizeLegacyStandings(
  standings: readonly MatchHistoryStanding[],
): MatchHistoryStanding[] {
  return standings.map((s) => {
    const mappedName = LEGACY_TEAM_NAMES[s.name];
    if (mappedName !== undefined || s.avatar === '■' || s.avatar === '□') {
      return {
        ...s,
        name: mappedName ?? s.name,
        avatar: s.avatar === '■' || s.avatar === '□' ? '' : s.avatar,
      };
    }
    return s;
  });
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

  markRoomFinished(roomId: string, finishedAt: number): void {
    this.handle.db
      .update(roomsTable)
      .set({ finishedAt, updatedAt: finishedAt })
      .where(eq(roomsTable.roomId, roomId))
      .run();
  }

  touchRoomUpdatedAt(roomId: string, updatedAt: number): void {
    this.handle.db.update(roomsTable).set({ updatedAt }).where(eq(roomsTable.roomId, roomId)).run();
  }

  recordVisitor(visitorHash: string, now: number): number {
    this.handle.db
      .insert(visitorsTable)
      .values({ visitorHash, firstSeenAt: now })
      .onConflictDoNothing()
      .run();
    const row = this.handle.db.select({ total: count() }).from(visitorsTable).get();
    return row?.total ?? 0;
  }

  recordMatchHistory(entry: {
    readonly roomId: string;
    readonly code: string;
    readonly completedAt: number;
    readonly roundCount: number;
    readonly words: readonly string[];
    readonly standings: readonly MatchHistoryStanding[];
  }): void {
    this.handle.db
      .insert(matchHistoryTable)
      .values({
        roomId: entry.roomId,
        code: entry.code,
        completedAt: entry.completedAt,
        roundCount: entry.roundCount,
        wordsJson: JSON.stringify(entry.words),
        standingsJson: JSON.stringify(entry.standings),
      })
      .run();
  }

  getMatchHistory(roomId: string): MatchHistoryEntry[] {
    const rows = this.handle.db
      .select()
      .from(matchHistoryTable)
      .where(eq(matchHistoryTable.roomId, roomId))
      .orderBy(desc(matchHistoryTable.completedAt), desc(matchHistoryTable.id))
      .all();
    return rows.map((row) => ({
      id: row.id,
      roomId: row.roomId,
      code: row.code,
      completedAt: row.completedAt,
      roundCount: row.roundCount,
      words: JSON.parse(row.wordsJson) as string[],
      standings: sanitizeLegacyStandings(JSON.parse(row.standingsJson) as MatchHistoryStanding[]),
    }));
  }

  parseSettings(json: string): Partial<Settings> {
    const raw = JSON.parse(json) as Record<string, unknown>;
    const out: {
      mode?: Settings['mode'];
      rounds?: Settings['rounds'];
      difficulty?: Settings['difficulty'];
      hints?: Settings['hints'];
      hardMode?: boolean;
      suddenDeathS?: Settings['suddenDeathS'];
      turnTimeoutS?: Settings['turnTimeoutS'];
    } = {};
    if (raw['mode'] === 'ffa' || raw['mode'] === 'team') out.mode = raw['mode'];
    if (raw['rounds'] === 1 || raw['rounds'] === 3 || raw['rounds'] === 5) {
      out.rounds = raw['rounds'];
    }
    if (
      raw['difficulty'] === 'standard' ||
      raw['difficulty'] === 'easy' ||
      raw['difficulty'] === 'medium' ||
      raw['difficulty'] === 'hard'
    ) {
      out.difficulty = raw['difficulty'];
    }
    if (raw['hints'] === 'on' || raw['hints'] === 'off' || raw['hints'] === 'private') {
      out.hints = raw['hints'];
    }
    if (typeof raw['hardMode'] === 'boolean') out.hardMode = raw['hardMode'];
    if (
      raw['suddenDeathS'] === 30 ||
      raw['suddenDeathS'] === 45 ||
      raw['suddenDeathS'] === 60 ||
      raw['suddenDeathS'] === 120 ||
      raw['suddenDeathS'] === 'off'
    ) {
      out.suddenDeathS = raw['suddenDeathS'];
    }
    if (raw['turnTimeoutS'] === 20 || raw['turnTimeoutS'] === 30 || raw['turnTimeoutS'] === 45) {
      out.turnTimeoutS = raw['turnTimeoutS'];
    }
    return out;
  }

  parseLogEnvelope(entry: StoredLogEntry): LogEnvelope {
    return JSON.parse(entry.payloadJson) as LogEnvelope;
  }

  parseInputCtx(env: LogEnvelope): Ctx | undefined {
    if (env.ctx === undefined) return undefined;
    return {
      now: env.ctx.now,
      ...(env.ctx.rttCreditMs !== undefined ? { rttCreditMs: env.ctx.rttCreditMs } : {}),
      ...(env.ctx.hint !== undefined ? { hint: env.ctx.hint } : {}),
      ...(env.ctx.nextCommitment !== undefined ? { nextCommitment: env.ctx.nextCommitment } : {}),
      ...(env.ctx.secret !== undefined ? { secret: env.ctx.secret } : {}),
    };
  }
}
