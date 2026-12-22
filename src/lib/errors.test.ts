import { describe, expect, it } from 'vitest';
import { AppError, fail, isAppError, ok, toActionError } from './errors';

describe('errors', () => {
  it('builds results', () => {
    expect(ok(1)).toEqual({ ok: true, data: 1 });
    expect(fail('NOT_FOUND')).toEqual({
      ok: false,
      error: { code: 'NOT_FOUND', message: 'We could not find that.' },
    });
    expect(fail('VALIDATION', 'Bad', { name: ['Required'] })).toEqual({
      ok: false,
      error: { code: 'VALIDATION', message: 'Bad', fieldErrors: { name: ['Required'] } },
    });
  });

  it('recognises AppError', () => {
    const e = new AppError('FORBIDDEN');
    expect(isAppError(e)).toBe(true);
    expect(isAppError(new Error('x'))).toBe(false);
    expect(toActionError(e)).toEqual({
      code: 'FORBIDDEN',
      message: 'You do not have permission to do that.',
    });
  });

  it('never leaks raw database or runtime messages', () => {
    const out = toActionError(new Error('relation "secret_table" does not exist'));
    expect(out).toEqual({
      code: 'INTERNAL',
      message: expect.not.stringContaining('secret_table') as unknown,
    });
    expect(
      toActionError({
        code: '42501',
        message: 'new row violates row-level security policy for table "clients"',
      }).code,
    ).toBe('FORBIDDEN');
    expect(toActionError({ code: '23505', message: 'duplicate key' }).message).not.toContain(
      'duplicate',
    );
    expect(
      toActionError({ code: 'P0001', message: 'PLAN_LIMIT: clients limit 3 reached' }),
    ).toEqual({
      code: 'PLAN_LIMIT',
      message: 'Your plan limit has been reached. Upgrade to add more.',
    });
    expect(toActionError('string thrown').code).toBe('INTERNAL');
  });

  it('shows our own SQL validation messages but nothing else from the database', () => {
    expect(toActionError({ code: '23514', message: 'VALIDATION: "Goals" is required' })).toEqual({
      code: 'VALIDATION',
      message: '"Goals" is required.',
    });
    expect(
      toActionError({
        code: '23505',
        message: 'duplicate key value violates unique constraint "x"',
      }).message,
    ).not.toContain('constraint');
  });
});
