import { WORD_LENGTH } from './constants.js';
import type { GuessRow, Pattern, Tile } from './types.js';

export function normalizeWord(word: string): string {
  return word.trim().toUpperCase();
}

export function isValidGuessFormat(word: string): boolean {
  return word.length === WORD_LENGTH && /^[A-Z]{5}$/.test(word);
}

/**
 * Standard two-pass evaluation (§6.6):
 * 1. Mark exact matches and decrement answer's remaining letter counts.
 * 2. Left-to-right, mark non-exact tiles present iff remaining count > 0, decrementing.
 */
export function evaluateGuess(answerRaw: string, guessRaw: string): Pattern {
  const answer = normalizeWord(answerRaw);
  const guess = normalizeWord(guessRaw);

  if (!isValidGuessFormat(answer) || !isValidGuessFormat(guess)) {
    throw new Error(`evaluateGuess requires two 5-letter A-Z words`);
  }

  const remaining = new Map<string, number>();
  const tiles: Tile[] = ['A', 'A', 'A', 'A', 'A'];

  // Pass 1: exact matches
  for (let i = 0; i < WORD_LENGTH; i++) {
    const g = guess[i];
    const a = answer[i];
    if (g === undefined || a === undefined) continue;

    if (g === a) {
      tiles[i] = 'C';
    } else {
      remaining.set(a, (remaining.get(a) ?? 0) + 1);
    }
  }

  // Pass 2: present matches (left-to-right)
  for (let i = 0; i < WORD_LENGTH; i++) {
    if (tiles[i] === 'C') continue;
    const g = guess[i];
    if (g === undefined) continue;

    const count = remaining.get(g) ?? 0;
    if (count > 0) {
      tiles[i] = 'P';
      remaining.set(g, count - 1);
    }
  }

  return [tiles[0] ?? 'A', tiles[1] ?? 'A', tiles[2] ?? 'A', tiles[3] ?? 'A', tiles[4] ?? 'A'];
}

export function isExactPattern(pattern: Pattern): boolean {
  return (
    pattern[0] === 'C' &&
    pattern[1] === 'C' &&
    pattern[2] === 'C' &&
    pattern[3] === 'C' &&
    pattern[4] === 'C'
  );
}

/**
 * Hard mode check (§6.5):
 * - Every revealed exact tile must stay in place in all later guesses.
 * - Every revealed present/exact letter count from a prior row must be met in all later guesses.
 */
export function checkHardMode(priorRows: readonly GuessRow[], guessRaw: string): boolean {
  const guess = normalizeWord(guessRaw);
  const guessCounts = new Map<string, number>();
  for (let i = 0; i < WORD_LENGTH; i++) {
    const ch = guess[i];
    if (ch !== undefined) {
      guessCounts.set(ch, (guessCounts.get(ch) ?? 0) + 1);
    }
  }

  for (const row of priorRows) {
    const requiredCounts = new Map<string, number>();

    for (let i = 0; i < WORD_LENGTH; i++) {
      const tile = row.pattern[i];
      const revealedChar = row.word[i];
      if (tile === undefined || revealedChar === undefined) continue;

      if (tile === 'C') {
        if (guess[i] !== revealedChar) {
          return false;
        }
        requiredCounts.set(revealedChar, (requiredCounts.get(revealedChar) ?? 0) + 1);
      } else if (tile === 'P') {
        requiredCounts.set(revealedChar, (requiredCounts.get(revealedChar) ?? 0) + 1);
      }
    }

    for (const [ch, minCount] of requiredCounts) {
      if ((guessCounts.get(ch) ?? 0) < minCount) {
        return false;
      }
    }
  }

  return true;
}
