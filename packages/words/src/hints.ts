import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

function loadHintsMap(): ReadonlyMap<string, string> {
  const url = new URL('../data/answer-hints.json', import.meta.url);
  const raw = readFileSync(url, 'utf8');
  const parsed = JSON.parse(raw) as Record<string, string>;
  const map = new Map<string, string>();
  for (const [word, hint] of Object.entries(parsed)) {
    map.set(word.trim().toUpperCase(), hint.trim());
  }
  return map;
}

const HINTS_RAW = readFileSync(new URL('../data/answer-hints.json', import.meta.url), 'utf8');
const ANSWER_HINTS = loadHintsMap();

export const HINTS_VERSION = createHash('sha256').update(HINTS_RAW, 'utf8').digest('hex');

export function getHintForWord(word: string): string | undefined {
  return ANSWER_HINTS.get(word.trim().toUpperCase());
}

export function getHintCount(): number {
  return ANSWER_HINTS.size;
}
