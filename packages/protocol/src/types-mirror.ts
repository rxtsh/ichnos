export type PlayerId = string;
export type Tile = 'C' | 'P' | 'A';
export type Pattern = readonly [Tile, Tile, Tile, Tile, Tile];
export type Phase = 'LOBBY' | 'ROUND_READY' | 'ROUND_LIVE' | 'ROUND_SETTLED' | 'SERIES_COMPLETE';
export type Presence = 'connected' | 'reconnecting' | 'abandoned';
export type Role = 'player' | 'spectator';
export type RoundStatus = 'racing' | 'solved' | 'exhausted' | 'dnf';
export type FailureReason = 'exhausted' | 'cutoff' | 'abandoned';
export type DifficultyTier = 'easy' | 'medium' | 'hard';

export interface RoundScoringConfig {
  readonly tier: DifficultyTier;
  readonly referenceMs: number;
  readonly referenceSource: 'tier_default';
  readonly guessWeight: number;
  readonly timeWeight: number;
  readonly tieEpsilon: number;
  readonly scoringVersion: 2;
}

export interface GuessRow {
  readonly word: string;
  readonly pattern: Pattern;
  readonly receivedAt: number;
  readonly solveMs?: number;
  readonly rttCreditMs?: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
}

export interface Standing {
  readonly playerId: PlayerId;
  readonly status: RoundStatus;
  readonly failureReason?: FailureReason;
  readonly placement?: number;
  readonly points: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly rttCreditMs?: number;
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
