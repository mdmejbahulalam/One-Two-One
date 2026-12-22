import { describe, expect, it } from 'vitest';
import { newPasswordSchema, signInSchema, signUpSchema, totpCodeSchema } from './auth';

describe('auth validation', () => {
  it('normalises email and rejects unknown fields', () => {
    expect(signInSchema.parse({ email: ' Ada@Example.TEST ', password: 'x' }).email).toBe(
      'ada@example.test',
    );
    expect(
      signInSchema.safeParse({ email: 'a@b.test', password: 'x', role: 'owner' }).success,
    ).toBe(false);
  });

  it('requires a 10–72 character password on sign-up', () => {
    const base = { fullName: 'Ada', email: 'a@b.test' };
    expect(signUpSchema.safeParse({ ...base, password: 'short' }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...base, password: 'long-enough-1' }).success).toBe(true);
    expect(signUpSchema.safeParse({ ...base, password: 'x'.repeat(73) }).success).toBe(false);
  });

  it('checks password confirmation and TOTP codes', () => {
    expect(
      newPasswordSchema.safeParse({ password: 'abcdefghij', confirm: 'abcdefghik' }).success,
    ).toBe(false);
    expect(totpCodeSchema.safeParse('123456').success).toBe(true);
    expect(totpCodeSchema.safeParse('12345a').success).toBe(false);
  });
});
