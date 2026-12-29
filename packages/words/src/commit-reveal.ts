import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import type { RoundSecret } from './types.js';

export const SALT_BYTES = 16;

export function generateSalt(): string {
  return randomBytes(SALT_BYTES).toString('hex');
}

export function computeCommitment(word: string, salt: string): string {
  const normalized = word.trim().toUpperCase();
  return createHash('sha256').update(`${normalized}:${salt}`, 'utf8').digest('hex');
}

export function createRoundSecret(word: string, salt: string = generateSalt()): RoundSecret {
  const normalized = word.trim().toUpperCase();
  return {
    word: normalized,
    salt,
    commitment: computeCommitment(normalized, salt),
  };
}

export function verifyCommitment(word: string, salt: string, expectedCommitment: string): boolean {
  const actualHex = computeCommitment(word, salt);
  const expectedNormalized = expectedCommitment.trim().toLowerCase();
  if (actualHex.length !== expectedNormalized.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(actualHex, 'utf8'), Buffer.from(expectedNormalized, 'utf8'));
}
