import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { ALL_ANSWERS, HINTS_VERSION, getHintCount, getHintForWord } from '../src/index.js';

describe('answer hints dataset', () => {
  it('covers 100% of answer words with concise, non-empty, spoiler-free clues', () => {
    const raw = readFileSync(new URL('../data/answer-hints.json', import.meta.url), 'utf8');
    const json = JSON.parse(raw) as Record<string, string>;
    const answerSet = new Set(ALL_ANSWERS);

    expect(getHintCount()).toBe(ALL_ANSWERS.length);
    expect(Object.keys(json).length).toBe(ALL_ANSWERS.length);
    expect(HINTS_VERSION).toMatch(/^[0-9a-f]{64}$/);

    for (const key of Object.keys(json)) {
      expect(answerSet.has(key), `orphan hint key: ${key}`).toBe(true);
    }

    for (const word of ALL_ANSWERS) {
      const hint = getHintForWord(word);
      expect(hint, `missing hint for ${word}`).toBeDefined();
      const text = hint ?? '';
      expect(text.length, `hint too short for ${word}: "${text}"`).toBeGreaterThanOrEqual(10);
      expect(text.length, `hint too long for ${word}: "${text}"`).toBeLessThanOrEqual(160);

      const escaped = word.toLowerCase().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const exactLeak = new RegExp(`\\b${escaped}\\b`, 'i');
      expect(exactLeak.test(text), `exact word leak for ${word}: "${text}"`).toBe(false);
    }
  });

  it('normalizes lookup casing and returns undefined for unknown words', () => {
    expect(getHintForWord('abide')).toBeTruthy();
    expect(getHintForWord('  ABIDE  ')).toBe(getHintForWord('ABIDE'));
    expect(getHintForWord('ZZZZZ')).toBeUndefined();
  });
});
