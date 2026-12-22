import { describe, expect, it } from 'vitest';
import { safeNextPath } from './redirect';

describe('safeNextPath', () => {
  it('keeps same-site paths', () => {
    expect(safeNextPath('/app/northwind/settings/team')).toBe('/app/northwind/settings/team');
    expect(safeNextPath('/invite/abc?x=1#y')).toBe('/invite/abc?x=1#y');
  });

  it.each([
    'https://evil.example',
    '//evil.example',
    '/\\evil.example',
    'javascript:alert(1)',
    'app',
    '',
    '/\u0000x',
    null,
    42,
  ])('rejects %s', (value) => {
    expect(safeNextPath(value)).toBe('/app');
  });
});
