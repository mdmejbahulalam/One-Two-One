import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { certificateRows, formatHash, isSha256Hex } from './evidence';

const hash = createHash('sha256').update('{"title": "Contract"}').digest('hex');
const sig = {
  signer_kind: 'client' as const,
  signer_name: 'Lena Ortiz',
  signer_email: 'portal@lumendental.test',
  signed_at: '2027-01-10T03:04:05Z',
  ip: '203.0.113.7',
  user_agent: 'Mozilla/5.0',
  consent_text: 'I agree…',
  body_sha256: hash,
};

describe('signature hash', () => {
  it('recognises a SHA-256 hex digest', () => {
    expect(isSha256Hex(hash)).toBe(true);
    expect(isSha256Hex(hash.toUpperCase())).toBe(false);
    expect(isSha256Hex(hash.slice(1))).toBe(false);
  });
  it('formats in groups of 8', () => {
    expect(formatHash(hash).split(' ')).toHaveLength(8);
    expect(formatHash(hash).replace(/ /g, '')).toBe(hash);
    expect(() => formatHash('abc')).toThrow();
  });
});

describe('certificateRows', () => {
  it('shows UTC and workspace time, IP and hash match', () => {
    const rows = Object.fromEntries(certificateRows(sig, 'America/New_York', hash));
    expect(rows['Signed at (UTC)']).toBe('2027-01-10 03:04:05 UTC');
    expect(rows['Signed at (America/New_York)']).toBe('2027-01-09 22:04:05 EST');
    expect(rows['IP address']).toBe('203.0.113.7');
    expect(rows['Hash matches contract']).toBe('Yes');
  });
  it('flags a hash that does not match the contract', () => {
    const other = createHash('sha256').update('changed').digest('hex');
    expect(Object.fromEntries(certificateRows(sig, 'UTC', other))['Hash matches contract']).toMatch(
      /^NO/,
    );
  });
});
