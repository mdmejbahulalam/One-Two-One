import { describe, expect, it } from 'vitest';
import { feedbackAnswerSchema, nps, referralSchema, renewalSchema } from './growth';

describe('nps', () => {
  it('is promoters minus detractors as a percentage', () => {
    expect(nps([10, 9, 8, 7, 6, 0])).toEqual({
      score: 0,
      promoters: 2,
      passives: 2,
      detractors: 2,
    });
    expect(nps([10, 10, 9, 3]).score).toBe(50);
    expect(nps([0, 1]).score).toBe(-100);
  });
  it('has no score without answers', () => {
    expect(nps([]).score).toBeNull();
  });
});

describe('schemas', () => {
  it('requires a date to renew, not to end', () => {
    expect(renewalSchema.safeParse({ outcome: 'renewed', new_date: '', note: '' }).success).toBe(
      false,
    );
    expect(renewalSchema.safeParse({ outcome: 'ended', note: 'Budget' }).success).toBe(true);
    const r = renewalSchema.parse({ outcome: 'renewed', new_date: '2027-06-01', new_value: '' });
    expect(r).toMatchObject({ new_value: null, note: '' });
  });
  it('checks feedback scores', () => {
    expect(feedbackAnswerSchema.safeParse({ score: '11', comment: '' }).success).toBe(false);
    expect(feedbackAnswerSchema.parse({ score: '9', comment: ' ' })).toEqual({
      score: 9,
      comment: null,
    });
  });
  it('makes referral email optional but valid', () => {
    expect(
      referralSchema.parse({ referred_name: 'Dana', referred_email: '', referred_company: '' }),
    ).toMatchObject({ referred_email: null, referred_company: null });
    expect(
      referralSchema.safeParse({ referred_name: 'Dana', referred_email: 'nope' }).success,
    ).toBe(false);
  });
});
