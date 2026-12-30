export const MAX_GUESSES = 6;
export const WORD_LENGTH = 5;

export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 8;
export const MAX_NAME_LENGTH = 20;

export const READY_COUNTDOWN_MS = 3_000;
export const SETTLED_INTERSTITIAL_MS = 8_000;
export const ROUND_HARD_CAP_S = 240;
export const ROUND_HARD_CAP_MS = ROUND_HARD_CAP_S * 1_000;

export const DEFAULT_ROUNDS = 3;
export const DEFAULT_REVEAL_DELAY_MS = 4_000;
export const DEFAULT_SUDDEN_DEATH_S = 120;
export const SPECTATOR_EXTRA_DELAY_MS = 0;

export const PRESENCE_GRACE_MS = 60_000;
export const EMPTY_ROOM_TTL_MS = 5 * 60_000;
export const ROOM_INACTIVITY_TTL_MS = 5 * 60_000;

export const SCORING_CONFIG = {
  scoringVersion: 2,
  maxGuesses: 6,
  guessWeight: 0.5,
  timeWeight: 0.5,
  tieEpsilon: 0.05,
  referenceMsByTier: {
    easy: 75_000,
    medium: 90_000,
    hard: 120_000,
  },
  rttCreditCapMs: 150,
  minElapsedMs: 1,
  dnfSeriesElapsedMs: 300_000,
} as const;

export const TIE_BUCKET_MS = 100;
export const RTT_CREDIT_CAP_MS = SCORING_CONFIG.rttCreditCapMs;
export const DNF_TIME_PENALTY_MS = SCORING_CONFIG.dnfSeriesElapsedMs;

export const ALLOWED_ROUNDS = [1, 3, 5] as const;
export const ALLOWED_REVEAL_DELAYS = [0, 2_000, 4_000, 8_000] as const;
export const ALLOWED_SUDDEN_DEATH_S = [30, 45, 60, 120, 'off'] as const;

export const PLACEMENT_POINTS: Readonly<Record<number, number>> = {
  1: 10,
  2: 7,
  3: 5,
  4: 3,
  5: 2,
};
export const SIXTH_PLUS_POINTS = 1;
export const DNF_POINTS = 0;

export const ALL_EXACT_PATTERN = ['C', 'C', 'C', 'C', 'C'] as const;
