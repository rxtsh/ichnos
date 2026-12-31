import { createHash, randomBytes } from 'node:crypto';
import { getAnswersByTier } from './dict.js';
import type { DifficultyTier, SelectedWord, SeriesRoundCount, WordDifficulty } from './types.js';

export const TIER_SCHEDULE: Readonly<Record<SeriesRoundCount, readonly DifficultyTier[]>> = {
  1: ['medium'],
  3: ['easy', 'medium', 'medium'],
  5: ['easy', 'medium', 'medium', 'hard', 'hard'],
};

export function resolveTierSchedule(
  roundCount: SeriesRoundCount,
  difficulty: WordDifficulty = 'standard',
): readonly DifficultyTier[] {
  if (difficulty === 'standard') {
    return TIER_SCHEDULE[roundCount];
  }
  return Array.from({ length: roundCount }, () => difficulty);
}

const SEED_HEX_REGEX = /^[0-9a-f]{64}$/i;
const UINT32_RANGE = 0x1_0000_0000;

export function generateSeriesSeed(): string {
  return randomBytes(32).toString('hex');
}

function assertValidSeed(seed: string): string {
  if (!SEED_HEX_REGEX.test(seed)) {
    throw new Error('Series seed must be a 32-byte (64 hex character) string');
  }
  return seed.toLowerCase();
}

/**
 * Unbiased deterministic index selection using SHA-256 counter mode with rejection sampling.
 */
function pickIndex(seed: string, roundIndex: number, poolSize: number): number {
  if (poolSize <= 0) {
    throw new Error('Cannot select word from an empty tier pool');
  }
  const limit = Math.floor(UINT32_RANGE / poolSize) * poolSize;

  for (let attempt = 0; attempt < 64; attempt++) {
    const digest = createHash('sha256').update(`${seed}:${roundIndex}:${attempt}`, 'utf8').digest();
    const value = digest.readUInt32BE(0);
    if (value < limit) {
      return value % poolSize;
    }
  }

  // Fallback unreachable in practice (probability < 2^-64 even for worst poolSize).
  throw new Error(`Rejection sampling exhausted for round ${roundIndex}`);
}

export function selectSeriesWords(
  seedRaw: string,
  roundCount: SeriesRoundCount,
  difficulty: WordDifficulty = 'standard',
): readonly SelectedWord[] {
  const seed = assertValidSeed(seedRaw);
  const schedule = resolveTierSchedule(roundCount, difficulty);
  const used = new Set<string>();
  const selected: SelectedWord[] = [];

  for (let roundIndex = 0; roundIndex < schedule.length; roundIndex++) {
    const tier = schedule[roundIndex];
    if (tier === undefined) {
      throw new Error(`Missing tier for round ${roundIndex}`);
    }
    const pool = getAnswersByTier(tier).filter((w) => !used.has(w));
    const idx = pickIndex(seed, roundIndex, pool.length);
    const word = pool[idx];
    if (word === undefined) {
      throw new Error(`Failed to pick word for round ${roundIndex}`);
    }
    used.add(word);
    selected.push({ roundIndex, tier, word });
  }

  return selected;
}

export function selectRoundWord(
  seedRaw: string,
  roundCount: SeriesRoundCount,
  roundIndex: number,
  difficulty: WordDifficulty = 'standard',
): SelectedWord {
  if (!Number.isInteger(roundIndex) || roundIndex < 0 || roundIndex >= roundCount) {
    throw new Error(`roundIndex ${roundIndex} out of bounds for roundCount ${roundCount}`);
  }
  const all = selectSeriesWords(seedRaw, roundCount, difficulty);
  const picked = all[roundIndex];
  if (picked === undefined) {
    throw new Error(`No word selected for roundIndex ${roundIndex}`);
  }
  return picked;
}
