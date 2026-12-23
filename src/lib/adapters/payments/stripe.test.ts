import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { verifyStripeSignature } = await import('./stripe');

const secret = 'whsec_test_secret';
const payload = '{"id":"evt_1","type":"checkout.session.completed"}';
const sign = (t: number, body = payload, key = secret) =>
  createHmac('sha256', key)
    .update(`${String(t)}.${body}`)
    .digest('hex');

describe('verifyStripeSignature', () => {
  const now = 1_800_000_000_000;
  const t = now / 1000;
  it('accepts a valid signature', () => {
    expect(verifyStripeSignature(payload, `t=${String(t)},v1=${sign(t)}`, secret, now)).toBe(true);
  });
  it('accepts when one of several v1 signatures matches (secret rotation)', () => {
    const header = `t=${String(t)},v1=${sign(t, payload, 'old')},v1=${sign(t)}`;
    expect(verifyStripeSignature(payload, header, secret, now)).toBe(true);
  });
  it('rejects a changed body, a wrong secret, a missing header and junk', () => {
    expect(verifyStripeSignature(`${payload} `, `t=${String(t)},v1=${sign(t)}`, secret, now)).toBe(
      false,
    );
    expect(
      verifyStripeSignature(payload, `t=${String(t)},v1=${sign(t, payload, 'x')}`, secret, now),
    ).toBe(false);
    expect(verifyStripeSignature(payload, null, secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, 'garbage', secret, now)).toBe(false);
    expect(verifyStripeSignature(payload, `t=${String(t)},v1=zz`, secret, now)).toBe(false);
  });
  it('rejects old timestamps (replay)', () => {
    const old = t - 301;
    expect(verifyStripeSignature(payload, `t=${String(old)},v1=${sign(old)}`, secret, now)).toBe(
      false,
    );
  });
});
