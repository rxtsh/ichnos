export type PlayerId = string;
export type TeamId = 'team_a' | 'team_b';
export type ScoringModeKey = 'ffa' | 'team_1v1' | 'team_2v2' | 'team_3v3';
export type Tile = 'C' | 'P' | 'A';
export type Pattern = readonly [Tile, Tile, Tile, Tile, Tile];
export type Phase = 'LOBBY' | 'ROUND_READY' | 'ROUND_LIVE' | 'ROUND_SETTLED' | 'SERIES_COMPLETE';
export type Presence = 'connected' | 'reconnecting' | 'abandoned';
export type Role = 'player' | 'spectator';
export type RoundStatus = 'racing' | 'solved' | 'exhausted' | 'dnf';
export type FailureReason = 'exhausted' | 'cutoff' | 'abandoned';
export type DifficultyTier = 'easy' | 'medium' | 'hard';

export const TEAM_LABELS: Readonly<Record<TeamId, string>> = {
  team_a: 'Team Alpha',
  team_b: 'Team Bravo',
};

export interface RoundScoringConfig {
  readonly tier: DifficultyTier;
  readonly modeKey: ScoringModeKey;
  readonly hardMode: boolean;
  readonly referenceMs: number;
  readonly referenceSource: 'tier_default';
  readonly guessWeight: number;
  readonly timeWeight: number;
  readonly tieEpsilon: number;
  readonly scoringVersion: 3;
}

export interface GuessRow {
  readonly word: string;
  readonly pattern: Pattern;
  readonly receivedAt: number;
  readonly submitterId?: PlayerId;
  readonly solveMs?: number;
  readonly rttCreditMs?: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
}

export interface TeamQuota {
  readonly cap: number;
  readonly used: number;
  readonly skipped: number;
}

export interface TeamMemberContribution {
  readonly guessesContributed: number;
  readonly turnsSkipped: number;
}

export interface TeamTurnState {
  readonly teamId: TeamId;
  readonly activeTurnIndex: number;
  readonly activePlayerId: PlayerId;
  readonly turnEndsAt: number;
  readonly status: RoundStatus;
  readonly solvedBy?: PlayerId;
  readonly quotas: Readonly<Record<PlayerId, TeamQuota>>;
}

export interface TeamDefinition {
  readonly teamId: TeamId;
  readonly label: string;
  readonly members: readonly PlayerId[];
  readonly caps: Readonly<Record<PlayerId, number>>;
  readonly roundOneOrder: readonly PlayerId[];
}

export interface Standing {
  readonly playerId: PlayerId;
  readonly teamId?: TeamId;
  readonly solvedBy?: PlayerId;
  readonly memberStats?: Readonly<Record<PlayerId, TeamMemberContribution>>;
  readonly status: RoundStatus;
  readonly failureReason?: FailureReason;
  readonly placement?: number;
  readonly points: number;
  readonly guessScore?: number;
  readonly timeScore?: number;
  readonly finalScore?: number;
  readonly rttCreditMs?: number;
  readonly hintUsed?: boolean;
  readonly hintPenalty?: number;
  readonly solveMs?: number;
  readonly guessesUsed: number;
}

export interface SeriesStanding {
  readonly playerId: PlayerId;
  readonly teamId?: TeamId;
  readonly rank: number;
  readonly totalPoints: number;
  readonly totalSolveMs: number;
  readonly totalGuesses: number;
}
