import { expect, test } from '@playwright/test';
import { admin, expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

const ACME = '33333333-0000-4000-8000-000000000001';

/*
 * Phase 11: the owner creates last month's report for Acme, writes a summary, sends it, and
 * the client's portal user reads it and downloads the PDF. A member can read but not create.
 */

test.describe('client reports', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  // Each attempt starts with no reports for Acme.
  test.beforeEach(async () => {
    await admin().from('client_reports').delete().eq('client_id', ACME);
  });

  test('owner creates, edits and sends; the client reads it in the portal', async ({ browser }) => {
    test.setTimeout(150_000);
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner@northwind.test', `/app/northwind/clients/${ACME}/reports`);
    await owner.goto(`/app/northwind/clients/${ACME}/reports`);
    await expect(owner.getByRole('heading', { name: 'Reports', level: 2 })).toBeVisible();
    await owner.getByRole('button', { name: 'Create report' }).click();
    await expect(owner.getByText('Report ready to review.')).toBeVisible();
    await expect(owner.getByRole('heading', { name: /^Report for /, level: 2 })).toBeVisible();
    await expect(owner.getByTestId('report-view')).toContainText('At a glance');
    await expectNoSeriousA11yIssues(owner);

    await owner.getByLabel('Summary for the client').fill('A **strong** month for local search.');
    await owner.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(owner.getByText('Report saved.')).toBeVisible();
    await expect(owner.getByTestId('report-view')).toContainText(
      'A strong month for local search.',
    );

    const pdf = await owner.request.get(`${owner.url()}/pdf`);
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()['content-type']).toBe('application/pdf');

    await owner.getByRole('button', { name: 'Send to client' }).click();
    await owner.getByRole('button', { name: 'Send report' }).click();
    await expect(owner.getByText('Report sent.')).toBeVisible();
    await expect(owner.getByRole('button', { name: 'Send to client' })).toHaveCount(0);
    await expect(owner.getByText('Sent', { exact: true })).toBeVisible();

    // The client's portal user reads it.
    const client = await (await browser.newContext()).newPage();
    await signIn(client, 'portal@acmebakery.test', '/portal/northwind/reports');
    await client.goto('/portal/northwind/reports');
    await client.getByRole('link', { name: /^Report for / }).click();
    await expect(client.getByRole('heading', { name: /^Report for /, level: 1 })).toBeVisible();
    await expect(client.getByTestId('report-view')).toContainText(
      'A strong month for local search.',
    );
    await expectNoSeriousA11yIssues(client);
    const clientPdf = await client.request.get(`${client.url()}/pdf`);
    expect(clientPdf.status()).toBe(200);

    // A member assigned to Acme reads reports but cannot create them.
    const member = await (await browser.newContext()).newPage();
    await signIn(member, 'mia@northwind.test', `/app/northwind/clients/${ACME}/reports`);
    await member.goto(`/app/northwind/clients/${ACME}/reports`);
    await expect(member.getByRole('link', { name: /^Report for / })).toBeVisible();
    await expect(member.getByRole('button', { name: 'Create report' })).toHaveCount(0);
  });
});
