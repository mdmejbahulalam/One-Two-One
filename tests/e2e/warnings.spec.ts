import { expect, test } from '@playwright/test';
import { admin, expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

const NORTHWIND = '22222222-0000-4000-8000-000000000001';
const OVERDUE_INVOICE = 'aaaaaaaa-0000-4000-8000-000000000005';

/*
 * Phase 10: the owner sees a late-payment warning (seed invoice 31 days overdue), snoozes it
 * and tunes a threshold; a member never sees invoice warnings.
 */

test.describe('warnings', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  // Each attempt starts from the seed: no snooze on the overdue invoice, default thresholds.
  test.beforeEach(async () => {
    const db = admin();
    await db.from('warning_dismissals').delete().eq('subject_id', OVERDUE_INVOICE);
    await db.from('warning_settings').delete().eq('workspace_id', NORTHWIND);
  });

  test('owner sees, snoozes and tunes; member sees no money warnings', async ({ browser }) => {
    test.setTimeout(150_000);
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner@northwind.test', '/app/northwind/warnings');
    await owner.goto('/app/northwind/warnings');
    await expect(owner.getByRole('heading', { name: 'Warnings', level: 1 })).toBeVisible();
    const late = owner.getByTestId('warning').filter({ hasText: /is 31 days overdue/ });
    await expect(late).toBeVisible();
    await expect(late).toContainText('Late payment');
    await expectNoSeriousA11yIssues(owner);

    // The dashboard carries the same warnings.
    await owner.goto('/app/northwind/dashboard');
    await expect(owner.getByRole('heading', { name: /^Warnings \(\d+\)$/ })).toBeVisible();

    // Snooze hides it for the team.
    await owner.goto('/app/northwind/warnings');
    await late.getByRole('button', { name: /^Snooze for a week/ }).click();
    await expect(owner.getByText('Snoozed for a week.')).toBeVisible();
    await expect(late).toHaveCount(0);

    // Thresholds: a bad value is refused, a good one saved.
    await owner.goto('/app/northwind/settings/warnings');
    await expectNoSeriousA11yIssues(owner);
    const reply = owner.getByLabel('Reply owed (days)');
    await reply.fill('0');
    await owner.getByRole('button', { name: 'Save thresholds' }).click();
    await expect(owner.getByText(/Enter a whole number from 1 to 365/)).toBeVisible();
    await reply.fill('3');
    await owner.getByRole('button', { name: 'Save thresholds' }).click();
    await expect(owner.getByText('Thresholds saved.')).toBeVisible();
    await owner.reload();
    await expect(owner.getByLabel('Reply owed (days)')).toHaveValue('3');

    // A member sees no money warnings.
    const member = await (await browser.newContext()).newPage();
    await signIn(member, 'mia@northwind.test', '/app/northwind/warnings');
    await member.goto('/app/northwind/warnings');
    await expect(member.getByRole('heading', { name: 'Warnings', level: 1 })).toBeVisible();
    await expect(member.getByTestId('warning').filter({ hasText: 'Late payment' })).toHaveCount(0);
    await expect(member.getByRole('link', { name: 'Change thresholds' })).toHaveCount(0);
  });
});
