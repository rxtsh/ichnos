import { describe, expect, it } from 'vitest';
import {
  TIER_SCHEDULE,
  generateSeriesSeed,
  getAnswersByTier,
  selectRoundWord,
  selectSeriesWords,
} from '../src/index.js';

describe('seeded word selection (§6.1)', () => {
  it('matches the binding tier schedules', () => {
    expect(TIER_SCHEDULE[1]).toEqual(['medium']);
    expect(TIER_SCHEDULE[3]).toEqual(['easy', 'medium', 'medium']);
    expect(TIER_SCHEDULE[5]).toEqual(['easy', 'medium', 'medium', 'hard', 'hard']);
  });

  it('generates a 32-byte (64 hex char) series seed', () => {
    const s1 = generateSeriesSeed();
    const s2 = generateSeriesSeed();
    expect(s1).toMatch(/^[0-9a-f]{64}$/);
    expect(s2).toMatch(/^[0-9a-f]{64}$/);
    expect(s1).not.toBe(s2);
  });

  it('selects words deterministically from seed and round index', () => {
    const seed = 'a'.repeat(64);
    const first = selectSeriesWords(seed, 5);
    const second = selectSeriesWords(seed, 5);
    expect(first).toEqual(second);
    expect(selectRoundWord(seed, 5, 2)).toEqual(first[2]);
  });

  it('assigns each word from the scheduled tier with zero repeats across 500 seeds', () => {
    const easySet = new Set(getAnswersByTier('easy'));
    const mediumSet = new Set(getAnswersByTier('medium'));
    const hardSet = new Set(getAnswersByTier('hard'));
    const tierSets = { easy: easySet, medium: mediumSet, hard: hardSet };

    for (let i = 0; i < 500; i++) {
      const seed = i.toString(16).padStart(64, '0');
      for (const roundCount of [1, 3, 5] as const) {
        const picked = selectSeriesWords(seed, roundCount);
        const schedule = TIER_SCHEDULE[roundCount];
        expect(picked).toHaveLength(roundCount);

        const seenWords = new Set<string>();
        for (let r = 0; r < roundCount; r++) {
          const entry = picked[r];
          const expectedTier = schedule[r];
          expect(entry).toBeDefined();
          expect(expectedTier).toBeDefined();
          if (entry === undefined || expectedTier === undefined) continue;

          expect(entry.tier).toBe(expectedTier);
          expect(tierSets[expectedTier].has(entry.word)).toBe(true);
          expect(seenWords.has(entry.word)).toBe(false);
          seenWords.add(entry.word);
        }
      }
    }
  });

  it('rejects malformed seeds and out-of-range round indices', () => {
    expect(() => selectSeriesWords('not-hex', 3)).toThrow();
    expect(() => selectSeriesWords('abcd', 3)).toThrow();
    expect(() => selectRoundWord('a'.repeat(64), 3, 3)).toThrow();
    expect(() => selectRoundWord('a'.repeat(64), 3, -1)).toThrow();
  });

  it('selects all words from the requested fixed difficulty tier with zero repeats', () => {
    const seed = 'b'.repeat(64);
    for (const difficulty of ['easy', 'medium', 'hard'] as const) {
      const pool = new Set(getAnswersByTier(difficulty));
      const picked = selectSeriesWords(seed, 5, difficulty);
      expect(picked).toHaveLength(5);
      const seen = new Set<string>();
      for (const entry of picked) {
        expect(entry.tier).toBe(difficulty);
        expect(pool.has(entry.word)).toBe(true);
        expect(seen.has(entry.word)).toBe(false);
        seen.add(entry.word);
      }
      expect(selectRoundWord(seed, 5, 3, difficulty)).toEqual(picked[3]);
    }
  });
});
