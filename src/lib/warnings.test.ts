import { describe, expect, it } from 'vitest';
import { isWarningKind, WARNING_KINDS, WARNING_LABELS } from './warnings';

describe('warnings', () => {
  it('labels every kind', () => {
    for (const k of WARNING_KINDS) expect(WARNING_LABELS[k]).toBeTruthy();
  });
  it('recognises kinds', () => {
    expect(isWarningKind('late_payment')).toBe(true);
    expect(isWarningKind('nope')).toBe(false);
  });
});
