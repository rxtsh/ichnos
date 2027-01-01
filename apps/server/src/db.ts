import Database from 'better-sqlite3';
import { drizzle, type BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';

// Kept Postgres-portable: standard text/integer columns, explicit PKs & indexes.
export const roomsTable = sqliteTable(
  'rooms',
  {
    roomId: text('room_id').primaryKey(),
    code: text('code').notNull().unique(),
    phase: text('phase').notNull(),
    hostId: text('host_id').notNull(),
    hostName: text('host_name').notNull(),
    hostAvatar: text('host_avatar'),
    settingsJson: text('settings_json').notNull(),
    seriesSeed: text('series_seed'),
    dictVersion: text('dict_version'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    finishedAt: integer('finished_at'),
  },
  (t) => [index('rooms_phase_idx').on(t.phase)],
);

export const eventsTable = sqliteTable(
  'events',
  {
    roomId: text('room_id').notNull(),
    seq: integer('seq').notNull(),
    type: text('type').notNull(),
    payloadJson: text('payload_json').notNull(),
    createdAt: integer('created_at').notNull(),
  },
  (t) => [primaryKey({ columns: [t.roomId, t.seq] })],
);

export const matchHistoryTable = sqliteTable(
  'match_history',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    roomId: text('room_id').notNull(),
    code: text('code').notNull(),
    completedAt: integer('completed_at').notNull(),
    roundCount: integer('round_count').notNull(),
    wordsJson: text('words_json').notNull(),
    standingsJson: text('standings_json').notNull(),
  },
  (t) => [index('match_history_room_idx').on(t.roomId)],
);

export const visitorsTable = sqliteTable('visitors', {
  visitorHash: text('visitor_hash').primaryKey(),
  firstSeenAt: integer('first_seen_at').notNull(),
});

export interface DatabaseHandle {
  readonly sqlite: Database.Database;
  readonly db: BetterSQLite3Database;
  close(): void;
}

export function openDatabase(dbPath: string): DatabaseHandle {
  const sqlite = new Database(dbPath);
  sqlite.pragma('journal_mode = WAL');
  sqlite.pragma('synchronous = NORMAL');

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS rooms (
      room_id TEXT PRIMARY KEY,
      code TEXT NOT NULL UNIQUE,
      phase TEXT NOT NULL,
      host_id TEXT NOT NULL,
      host_name TEXT NOT NULL,
      host_avatar TEXT,
      settings_json TEXT NOT NULL,
      series_seed TEXT,
      dict_version TEXT,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      finished_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS rooms_phase_idx ON rooms(phase);

    CREATE TABLE IF NOT EXISTS events (
      room_id TEXT NOT NULL,
      seq INTEGER NOT NULL,
      type TEXT NOT NULL,
      payload_json TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      PRIMARY KEY (room_id, seq)
    );

    CREATE TABLE IF NOT EXISTS match_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      room_id TEXT NOT NULL,
      code TEXT NOT NULL,
      completed_at INTEGER NOT NULL,
      round_count INTEGER NOT NULL,
      words_json TEXT NOT NULL,
      standings_json TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS match_history_room_idx ON match_history(room_id);

    CREATE TABLE IF NOT EXISTS visitors (
      visitor_hash TEXT PRIMARY KEY,
      first_seen_at INTEGER NOT NULL
    );
  `);

  // Safe additive migration for existing SQLite volumes.
  try {
    sqlite.exec(`ALTER TABLE rooms ADD COLUMN host_avatar TEXT`);
  } catch {
    // column already exists
  }

  const db = drizzle(sqlite);
  return {
    sqlite,
    db,
    close: () => {
      sqlite.close();
    },
  };
}
