import { expect, test } from '@playwright/test';
import { admin, expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

const ACME = '33333333-0000-4000-8000-000000000001';

/*
 * Phase 12: the owner records Acme's renewal and asks for feedback; Acme's portal user
 * answers and refers a business; the owner sees the score and turns the referral into a lead.
 */

test.describe('renewals, feedback and referrals', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  // Each attempt starts from the seed for Acme.
  test.beforeEach(async () => {
    const db = admin();
    await db.from('referrals').delete().eq('client_id', ACME);
    await db.from('feedback_requests').delete().eq('client_id', ACME);
    await db.from('client_renewals').delete().eq('client_id', ACME);
    await db.from('clients').delete().eq('name', 'Fox Flowers');
    const due = new Date(Date.now() + 21 * 86_400_000).toISOString().slice(0, 10);
    await db
      .from('clients')
      .update({ status: 'active', renewal_date: due, monthly_value_minor: 250000 })
      .eq('id', ACME);
  });

  test('renew, ask, answer, refer and convert', async ({ browser }) => {
    test.setTimeout(180_000);
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner@northwind.test', '/app/northwind/renewals');

    // Renewal
    await owner.goto('/app/northwind/renewals');
    await expect(owner.getByRole('heading', { name: 'Renewals', level: 1 })).toBeVisible();
    await expectNoSeriousA11yIssues(owner);
    await owner.getByRole('button', { name: 'Record renewal: Acme Bakery' }).click();
    await owner.getByLabel('New monthly value (USD)').fill('3000');
    await owner.getByRole('button', { name: 'Save outcome' }).click();
    await expect(owner.getByText('Renewal recorded.')).toBeVisible();
    await expect(owner.getByText(/Acme Bakery\s+renewed until/)).toBeVisible();

    // Ask for feedback
    await owner.goto('/app/northwind/feedback');
    await expect(owner.getByRole('heading', { name: 'Feedback', level: 1 })).toBeVisible();
    await owner.getByRole('combobox', { name: 'Client' }).click();
    await owner.getByRole('option', { name: 'Acme Bakery' }).click();
    await owner.getByRole('button', { name: 'Ask for feedback' }).click();
    await expect(owner.getByText('Feedback requested.')).toBeVisible();
    await expect(owner.getByRole('heading', { name: 'Waiting for an answer' })).toBeVisible();

    // The client answers and refers a business
    const client = await (await browser.newContext()).newPage();
    await signIn(client, 'portal@acmebakery.test', '/portal/northwind/feedback');
    await client.goto('/portal/northwind/feedback');
    await expectNoSeriousA11yIssues(client);
    await client.getByText('9', { exact: true }).click();
    await client.getByLabel('Anything you would like to add? (optional)').fill('Great results');
    await client.getByRole('button', { name: 'Send feedback' }).click();
    await expect(client.getByText('Thank you for your feedback.')).toBeVisible();
    await expect(client.getByRole('heading', { name: 'Your answers' })).toBeVisible();

    await client.goto('/portal/northwind/refer');
    await client.getByLabel('Their name').fill('Dana Fox');
    await client.getByLabel('Company (optional)').fill('Fox Flowers');
    await client.getByLabel('How could we help them? (optional)').fill('Needs local SEO');
    await client.getByRole('button', { name: 'Send referral' }).click();
    await expect(client.getByText('Thank you for the referral.')).toBeVisible();
    await expect(client.getByText('Dana Fox, Fox Flowers')).toBeVisible();
    await expectNoSeriousA11yIssues(client);

    // The owner sees the score and converts the referral
    await owner.goto('/app/northwind/feedback');
    await expect(
      owner.getByTestId('feedback-answer').filter({ hasText: 'Acme Bakery' }),
    ).toContainText('9/10');
    await owner.goto('/app/northwind/referrals');
    await expect(owner.getByTestId('referral')).toContainText('Dana Fox, Fox Flowers');
    await expectNoSeriousA11yIssues(owner);
    await owner.getByRole('button', { name: 'Convert to lead: Dana Fox, Fox Flowers' }).click();
    await expect(owner.getByText('Lead created.')).toBeVisible();
    await expect(owner.getByRole('heading', { name: 'Fox Flowers', level: 1 })).toBeVisible();
  });
});
