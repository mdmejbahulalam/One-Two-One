import { describe, expect, it } from 'vitest';
import { generateInviteToken, hashInviteToken, isInviteToken } from './token';

describe('invitation tokens', () => {
  it('generates 43-character url-safe tokens with a sha256 hash', () => {
    const { token, hash } = generateInviteToken();
    expect(isInviteToken(token)).toBe(true);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hashInviteToken(token)).toBe(hash);
  });

  it('never repeats', () => {
    const seen = new Set(Array.from({ length: 200 }, () => generateInviteToken().token));
    expect(seen.size).toBe(200);
  });

  it('matches the database hash (app.token_hash) for a known value', () => {
    // Value of `select app.token_hash(repeat('a', 43))` on the migrated database.
    expect(hashInviteToken('a'.repeat(43))).toBe(
      '66d34fba71f8f450f7e45598853e53bfc23bbd129027cbb131a2f4ffd7878cd0',
    );
  });

  it('rejects malformed tokens', () => {
    expect(isInviteToken('short')).toBe(false);
    expect(isInviteToken('a'.repeat(42) + '!')).toBe(false);
    expect(isInviteToken('a'.repeat(44))).toBe(false);
  });
});
