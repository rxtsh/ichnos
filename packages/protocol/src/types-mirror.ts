export type PlayerId = string;
export type Tile = 'C' | 'P' | 'A';
export type Pattern = readonly [Tile, Tile, Tile, Tile, Tile];
export type Phase = 'LOBBY' | 'ROUND_READY' | 'ROUND_LIVE' | 'ROUND_SETTLED' | 'SERIES_COMPLETE';
export type Presence = 'connected' | 'reconnecting' | 'abandoned';
export type Role = 'player' | 'spectator';
export type RoundStatus = 'racing' | 'solved' | 'exhausted' | 'dnf';

export interface GuessRow {
  readonly word: string;
  readonly pattern: Pattern;
  readonly receivedAt: number;
  readonly solveMs?: number;
}

export interface Standing {
  readonly playerId: PlayerId;
  readonly status: RoundStatus;
  readonly placement?: number;
  readonly points: number;
  readonly solveMs?: number;
  readonly guessesUsed: number;
}

export interface SeriesStanding {
  readonly playerId: PlayerId;
  readonly rank: number;
  readonly totalPoints: number;
  readonly totalSolveMs: number;
  readonly totalGuesses: number;
}
