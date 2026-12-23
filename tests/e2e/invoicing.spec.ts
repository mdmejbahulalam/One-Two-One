import { expect, test, type Page } from '@playwright/test';
import {
  admin,
  capturedLink,
  expectNoSeriousA11yIssues,
  hasSupabase,
  resetRateLimits,
  signIn,
} from './helpers';

const NORTHWIND = '22222222-0000-4000-8000-000000000001';
const ACME = '33333333-0000-4000-8000-000000000001';
const usd = (minor: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(minor / 100);

async function runCron(job: string): Promise<void> {
  const base = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.PORT ?? '3000'}`;
  const res = await fetch(`${base}/api/cron/${job}`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ''}` },
  });
  expect(res.status, `cron ${job}`).toBe(200);
}

async function recordPayment(page: Page, amount?: string): Promise<void> {
  await page.getByRole('button', { name: 'Record payment' }).click();
  const dialog = page.getByRole('dialog');
  if (amount) await dialog.getByLabel('Amount (USD)').fill(amount);
  await dialog.getByRole('button', { name: 'Record payment' }).click();
  await expect(page.getByText('Payment recorded.')).toBeVisible();
  await expect(dialog).toBeHidden();
}

test.describe('Phase 6: send an invoice and record payment', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');
  test.describe.configure({ mode: 'serial' });

  test.beforeAll(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
  });

  test('dashboard figures match the database', async ({ page }) => {
    const db = admin();
    const expected = async () => {
      const { count: active } = await db
        .from('clients')
        .select('id', { count: 'exact', head: true })
        .eq('workspace_id', NORTHWIND)
        .eq('status', 'active')
        .is('deleted_at', null);
      const { data: open } = await db
        .from('invoices')
        .select('total_minor, amount_paid_minor')
        .eq('workspace_id', NORTHWIND)
        .in('status', ['sent', 'partial', 'overdue']);
      const unpaid = (open ?? []).reduce(
        (s, i: { total_minor: number; amount_paid_minor: number }) =>
          s + i.total_minor - i.amount_paid_minor,
        0,
      );
      return { active: String(active ?? 0), unpaid: usd(unpaid) };
    };
    await signIn(page, 'owner@northwind.test', '/app/northwind/dashboard');
    await expect(page.getByRole('heading', { name: 'Home', level: 1 })).toBeVisible();
    await expectNoSeriousA11yIssues(page);
    // Other specs add clients in parallel, so compare against a fresh read each time.
    await expect
      .poll(async () => {
        const want = await expected();
        await page.reload();
        const active = await page.getByTestId('tile-active-clients').innerText();
        const unpaid = await page.getByTestId('tile-unpaid').innerText();
        return active.includes(want.active) && unpaid.includes(want.unpaid);
      })
      .toBe(true);
    // Each tile opens its pre-filtered list.
    await page.getByTestId('tile-unpaid').click();
    await expect(page).toHaveURL(/\/invoices\?status=unpaid$/);
    await expect(page.getByRole('link', { name: 'Unpaid', exact: true })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  test('create → send → partial payment → paid → client sees Paid; notification received', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const stamp = Date.now().toString(36);
    const line = `E2E technical audit ${stamp}`;

    // Owner drafts an invoice for Acme from the client hub.
    const agency = await (await browser.newContext()).newPage();
    await signIn(agency, 'owner@northwind.test', `/app/northwind/clients/${ACME}/invoices`);
    await expectNoSeriousA11yIssues(agency);
    await agency.getByRole('button', { name: 'New invoice' }).click();
    await agency.getByRole('dialog').getByRole('button', { name: 'Create draft' }).click();
    await expect(agency).toHaveURL(/\/app\/northwind\/invoices\/[0-9a-f-]{36}$/);
    const invoiceId = agency.url().split('/').at(-1) ?? '';

    await agency.getByLabel('Line 1 description').fill(line);
    await agency.getByLabel('Qty').fill('2');
    await agency.getByLabel('Unit price (USD)').fill('500');
    await agency.getByLabel('Tax rate (%)').fill('10');
    await expect(agency.getByTestId('invoice-total')).toHaveText('$1,100.00');
    await agency.getByRole('button', { name: 'Net 30' }).click();
    await agency.getByRole('button', { name: 'Save draft' }).click();
    await expect(agency.getByText('Draft saved.')).toBeVisible();
    await expectNoSeriousA11yIssues(agency);

    // Send: locked, PDF stored, billing email queued.
    await agency.getByRole('button', { name: 'Send invoice' }).click();
    await agency.getByRole('alertdialog').getByRole('button', { name: 'Send invoice' }).click();
    await expect(agency.getByText('Invoice sent.')).toBeVisible();
    const title = agency.getByRole('heading', { level: 1 });
    await expect(title).toContainText('Sent');
    await expect(agency.getByRole('button', { name: 'Save draft' })).toHaveCount(0);

    // The email worker delivers the invoice email with the portal link.
    const portalLink = new RegExp(`https?://\\S+/portal/northwind/invoices/${invoiceId}`);
    await expect
      .poll(
        async () => {
          await runCron('email-outbox');
          return capturedLink('portal@acmebakery.test', portalLink).then(
            () => true,
            () => false,
          );
        },
        { timeout: 60_000 },
      )
      .toBe(true);

    // Partial payment → Partial; the rest → Paid.
    await recordPayment(agency, '400');
    await expect(title).toContainText('Part paid');
    await expect(agency.getByTestId('invoice-due')).toHaveText('$700.00');
    await recordPayment(agency);
    await expect(title).toContainText('Paid');
    await expect(agency.getByTestId('invoice-due')).toHaveText('$0.00');
    await expect(agency.getByTestId('payments').getByRole('listitem')).toHaveCount(2);

    // Client sees it paid in the portal.
    const portal = await (await browser.newContext()).newPage();
    await signIn(portal, 'portal@acmebakery.test', `/portal/northwind/invoices/${invoiceId}`);
    await expect(portal.getByRole('heading', { name: /Invoice / })).toContainText('Paid');
    await expect(portal.getByText(line)).toBeVisible();
    await expect(portal.getByTestId('invoice-due')).toHaveText('$0.00');
    await expectNoSeriousA11yIssues(portal);

    // The admin was notified that it was paid.
    const adminPage = await (await browser.newContext()).newPage();
    await signIn(adminPage, 'admin@northwind.test', '/app/northwind/dashboard');
    await expect(adminPage.getByTestId('notification-bell')).toHaveAccessibleName(/unread/);
    await adminPage.getByTestId('notification-bell').click();
    const note = adminPage
      .getByTestId('notifications')
      .getByRole('listitem')
      .filter({ hasText: 'Acme Bakery paid' })
      .first();
    await expect(note).toBeVisible();
    await expectNoSeriousA11yIssues(adminPage);
    await note.getByRole('button', { name: /Mark as read/ }).click();
    await expect(note.getByRole('button', { name: /Mark as read/ })).toHaveCount(0);
  });
});
