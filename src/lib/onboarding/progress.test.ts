import { describe, expect, it } from 'vitest';
import { onboardingProgress } from './progress';

describe('onboardingProgress', () => {
  it('is 0 of 0 when nothing is assigned', () => {
    expect(onboardingProgress({ checklistItems: [], responses: [], fileRequests: [] })).toEqual({
      done: 0,
      total: 0,
      percent: 0,
    });
  });

  it('counts required items, forms and file requests; ignores optional items and cancelled requests', () => {
    const p = onboardingProgress({
      checklistItems: [
        { required: true, done_at: '2026-12-01T00:00:00Z' },
        { required: true, done_at: null },
        { required: false, done_at: null },
      ],
      responses: [{ status: 'submitted' }, { status: 'draft' }],
      fileRequests: [{ status: 'fulfilled' }, { status: 'cancelled' }],
    });
    expect(p).toEqual({ done: 3, total: 5, percent: 60 });
  });

  it('reaches 100 only when everything counted is done', () => {
    expect(
      onboardingProgress({
        checklistItems: [],
        responses: [{ status: 'submitted' }],
        fileRequests: [{ status: 'fulfilled' }, { status: 'open' }],
      }).percent,
    ).toBe(66);
    expect(
      onboardingProgress({
        checklistItems: [],
        responses: [{ status: 'submitted' }],
        fileRequests: [{ status: 'fulfilled' }],
      }).percent,
    ).toBe(100);
  });

  it('rounds down (2 of 3 is 66, never 67 or 100 early)', () => {
    expect(
      onboardingProgress({
        checklistItems: [
          { required: true, done_at: 'x' },
          { required: true, done_at: 'x' },
          { required: true, done_at: null },
        ],
        responses: [],
        fileRequests: [],
      }).percent,
    ).toBe(66);
  });
});
