import { describe, expect, it } from 'vitest';
import { evaluateGuess, type Pattern, type Tile } from '../../engine/src/index.js';
import { ALL_ANSWERS, ALL_VALID_GUESSES } from '../src/index.js';

function referenceEvaluate(answer: string, guess: string): Pattern {
  const ans: (string | null)[] = Array.from(answer);
  const g = Array.from(guess);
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

function sampleGuesses(pool: readonly string[], count: number): string[] {
  const step = Math.max(1, Math.floor(pool.length / count));
  const out: string[] = [];
  for (let i = 0; i < pool.length && out.length < count; i += step) {
    const w = pool[i];
    if (w !== undefined) out.push(w);
  }
  return out;
}

describe('full answer list evaluation cross-check (§6.6)', () => {
  it('matches independent reference over full answer list x 500 sampled guesses', () => {
    const guesses = sampleGuesses(ALL_VALID_GUESSES, 500);
    expect(guesses).toHaveLength(500);

    for (const answer of ALL_ANSWERS) {
      for (const guess of guesses) {
        const actual = evaluateGuess(answer, guess);
        const expected = referenceEvaluate(answer, guess);
        if (
          actual[0] !== expected[0] ||
          actual[1] !== expected[1] ||
          actual[2] !== expected[2] ||
          actual[3] !== expected[3] ||
          actual[4] !== expected[4]
        ) {
          throw new Error(
            `Mismatch for answer=${answer} guess=${guess}: actual=${actual.join('')} expected=${expected.join('')}`,
          );
        }
      }
    }
  }, 30_000);
});
