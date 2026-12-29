import { describe, expect, it } from 'vitest';
import {
  ALL_ANSWERS,
  ALL_VALID_GUESSES,
  DICT_VERSION,
  getAnswersByTier,
  isValidWord,
} from '../src/index.js';

describe('dictionary & tiers (§6.7)', () => {
  it('loads ~2,500 unique 5-letter uppercase answers split across easy, medium, hard', () => {
    const easy = getAnswersByTier('easy');
    const medium = getAnswersByTier('medium');
    const hard = getAnswersByTier('hard');

    expect(easy.length).toBeGreaterThanOrEqual(700);
    expect(medium.length).toBeGreaterThanOrEqual(700);
    expect(hard.length).toBeGreaterThanOrEqual(700);
    expect(ALL_ANSWERS.length).toBe(easy.length + medium.length + hard.length);
    expect(ALL_ANSWERS.length).toBeGreaterThanOrEqual(2400);
    expect(ALL_ANSWERS.length).toBeLessThanOrEqual(2600);

    // Zero duplicates across all tiers combined
    expect(new Set(ALL_ANSWERS).size).toBe(ALL_ANSWERS.length);

    for (const w of ALL_ANSWERS) {
      expect(w).toMatch(/^[A-Z]{5}$/);
    }
  });

  it('loads >=10,000 unique valid guesses that form a strict superset of answers', () => {
    expect(ALL_VALID_GUESSES.length).toBeGreaterThanOrEqual(10_000);
    expect(new Set(ALL_VALID_GUESSES).size).toBe(ALL_VALID_GUESSES.length);

    for (const w of ALL_VALID_GUESSES) {
      expect(w).toMatch(/^[A-Z]{5}$/);
    }

    for (const answer of ALL_ANSWERS) {
      expect(isValidWord(answer)).toBe(true);
      expect(isValidWord(answer.toLowerCase())).toBe(true);
    }

    expect(isValidWord('ZZZZZ')).toBe(false);
    expect(isValidWord('CAT')).toBe(false);
    expect(isValidWord('12345')).toBe(false);
  });

  it('exposes a deterministic SHA-256 hex DICT_VERSION content hash', () => {
    expect(DICT_VERSION).toMatch(/^[0-9a-f]{64}$/);
  });
});
