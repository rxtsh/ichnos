import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  computeCommitment,
  createRoundSecret,
  generateSalt,
  verifyCommitment,
} from '../src/index.js';

describe('commit-reveal (§6.7)', () => {
  it('generates a 16-byte (32 hex char) salt', () => {
    const s1 = generateSalt();
    const s2 = generateSalt();
    expect(s1).toMatch(/^[0-9a-f]{32}$/);
    expect(s2).toMatch(/^[0-9a-f]{32}$/);
    expect(s1).not.toBe(s2);
  });

  it('computes SHA256(word + ":" + salt) in uppercase normalized form', () => {
    const salt = '0123456789abcdef0123456789abcdef';
    const expected = createHash('sha256').update(`CRANE:${salt}`, 'utf8').digest('hex');
    expect(computeCommitment('CRANE', salt)).toBe(expected);
    expect(computeCommitment('crane', salt)).toBe(expected);
  });

  it('creates a round secret whose commitment verifies and rejects tampering', () => {
    const secret = createRoundSecret('trace');
    expect(secret.word).toBe('TRACE');
    expect(secret.salt).toMatch(/^[0-9a-f]{32}$/);
    expect(secret.commitment).toMatch(/^[0-9a-f]{64}$/);

    expect(verifyCommitment(secret.word, secret.salt, secret.commitment)).toBe(true);
    expect(verifyCommitment('trace', secret.salt, secret.commitment)).toBe(true);

    // Wrong word / wrong salt / wrong commitment must fail
    expect(verifyCommitment('CRANE', secret.salt, secret.commitment)).toBe(false);
    expect(verifyCommitment(secret.word, 'f'.repeat(32), secret.commitment)).toBe(false);
    expect(verifyCommitment(secret.word, secret.salt, '0'.repeat(64))).toBe(false);
  });
});
