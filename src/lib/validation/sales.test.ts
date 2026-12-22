import { describe, expect, it } from 'vitest';
import { itemSchema, proposalSchema, readTemplateBody, signSchema } from './sales';

describe('itemSchema', () => {
  it('computes the line amount in minor units', () => {
    const r = itemSchema('USD').parse({
      description: 'Retainer',
      kind: 'one_time',
      quantity: '2',
      unit_price: '1250.50',
    });
    expect(r).toMatchObject({ unit_price_minor: 125050, amount_minor: 250100, interval: null });
  });

  it('defaults recurring lines to monthly and uses JPY without decimals', () => {
    const r = itemSchema('JPY').parse({
      description: 'Hosting',
      kind: 'recurring',
      quantity: '1.5',
      unit_price: '1000',
    });
    expect(r).toMatchObject({ interval: 'monthly', unit_price_minor: 1000, amount_minor: 1500 });
  });

  it('rejects zero or over-precise quantities', () => {
    for (const quantity of ['0', '1.2345', 'abc']) {
      expect(
        itemSchema('USD').safeParse({
          description: 'x',
          kind: 'one_time',
          quantity,
          unit_price: '1',
        }).success,
      ).toBe(false);
    }
  });
});

describe('proposalSchema', () => {
  it('maps empty optional fields to null', () => {
    const r = proposalSchema('USD').parse({
      title: 'SEO',
      revision_limit: '2',
      valid_until: '',
      project_template_id: '',
      client_status_on_accept: '',
      items: [],
    });
    expect(r).toMatchObject({
      valid_until: null,
      project_template_id: null,
      client_status_on_accept: null,
      revision_limit: 2,
    });
  });
});

describe('readTemplateBody', () => {
  it('reads legacy summary/exclusions keys', () => {
    const b = readTemplateBody({ summary: 'Hello', exclusions: 'Ads', revision_limit: 3 });
    expect(b).toMatchObject({
      summary_md: 'Hello',
      exclusions_md: 'Ads',
      revision_limit: 3,
      items: [],
    });
  });
});

describe('signSchema', () => {
  it('needs a name and the consent box', () => {
    expect(signSchema.safeParse({ name: 'Basil Moss', consent: 'on' }).success).toBe(true);
    expect(signSchema.safeParse({ name: 'B', consent: 'on' }).success).toBe(false);
    expect(signSchema.safeParse({ name: 'Basil Moss' }).success).toBe(false);
  });
});
