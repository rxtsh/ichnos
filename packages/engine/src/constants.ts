export const MAX_GUESSES = 6;
export const WORD_LENGTH = 5;

export const MIN_PLAYERS = 1;
export const MAX_PLAYERS = 8;
export const TEAM_MAX_PLAYERS = 6;
export const VALID_TEAM_SIZES = [2, 4, 6] as const;
export const MAX_NAME_LENGTH = 20;

export const READY_COUNTDOWN_MS = 3_000;
export const ROUND_HARD_CAP_S = 240;
export const ROUND_HARD_CAP_MS = ROUND_HARD_CAP_S * 1_000;

export const DEFAULT_GAME_MODE = 'ffa' as const;
export const DEFAULT_ROUNDS = 3;
export const DEFAULT_WORD_DIFFICULTY = 'standard' as const;
export const DEFAULT_HINTS_MODE = 'on' as const;
export const DEFAULT_SUDDEN_DEATH_S = 120;
export const DEFAULT_TURN_TIMEOUT_S = 30 as const;

export const HINT_UNLOCK_GUESSES = 3;
export const HINT_PENALTY_POINTS = 10;

export const PRESENCE_GRACE_MS = 60_000;
export const EMPTY_ROOM_TTL_MS = 5 * 60_000;
export const ROOM_INACTIVITY_TTL_MS = 5 * 60_000;

export const SCORING_CONFIG = {
  scoringVersion: 3,
  maxGuesses: 6,
  guessWeight: 0.5,
  timeWeight: 0.5,
  tieEpsilon: 0.05,
  referenceMsByTier: {
    easy: 75_000,
    medium: 90_000,
    hard: 120_000,
  },
  teamReferenceMsByTier: {
    easy: 95_000,
    medium: 115_000,
    hard: 150_000,
  },
  rttCreditCapMs: 150,
  minElapsedMs: 1,
  dnfSeriesElapsedMs: 300_000,
} as const;

export const RTT_CREDIT_CAP_MS = SCORING_CONFIG.rttCreditCapMs;
export const DNF_TIME_PENALTY_MS = SCORING_CONFIG.dnfSeriesElapsedMs;

export const ALLOWED_GAME_MODES = ['ffa', 'team'] as const;
export const ALLOWED_ROUNDS = [1, 3, 5] as const;
export const ALLOWED_WORD_DIFFICULTIES = ['standard', 'easy', 'medium', 'hard'] as const;
export const ALLOWED_HINTS_MODES = ['on', 'off', 'private'] as const;
export const ALLOWED_SUDDEN_DEATH_S = [30, 45, 60, 120, 'off'] as const;
export const ALLOWED_TURN_TIMEOUT_S = [20, 30, 45] as const;

export const DNF_POINTS = 0;

export const ALL_EXACT_PATTERN = ['C', 'C', 'C', 'C', 'C'] as const;

export const TEAM_IDS = ['team_a', 'team_b'] as const;
export const TEAM_LABELS = {
  team_a: 'Team Alpha',
  team_b: 'Team Bravo',
} as const;

export const TEAM_NAME_ADJECTIVES = [
  'Amber',
  'Ash',
  'Basalt',
  'Cobalt',
  'Copper',
  'Coral',
  'Crimson',
  'Drift',
  'Dusk',
  'Ember',
  'Flint',
  'Frost',
  'Granite',
  'Indigo',
  'Iron',
  'Jade',
  'Moss',
  'Ochre',
  'Onyx',
  'Quartz',
  'Rust',
  'Sable',
  'Slate',
  'Solar',
  'Stone',
  'Storm',
  'Tidal',
  'Timber',
  'Umber',
  'Velvet',
] as const;

export const TEAM_NAME_NOUNS = [
  'Badgers',
  'Beacons',
  'Comets',
  'Condors',
  'Crows',
  'Drifters',
  'Falcons',
  'Foxes',
  'Hawks',
  'Hounds',
  'Kestrels',
  'Magpies',
  'Moths',
  'Otters',
  'Owls',
  'Ravens',
  'Runners',
  'Signals',
  'Sparrows',
  'Sparks',
  'Swifts',
  'Traces',
  'Vectors',
  'Vipers',
  'Wolves',
  'Wrens',
] as const;
