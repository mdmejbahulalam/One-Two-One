import { expect, type Page, test } from '@playwright/test';
import { admin, expectNoSeriousA11yIssues, hasSupabase, resetRateLimits, signIn } from './helpers';

// Seed ids (supabase/seed.sql). Users: Arjun (admin) …0002, Leo (member) …0004.
const ADMIN_ID = '11111111-0000-4000-8000-000000000002';
const LEO_ID = '11111111-0000-4000-8000-000000000004';
const ACME = '33333333-0000-4000-8000-000000000001';
const ACME_PROJECT = '55555555-0000-4000-8000-000000000001';
const HARBOR_PROJECT = '55555555-0000-4000-8000-000000000003';
const LUMEN_DELIVERABLE = 'dddddddd-0000-4000-8000-000000000005';
const LUMEN_FILE = '77777777-0000-4000-8000-000000000004';
const LUMEN_PROPOSAL = '99999999-0000-4000-8000-000000000002';
const QUARRY_DELIVERABLE = 'dddddddd-0000-4000-8000-000000000021';
const LUMEN_CHANGE = 'cccccccc-0000-4000-8000-000000000002';

/**
 * Each run creates its own deliverables (the service role may insert past QC), so a CI
 * retry never depends on what an earlier attempt changed.
 */
async function deliverable(
  projectId: string,
  title: string,
  status: 'qc_passed' | 'shared',
): Promise<string> {
  const { data, error } = await admin()
    .from('deliverables')
    .insert({
      project_id: projectId,
      title,
      url: 'https://docs.example/e2e',
      status,
      qc_by: ADMIN_ID,
      qc_at: new Date().toISOString(),
      shared_at: status === 'shared' ? new Date().toISOString() : null,
      shared_by: status === 'shared' ? ADMIN_ID : null,
      created_by: LEO_ID,
    } as never)
    .select('id')
    .single<{ id: string }>();
  if (error) throw error;
  return data.id;
}

/** Waits for the decision toast; if the form shows an error instead, fails with its text. */
async function expectDecided(page: Page): Promise<void> {
  const done = page.getByText('Decision recorded.');
  const alert = page.locator('form [role="alert"]');
  await expect(done.or(alert).first()).toBeVisible();
  const errors = await alert.allInnerTexts();
  expect(errors, 'decision form error').toEqual([]);
}

