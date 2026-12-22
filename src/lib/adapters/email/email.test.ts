import { mkdtemp, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ConsoleEmailAdapter } from './console';
import { ResendEmailAdapter } from './resend';

const msg = { to: 'a@example.test', subject: 'Hi', html: '<p>Hi</p>', text: 'Hi', tag: 'invite' };

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ConsoleEmailAdapter', () => {
  it('logs and optionally captures messages as JSON lines', async () => {
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const file = join(await mkdtemp(join(tmpdir(), 'mail-')), 'out.jsonl');
    const { id } = await new ConsoleEmailAdapter(file).send(msg);
    const line = JSON.parse((await readFile(file, 'utf8')).trim()) as Record<string, unknown>;
    expect(line).toMatchObject({ id, to: msg.to, subject: 'Hi', text: 'Hi' });
  });
});

describe('ResendEmailAdapter', () => {
  it('posts to the Resend API with an idempotency key', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response(JSON.stringify({ id: 're_1' }), { status: 200 })),
    );
    const out = await new ResendEmailAdapter('key', 'Us <no-reply@x.test>', fetchMock).send({
      ...msg,
      idempotencyKey: 'k1',
    });
    expect(out).toEqual({ id: 're_1' });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe('https://api.resend.com/emails');
    expect((init.headers as Record<string, string>)['Idempotency-Key']).toBe('k1');
    expect(JSON.parse(init.body as string)).toMatchObject({
      to: ['a@example.test'],
      from: 'Us <no-reply@x.test>',
    });
  });

  it('throws without leaking the response body', async () => {
    const fetchMock = vi.fn(() =>
      Promise.resolve(new Response('a@example.test is invalid', { status: 422 })),
    );
    await expect(new ResendEmailAdapter('key', 'x', fetchMock).send(msg)).rejects.toThrow(
      'Resend responded with 422',
    );
  });
});
