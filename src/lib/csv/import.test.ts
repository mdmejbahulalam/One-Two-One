import { describe, expect, it } from 'vitest';
import { autoMap, csvSafe, toRpcRow, validateRows, type ColumnMapping } from './import';

describe('autoMap', () => {
  it('maps common header names regardless of case and separators', () => {
    const m = autoMap(['Company Name', 'URL', 'MRR', 'Contact_Email', 'Decision maker', 'Notes']);
    expect(m.name).toBe(0);
    expect(m.website).toBe(1);
    expect(m.monthly_value).toBe(2);
    expect(m.contact_email).toBe(3);
    expect(m.contact_name).toBe(4);
    expect(m.status).toBeNull();
  });
  it('uses each column once', () => {
    const m = autoMap(['email', 'email']);
    expect(m.contact_email).toBe(0);
  });
});

describe('validateRows', () => {
  const mapping: ColumnMapping = {
    name: 0,
    website: 1,
    industry: null,
    status: 2,
    renewal_date: 3,
    monthly_value: 4,
    contact_name: 5,
    contact_email: 6,
    contact_phone: null,
  };

  it('normalises valid rows', () => {
    const { valid, errors } = validateRows(
      [['Acme', 'acme.example', 'Active', '2027-01-31', '1,250.50', 'Ava', 'AVA@ACME.TEST']],
      mapping,
      'USD',
    );
    expect(errors).toEqual([]);
    expect(valid[0]).toEqual({
      row: 1,
      data: {
        name: 'Acme',
        website: 'https://acme.example',
        industry: null,
        status: 'active',
        renewal_date: '2027-01-31',
        monthly_value: 125050,
        contact_name: 'Ava',
        contact_email: 'ava@acme.test',
        contact_phone: null,
      },
    });
  });

  it('reports every problem per row with the row number and skips blank lines', () => {
    const { valid, errors } = validateRows(
      [
        ['', 'not a site', 'vip', '31/01/2027', 'ten', '', 'nope'],
        ['', '', '', '', '', '', ''],
        ['Fine', '', '', '', '', '', ''],
      ],
      mapping,
      'USD',
    );
    expect(valid.map((v) => v.row)).toEqual([3]);
    expect(errors).toHaveLength(1);
    expect(errors[0]?.row).toBe(1);
    expect(errors[0]?.messages).toEqual(
      expect.arrayContaining([
        'Client name is required',
        'Enter a website like acme.com.',
        'Status must be one of: lead, onboarding, active, paused, ended',
        'Enter a date as YYYY-MM-DD.',
        'Enter an amount like 1500 or 1500.50.',
        'Contact email is not valid',
      ]),
    );
  });

  it('needs a contact name when a contact email is given', () => {
    const { errors } = validateRows([['Acme', '', '', '', '', '', 'a@b.test']], mapping, 'USD');
    expect(errors[0]?.messages).toEqual(['A contact email needs a contact name']);
  });

  it('produces the RPC row shape', () => {
    const { valid } = validateRows([['Acme', '', '', '', '', '', '']], mapping, 'USD');
    const first = valid[0];
    if (!first) throw new Error('expected a valid row');
    expect(toRpcRow(first.data)).toMatchObject({
      name: 'Acme',
      status: 'lead',
      monthly_value_minor: 0,
      website: '',
    });
  });
});

describe('currency', () => {
  it('uses the workspace currency for minor units', () => {
    const m = autoMap(['name', 'mrr']);
    expect(validateRows([['A', '1500']], m, 'JPY').valid[0]?.data.monthly_value).toBe(1500);
    expect(validateRows([['A', '1500.5']], m, 'JPY').errors[0]?.messages).toEqual([
      'Enter an amount like 1500 or 1500.50.',
    ]);
  });
});

describe('csvSafe', () => {
  it('neutralises formulas', () => {
    expect(csvSafe('=HYPERLINK("x")')).toBe(`'=HYPERLINK("x")`);
    expect(csvSafe('+1 555')).toBe(`'+1 555`);
    expect(csvSafe('Acme')).toBe('Acme');
    expect(csvSafe(null)).toBe('');
    expect(csvSafe(1500)).toBe('1500');
  });
});

describe('500-row fixture (tests/fixtures/clients-500.csv)', () => {
  it('maps automatically and reports mixed errors per row', async () => {
    const { readFile } = await import('node:fs/promises');
    const Papa = (await import('papaparse')).default;
    const text = await readFile(
      new URL('../../../tests/fixtures/clients-500.csv', import.meta.url),
      'utf8',
    );
    const parsed = Papa.parse<string[]>(text, { skipEmptyLines: 'greedy' });
    const [head = [], ...body] = parsed.data;
    expect(body).toHaveLength(500);
    const mapping = autoMap(head);
    expect(mapping).toMatchObject({
      name: 0,
      website: 1,
      status: 2,
      monthly_value: 3,
      renewal_date: 4,
      contact_name: 5,
      contact_email: 6,
    });
    const { valid, errors } = validateRows(body, mapping, 'USD');
    expect(valid).toHaveLength(444);
    expect(errors).toHaveLength(56);
    expect(errors.find((e) => e.row === 50)?.messages).toContain('Client name is required');
    expect(errors.find((e) => e.row === 37)?.messages).toContain('Contact email is not valid');
    expect(valid.find((v) => v.row === 25)?.data.monthly_value).toBe(25050);
  });
});
