import { describe, expect, it } from 'vitest';
import { clientFiltersSchema, clientSchema, sanitizeSearch } from './clients';

describe('clientSchema', () => {
  it('normalises website and money', () => {
    const r = clientSchema('USD').parse({
      name: ' Acme ',
      website: 'acme.example/',
      monthly_value: '1,500.5',
    });
    expect(r).toMatchObject({
      name: 'Acme',
      website: 'https://acme.example',
      monthly_value: 150050,
      status: 'lead',
    });
  });
  it('rejects unknown fields', () => {
    expect(clientSchema('USD').safeParse({ name: 'A', workspace_id: 'x' }).success).toBe(false);
  });
});

describe('clientFiltersSchema', () => {
  it('drops invalid values instead of failing', () => {
    expect(
      clientFiltersSchema.parse({ status: 'vip', tag: 'x', renewal: '45', q: 'acme' }),
    ).toEqual({
      q: 'acme',
      status: undefined,
      tag: undefined,
      assignee: undefined,
      renewal: undefined,
    });
    expect(clientFiltersSchema.parse({ renewal: '30' }).renewal).toBe(30);
  });
});

describe('sanitizeSearch', () => {
  it('removes characters that would change a PostgREST filter', () => {
    expect(sanitizeSearch('acme),name.eq.(x*')).toBe('acme name.eq. x');
    expect(sanitizeSearch('  café  bakery ')).toBe('café bakery');
  });
});
