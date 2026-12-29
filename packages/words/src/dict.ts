import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import type { DifficultyTier } from './types.js';

function loadWordList(relativePath: string): readonly string[] {
  const url = new URL(relativePath, import.meta.url);
  const raw = readFileSync(url, 'utf8');
  return raw
    .split(/\r?\n/)
    .map((line) => line.trim().toUpperCase())
    .filter((line) => line.length > 0);
}

const EASY_ANSWERS = loadWordList('../data/answers-easy.txt');
const MEDIUM_ANSWERS = loadWordList('../data/answers-medium.txt');
const HARD_ANSWERS = loadWordList('../data/answers-hard.txt');

const ANSWERS_BY_TIER: Readonly<Record<DifficultyTier, readonly string[]>> = {
  easy: EASY_ANSWERS,
  medium: MEDIUM_ANSWERS,
  hard: HARD_ANSWERS,
};

export const ALL_ANSWERS: readonly string[] = [...EASY_ANSWERS, ...MEDIUM_ANSWERS, ...HARD_ANSWERS];

export const ALL_VALID_GUESSES = loadWordList('../data/valid-guesses.txt');

const VALID_GUESS_SET = new Set(ALL_VALID_GUESSES);

export const DICT_VERSION = createHash('sha256')
  .update('easy\n', 'utf8')
  .update(EASY_ANSWERS.join('\n'), 'utf8')
  .update('\nmedium\n', 'utf8')
  .update(MEDIUM_ANSWERS.join('\n'), 'utf8')
  .update('\nhard\n', 'utf8')
  .update(HARD_ANSWERS.join('\n'), 'utf8')
  .update('\nvalid\n', 'utf8')
  .update(ALL_VALID_GUESSES.join('\n'), 'utf8')
  .digest('hex');

export function getAnswersByTier(tier: DifficultyTier): readonly string[] {
  return ANSWERS_BY_TIER[tier];
}

export function isValidWord(word: string): boolean {
  const normalized = word.trim().toUpperCase();
  return VALID_GUESS_SET.has(normalized);
}
