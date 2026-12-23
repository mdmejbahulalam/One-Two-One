import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { parseDsn } = await import('./index');

describe('parseDsn', () => {
  it('builds the envelope endpoint', () => {
    expect(parseDsn('https://abc123@o1.ingest.sentry.io/42')).toEqual({
      endpoint: 'https://o1.ingest.sentry.io/api/42/envelope/',
      key: 'abc123',
    });
  });
  it('rejects malformed values', () => {
    expect(parseDsn('not a url')).toBeNull();
    expect(parseDsn('https://o1.ingest.sentry.io/42')).toBeNull();
  });
});
