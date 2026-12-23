import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { log, scrub } = await import('./log');

describe('scrub', () => {
  it('redacts personal and secret fields', () => {
    expect(
      scrub({ workspace_id: 'w1', email: 'a@b.test', full_name: 'Ava', api_key: 'x', count: 3 }),
    ).toEqual({
      workspace_id: 'w1',
      email: '[redacted]',
      full_name: '[redacted]',
      api_key: '[redacted]',
      count: 3,
    });
  });
});

describe('log', () => {
  it('writes one JSON line', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    log.error('job.failed', { job: 'purge', code: 'P0001' });
    const line = JSON.parse(String(spy.mock.calls[0]?.[0])) as Record<string, unknown>;
    expect(line).toMatchObject({
      level: 'error',
      event: 'job.failed',
      job: 'purge',
      code: 'P0001',
    });
    spy.mockRestore();
  });
});
