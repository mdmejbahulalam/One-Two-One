import { describe, expect, it } from 'vitest';
import { dateImpact, feeImpact } from '@/components/scope/change-request-card';
import { changeRequestSchema, decisionSchema, messageSchema, preferencesSchema } from './scope';

describe('changeRequestSchema', () => {
  const schema = changeRequestSchema('USD');
  it('parses signed fees and day deltas', () => {
    const r = schema.parse({ title: 'Extra page', fee_delta: '-1,200.50', date_delta: '+7' });
    expect(r.fee_delta).toBe(-120050);
    expect(r.date_delta).toBe(7);
    expect(r.invoice_on_approval).toBe(false);
  });
  it('treats blanks as no change', () => {
    const r = schema.parse({
      title: 'x',
      fee_delta: '',
      date_delta: '',
      invoice_on_approval: 'on',
    });
    expect([r.fee_delta, r.date_delta, r.invoice_on_approval]).toEqual([0, 0, true]);
  });
  it('rejects bad amounts and fractional days', () => {
    expect(schema.safeParse({ title: 'x', fee_delta: '12.345' }).success).toBe(false);
    expect(schema.safeParse({ title: 'x', date_delta: '1.5' }).success).toBe(false);
    expect(schema.safeParse({ title: '' }).success).toBe(false);
  });
});

describe('decisionSchema', () => {
  it('needs a comment to request changes', () => {
    const r = decisionSchema.safeParse({ decision: 'changes_requested', comment: '  ' });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.path).toEqual(['comment']);
  });
  it('allows an approval without a comment', () => {
    expect(decisionSchema.parse({ decision: 'approved' })).toEqual({
      decision: 'approved',
      comment: '',
      reason: '',
    });
  });
});

describe('messageSchema', () => {
  it('defaults to client-visible and rejects other visibilities', () => {
    expect(messageSchema.parse({ body: 'Hi' }).visibility).toBe('client');
    expect(messageSchema.safeParse({ body: 'Hi', visibility: 'public' }).success).toBe(false);
  });
});

describe('preferencesSchema', () => {
  it('accepts known events and channels only', () => {
    expect(preferencesSchema.safeParse({ 'message.posted': 'off' }).success).toBe(true);
    expect(preferencesSchema.safeParse({ 'invoice.sent': 'off' }).success).toBe(true);
    expect(preferencesSchema.safeParse({ 'task.assigned': 'off' }).success).toBe(false);
    expect(preferencesSchema.safeParse({ 'message.posted': 'sms' }).success).toBe(false);
  });
});

describe('impact labels', () => {
  it('formats fee and date impact with a sign', () => {
    expect(feeImpact(45000, 'USD')).toBe('+$450.00');
    expect(feeImpact(-2000, 'GBP')).toBe('-£20.00');
    expect(feeImpact(0, 'USD')).toBe('No fee change');
    expect(dateImpact(7)).toBe('+7 days');
    expect(dateImpact(-1)).toBe('−1 day');
    expect(dateImpact(0)).toBe('No date change');
  });
});
