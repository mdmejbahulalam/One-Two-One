import { expect, test } from '@playwright/test';
import { hasSupabase, signIn } from './helpers';

/*
 * Isolation matrix: two workspaces (Northwind, Bluepeak) × clients × every role. Every
 * resource a role may not read answers 404 (never 403), so IDs reveal nothing.
 * Seed: Acme (Mia assigned), Harbor (Leo assigned), Quarry Coffee in Bluepeak (Sam assigned).
 */

const ACME = '33333333-0000-4000-8000-000000000001';
const HARBOR = '33333333-0000-4000-8000-000000000003';
const QUARRY = '33333333-0000-4000-8000-000000000021';
const ACME_INVOICE = 'aaaaaaaa-0000-4000-8000-000000000002'; // sent
const LUMEN_INVOICE = 'aaaaaaaa-0000-4000-8000-000000000003'; // sent
const QUARRY_INVOICE = 'aaaaaaaa-0000-4000-8000-000000000021'; // partial

const paths = {
  nwAcme: `/app/northwind/clients/${ACME}`,
  nwHarbor: `/app/northwind/clients/${HARBOR}`,
  nwInvoice: `/app/northwind/invoices/${ACME_INVOICE}`,
  nwInvoicePdf: `/app/northwind/invoices/${ACME_INVOICE}/pdf`,
  nwAuditLog: '/app/northwind/settings/audit-log',
  nwBilling: '/app/northwind/settings/billing',
  bpQuarry: `/app/bluepeak/clients/${QUARRY}`,
  bpInvoice: `/app/bluepeak/invoices/${QUARRY_INVOICE}`,
  portalAcmeInvoice: `/portal/northwind/invoices/${ACME_INVOICE}`,
  portalLumenInvoice: `/portal/northwind/invoices/${LUMEN_INVOICE}`,
  portalQuarryInvoice: `/portal/bluepeak/invoices/${QUARRY_INVOICE}`,
} as const;
type Key = keyof typeof paths;

/** Expected status per path; anything not listed must be 404. */
const MATRIX: { who: string; ok: Key[] }[] = [
  {
    who: 'owner@northwind.test',
    ok: ['nwAcme', 'nwHarbor', 'nwInvoice', 'nwInvoicePdf', 'nwAuditLog', 'nwBilling'],
  },
  {
    who: 'admin@northwind.test',
    ok: ['nwAcme', 'nwHarbor', 'nwInvoice', 'nwInvoicePdf', 'nwAuditLog'],
  },
  { who: 'mia@northwind.test', ok: ['nwAcme'] },
  { who: 'leo@northwind.test', ok: ['nwHarbor'] },
  { who: 'owner@bluepeak.test', ok: ['bpQuarry', 'bpInvoice'] },
  { who: 'sam@bluepeak.test', ok: ['bpQuarry'] },
  { who: 'portal@acmebakery.test', ok: ['portalAcmeInvoice'] },
  { who: 'portal@lumendental.test', ok: ['portalLumenInvoice'] },
  { who: 'portal@harborbikes.test', ok: [] },
  { who: 'portal@quarrycoffee.test', ok: ['portalQuarryInvoice'] },
];

test.describe('isolation: workspaces × clients × roles', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  for (const { who, ok } of MATRIX) {
    test(`${who} reads only what it may`, async ({ page }) => {
      test.setTimeout(90_000);
      await signIn(page, who);
      const got: Record<string, number> = {};
      const want: Record<string, number> = {};
      for (const key of Object.keys(paths) as Key[]) {
        got[key] = (await page.request.get(paths[key], { maxRedirects: 0 })).status();
        want[key] = ok.includes(key) ? 200 : 404;
      }
      expect(got).toEqual(want);
    });
  }
});