test.describe('Phase 5: client portal, change requests, approvals', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  test.beforeAll(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
  });

  test('share a QC-passed deliverable → client approves → audit entry exists', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const title = `E2E redirect report ${Date.now().toString(36)}`;
    const id = await deliverable(HARBOR_PROJECT, title, 'qc_passed');

    const agency = await (await browser.newContext()).newPage();
    await signIn(agency, 'owner@northwind.test', `/app/northwind/projects/${HARBOR_PROJECT}`);
    await agency.goto(`/app/northwind/projects/${HARBOR_PROJECT}?view=deliverables`);
    await agency.getByRole('button', { name: `Share with client ${title}`, exact: true }).click();
    await expect(agency.getByText('Shared with the client.')).toBeVisible();

    const portal = await (await browser.newContext()).newPage();
    await signIn(portal, 'portal@harborbikes.test', '/portal/northwind');
    const attention = portal.getByTestId('attention-list');
    await expect(attention).toContainText(title);
    await attention.getByRole('link', { name: `Review ${title}`, exact: true }).click();
    await expect(portal.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await expectNoSeriousA11yIssues(portal);
    await portal.getByRole('button', { name: `Approve ${title}`, exact: true }).click();
    await expectDecided(portal);
    await expect(portal.getByText('Approved', { exact: true }).first()).toBeVisible();
    await expect(portal.getByRole('button', { name: `Approve ${title}` })).toHaveCount(0);

    const { data: logs } = await admin()
      .from('audit_logs')
      .select('action, actor_kind')
      .eq('entity_id', id)
      .eq('action', 'deliverable.approved');
    expect(logs).toEqual([{ action: 'deliverable.approved', actor_kind: 'client' }]);
  });

  test('client requests changes → team raises a change request → client approves → draft invoice line', async ({
    browser,
  }) => {
    test.setTimeout(150_000);
    const stamp = Date.now().toString(36);
    const title = `E2E menu page ${stamp}`;
    const crTitle = `Printed price list ${stamp}`;
    const id = await deliverable(ACME_PROJECT, title, 'shared');

    const portal = await (await browser.newContext()).newPage();
    await signIn(portal, 'portal@acmebakery.test', `/portal/northwind/deliverables/${id}`);
    await expect(portal.getByRole('heading', { name: title, level: 1 })).toBeVisible();
    await portal.getByLabel('Comment').fill('Please add a printed price list.');
    await portal.getByRole('button', { name: `Request changes for ${title}`, exact: true }).click();
    await expectDecided(portal);
    await expect(portal.getByText('Please add a printed price list.')).toBeVisible();

    const agency = await (await browser.newContext()).newPage();
    await signIn(agency, 'owner@northwind.test', `/app/northwind/clients/${ACME}/changes`);
    await agency.goto(`/app/northwind/clients/${ACME}/changes`);
    await agency.getByRole('button', { name: 'New change request' }).click();
    const dialog = agency.getByRole('dialog');
    await dialog.getByLabel('Title').fill(crTitle);
    await dialog.getByLabel('What changes').fill('Design and print a price list.');
    await dialog.getByLabel('Fee change (USD)').fill('450');
    await dialog.getByLabel('Timeline change (days)').fill('7');
    await dialog.getByRole('button', { name: 'Create change request' }).click();
    const agencyCard = agency.getByRole('article', { name: new RegExp(crTitle) });
    await expect(agencyCard).toContainText('+$450.00');
    await expect(agencyCard).toContainText('Waiting for a decision');

    await portal.goto('/portal/northwind/changes');
    const card = portal.getByRole('article', { name: new RegExp(crTitle) });
    await expect(card.getByTestId('cr-fee')).toHaveText('+$450.00');
    await expectNoSeriousA11yIssues(portal);
    await card.getByRole('button', { name: new RegExp(`^Approve CR-\\d+ ${crTitle}$`) }).click();
    await expectDecided(portal);
    await expect(card).toContainText('Approved');

    await agency.reload();
    await expect(agencyCard.getByTestId('cr-invoice')).toHaveText(
      /Fee added to draft invoice INV-\d{4,}\./,
    );
    const { data: items } = await admin()
      .from('invoice_items')
      .select('amount_minor, change_request:change_requests!inner(title)')
      .eq('change_request.title', crTitle);
    expect((items as { amount_minor: number }[] | null)?.map((i) => i.amount_minor)).toEqual([
      45000,
    ]);
  });

  test('a portal user guessing other clients’ URLs gets 404, not 403', async ({ page }) => {
    await signIn(page, 'portal@acmebakery.test', '/portal/northwind');
    for (const path of [
      `/portal/northwind/deliverables/${LUMEN_DELIVERABLE}`,
      `/portal/northwind/deliverables/${QUARRY_DELIVERABLE}`,
      `/portal/northwind/deliverables/not-a-uuid`,
      `/portal/northwind/proposals/${LUMEN_PROPOSAL}`,
      `/portal/bluepeak/deliverables/${QUARRY_DELIVERABLE}`,
      '/portal/bluepeak',
      '/app/northwind',
    ]) {
      const res = await page.goto(path);
      expect(res?.status(), path).toBe(404);
    }
    const file = await page.request.get(`/api/files/${LUMEN_FILE}`, { maxRedirects: 0 });
    expect(file.status()).toBe(404);
    // Another client's change request never appears, even by fragment.
    await page.goto(`/portal/northwind/changes#${LUMEN_CHANGE}`);
    await expect(page.getByText('Second location listing')).toHaveCount(0);
  });
});
