import { describe, expect, it } from 'vitest';
import {
  checkHardMode,
  evaluateGuess,
  isExactPattern,
  type Pattern,
  type Tile,
} from '../src/index.js';

/**
 * Independent reference implementation (explicit array splicing)
 * to cross-check the two-pass frequency-map implementation.
 */
function referenceEvaluate(answer: string, guess: string): Pattern {
  const ans: (string | null)[] = Array.from(answer.toUpperCase());
  const g = Array.from(guess.toUpperCase());
  const result: Tile[] = ['A', 'A', 'A', 'A', 'A'];

  for (let i = 0; i < 5; i++) {
    if (g[i] === ans[i]) {
      result[i] = 'C';
      ans[i] = null;
    }
  }

  for (let i = 0; i < 5; i++) {
    if (result[i] === 'C') continue;
    const ch = g[i];
    const idx = ans.findIndex((c) => c === ch);
    if (idx !== -1) {
      result[i] = 'P';
      ans[idx] = null;
    }
  }

  return [result[0] ?? 'A', result[1] ?? 'A', result[2] ?? 'A', result[3] ?? 'A', result[4] ?? 'A'];
}

// Deterministic pseudo-random generator (mulberry32) for reproducible exhaustive test sets.
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function generateWords(count: number, alphabet: string, seed: number): string[] {
  const rng = mulberry32(seed);
  const words: string[] = [];
  for (let i = 0; i < count; i++) {
    let w = '';
    for (let j = 0; j < 5; j++) {
      w += alphabet[Math.floor(rng() * alphabet.length)] ?? 'A';
    }
    words.push(w);
  }
  return words;
}

describe('evaluateGuess (§6.6)', () => {
  it('passes canonical duplicate-letter vectors', () => {
    expect(evaluateGuess('ABIDE', 'SPEED')).toEqual(['A', 'A', 'P', 'A', 'P']);
    expect(evaluateGuess('LLAMA', 'ALLOT')).toEqual(['P', 'C', 'P', 'A', 'A']);
    expect(evaluateGuess('ERASE', 'EERIE')).toEqual(['C', 'A', 'P', 'A', 'C']);
  });

  it('handles lowercase inputs and all-exact / all-absent cases', () => {
    expect(evaluateGuess('crane', 'CRANE')).toEqual(['C', 'C', 'C', 'C', 'C']);
    expect(evaluateGuess('CRANE', 'BOUGH')).toEqual(['A', 'A', 'A', 'A', 'A']);
    expect(isExactPattern(evaluateGuess('CRANE', 'CRANE'))).toBe(true);
    expect(isExactPattern(evaluateGuess('CRANE', 'CRANX'))).toBe(false);
  });

  it('handles heavy duplicate edge cases', () => {
    expect(evaluateGuess('AAAAA', 'AAAAA')).toEqual(['C', 'C', 'C', 'C', 'C']);
    expect(evaluateGuess('AABAA', 'BAAAA')).toEqual(['P', 'C', 'P', 'C', 'C']);
    expect(evaluateGuess('ALLEY', 'LLAMA')).toEqual(['P', 'C', 'P', 'A', 'A']);
    expect(evaluateGuess('PAPER', 'APPLE')).toEqual(['P', 'P', 'C', 'A', 'P']);
    expect(evaluateGuess('BANAL', 'AAABA')).toEqual(['P', 'C', 'A', 'P', 'A']);
    expect(evaluateGuess('SISSY', 'SWISS')).toEqual(['C', 'A', 'P', 'C', 'P']);
  });

  it('matches independent reference over 200 answers x 500 sampled guesses (100k pairs)', () => {
    const answers = generateWords(200, 'ABCDE', 1337);
    const guesses = generateWords(500, 'ABCDE', 4242);

    for (const answer of answers) {
      for (const guess of guesses) {
        expect(evaluateGuess(answer, guess)).toEqual(referenceEvaluate(answer, guess));
      }
    }
  });

  it('throws on non-5-letter inputs', () => {
    expect(() => evaluateGuess('ABCD', 'ABCDE')).toThrow();
    expect(() => evaluateGuess('ABCDE', 'ABCD')).toThrow();
  });
});

describe('checkHardMode (§6.5)', () => {
  it('allows guesses respecting exact and present hints', () => {
    const prior = [{ word: 'CRANE', pattern: evaluateGuess('TRACE', 'CRANE'), receivedAt: 0 }];
    expect(checkHardMode(prior, 'TRACE')).toBe(true);
    expect(checkHardMode(prior, 'GRACE')).toBe(true);
  });

  it('rejects missing exact tile at revealed position', () => {
    const prior = [{ word: 'CRANE', pattern: evaluateGuess('TRACE', 'CRANE'), receivedAt: 0 }];
    // position 2 is 'A' exact, position 4 is 'E' exact
    expect(checkHardMode(prior, 'STARE')).toBe(false);
    expect(checkHardMode(prior, 'CRANK')).toBe(false);
  });

  it('rejects missing present letter', () => {
    const prior = [{ word: 'CRANE', pattern: evaluateGuess('TRACE', 'CRANE'), receivedAt: 0 }];
    // C and R are present
    expect(checkHardMode(prior, 'STAGE')).toBe(false);
    expect(checkHardMode(prior, 'SHAVE')).toBe(false);
  });

  it('enforces minimum count for duplicate revealed letters', () => {
    const prior = [
      // EERIE vs ERASE -> C, A, P, A, C (2 exact E's at 0 and 4, 1 present R)
      { word: 'EERIE', pattern: evaluateGuess('ERASE', 'EERIE'), receivedAt: 0 },
    ];
    expect(checkHardMode(prior, 'ERASE')).toBe(true);
    // Missing second E at position 4
    expect(checkHardMode(prior, 'EARTH')).toBe(false);

    const dupPresent = [
      // SPEED vs ABIDE -> A, A, P, A, P (present E and D)
      { word: 'SPEED', pattern: evaluateGuess('ABIDE', 'SPEED'), receivedAt: 0 },
    ];
    expect(checkHardMode(dupPresent, 'DEVIL')).toBe(true);
    expect(checkHardMode(dupPresent, 'SWAMP')).toBe(false);
  });
});
