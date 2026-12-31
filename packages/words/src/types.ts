export type DifficultyTier = 'easy' | 'medium' | 'hard';
export type WordDifficulty = 'standard' | DifficultyTier;
export type SeriesRoundCount = 1 | 3 | 5;

export interface SelectedWord {
  readonly roundIndex: number;
  readonly tier: DifficultyTier;
  readonly word: string;
}

export interface RoundSecret {
  readonly word: string;
  readonly salt: string;
  readonly commitment: string;
}

export interface RttTrackerState {
  readonly samples: readonly number[];
  readonly minRttMs?: number;
  readonly creditMs: number;
}
