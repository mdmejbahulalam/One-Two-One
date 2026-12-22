import { expect, test } from '@playwright/test';
import {
  admin,
  capturedLink,
  expectNoSeriousA11yIssues,
  hasSupabase,
  resetRateLimits,
  signIn,
} from './helpers';

const NORTHWIND = '22222222-0000-4000-8000-000000000001';
const BLUEPEAK = '22222222-0000-4000-8000-000000000002';
// A minimal valid PDF: the upload checks magic bytes, not the file name.
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);

test.describe('Phase 3: add a client and collect intake', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  test.beforeAll(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
    // Fixture: the 500-row import would pass the Pro plan's 25-client limit.
    const { error } = await admin()
      .from('subscriptions')
      .update({ plan_id: 'agency' })
      .in('workspace_id', [NORTHWIND, BLUEPEAK]);
    if (error) throw new Error(error.message);
  });

  test('create client → contact → send intake → portal completes form and upload → 100%', async ({
    browser,
  }) => {
    test.setTimeout(180_000);
    const stamp = Date.now().toString(36);
    const clientName = `E2E Florist ${stamp}`;
    const contactEmail = `florist-${stamp}@e2e.test`;

    // Agency: create the client.
    const agency = await (await browser.newContext()).newPage();
    await signIn(agency, 'owner@northwind.test', '/app/northwind/clients');
    await agency.goto('/app/northwind/clients');
    await expectNoSeriousA11yIssues(agency);
    await agency.getByRole('link', { name: 'New client' }).first().click();
    await agency.getByLabel('Client name').fill(clientName);
    await agency.getByLabel('Website').fill(`florist-${stamp}.example`);
    await agency.getByRole('button', { name: 'Create client' }).click();
    await expect(agency.getByRole('heading', { name: clientName })).toBeVisible();
    const clientUrl = agency.url();
    await expectNoSeriousA11yIssues(agency);

    // Add the contact.
    await agency.getByRole('link', { name: 'Contacts' }).click();
    await agency.getByRole('button', { name: 'Add contact' }).click();
    const dialog = agency.getByRole('dialog');
    await dialog.getByLabel('Full name').fill('Fern Gale');
    await dialog.getByLabel('Email').fill(contactEmail);
    await dialog.getByRole('button', { name: 'Add contact' }).click();
    await expect(
      agency.getByRole('listitem').filter({ hasText: 'Fern Gale' }).getByText('Decision maker'),
    ).toBeVisible();
    await expectNoSeriousA11yIssues(agency);

    // Ask for a file, then send the intake form.
    await agency.goto(`${clientUrl}/onboarding`);
    await agency.getByLabel('What do you need?').fill('Logo');
    await agency.getByRole('button', { name: 'Request file' }).click();
    await expect(agency.getByText('Waiting', { exact: true })).toBeVisible();
    await expectNoSeriousA11yIssues(agency);
    await agency.goto(`${clientUrl}/contacts`);
    await agency.getByRole('button', { name: 'Send intake to Fern Gale' }).click();
    await agency.getByRole('dialog').getByRole('button', { name: 'Send intake' }).click();
    await expect(agency.getByText('Intake sent to Fern Gale.')).toBeVisible();

    // Client: open the portal from the emailed one-time link.
    const link = await capturedLink(contactEmail, /https?:\/\/\S+\/auth\/confirm\?\S+/);
    const portal = await (await browser.newContext()).newPage();
    await portal.goto(link);
    await portal.getByRole('button', { name: 'Continue' }).click();
    await expect(portal).toHaveURL(/\/portal\/northwind$/);
    await expect(portal.getByTestId('portal-progress')).toContainText('0% done');
    await expectNoSeriousA11yIssues(portal);

    // Fill the form: autosave, then submit.
    await portal.getByRole('link', { name: 'Fill in SEO onboarding intake' }).click();
    await portal.getByLabel('Main services').fill('Wedding bouquets');
    await expect(portal.getByTestId('autosave-status')).toHaveText('All changes saved');
    await portal.getByLabel('More bookings').check();
    await portal.getByLabel('I have added you as a user in Google Search Console').check();
    await expectNoSeriousA11yIssues(portal);
    await portal.getByRole('button', { name: 'Submit answers' }).click();
    await expect(portal).toHaveURL(/\/portal\/northwind$/);
    await expect(portal.getByText('Submitted', { exact: true })).toBeVisible();

    // Upload the requested file.
    await portal.getByLabel('File for Logo').setInputFiles({
      name: 'logo.pdf',
      mimeType: 'application/pdf',
      buffer: PDF,
    });
    await portal.getByRole('button', { name: 'Upload Logo' }).click();
    await expect(portal.getByText('Received', { exact: true })).toBeVisible();
    await expect(portal.getByTestId('portal-progress')).toHaveText('All done. Thank you!');

    // Agency sees 100% and the answers.
    await agency.goto(`${clientUrl}/onboarding`);
    await expect(agency.getByTestId('onboarding-progress')).toContainText('100% complete');
    await agency.getByText('SEO onboarding intake').click();
    await expect(agency.getByText('Wedding bouquets')).toBeVisible();
    await expect(agency.getByRole('link', { name: 'Download' })).toBeVisible();
  });

  test('imports a 500-row CSV with mixed errors', async ({ page }) => {
    test.setTimeout(120_000);
    // Bluepeak, not Northwind: the import is one transaction that holds the workspace's
    // plan-limit lock, so it would stall client and file inserts of the tests running in parallel.
    await signIn(page, 'owner@bluepeak.test', '/app/bluepeak/clients/import');
    await page.goto('/app/bluepeak/clients/import');
    await page.getByLabel('CSV file').setInputFiles('tests/fixtures/clients-500.csv');
    await expect(page.getByTestId('import-counts')).toHaveText(
      '444 ready to import · 56 with errors (not imported)',
    );
    await expect(page.getByRole('table', { name: 'Rows with errors' })).toContainText(
      'Client name is required',
    );
    await expectNoSeriousA11yIssues(page);
    await page.getByRole('button', { name: 'Import 444 clients' }).click();
    const summary = page.getByTestId('import-summary');
    await expect(summary).toBeVisible({ timeout: 60_000 });
    // Fresh database: 8 rows are duplicates inside the file (Acme Bakery is seeded in Northwind only).
    // A retried run finds every row already imported, so check the totals instead.
    const text = (await summary.textContent()) ?? '';
    const created = Number(/Created (\d+)/.exec(text)?.[1]);
    const skipped = Number(/Skipped (\d+)/.exec(text)?.[1]);
    expect(created + skipped).toBe(500);
    expect([436, 0]).toContain(created);
    await page.getByRole('link', { name: 'View clients' }).click();
    await page.getByLabel('Search clients').fill('Fixture Client 25');
    await page.getByRole('button', { name: 'Search', exact: true }).click();
    await expect(page.getByRole('link', { name: 'Fixture Client 25', exact: true })).toBeVisible();
  });
});
