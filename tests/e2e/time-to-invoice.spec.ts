import { expect, test } from '@playwright/test';
import { addDays } from '../../src/lib/time/duration';
import { expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

/*
 * Phase 9: a member logs time, the owner bills it on a draft invoice (lines at the project
 * rate), the time locks, sending keeps it locked and voiding releases it. Uses the Lumen
 * project so it never touches the Acme time the time-tracking spec edits in parallel.
 */

const LUMEN = '33333333-0000-4000-8000-000000000002';
const LUMEN_TASK =
  '/app/northwind/projects/55555555-0000-4000-8000-000000000002/tasks/66666666-0000-4000-8000-000000000005';

test.describe('time to invoice', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  test('log → bill → locked → send → void releases', async ({ browser }) => {
    test.setTimeout(180_000);
    const stamp = Date.now().toString(36);
    const note = `E2E billable ${stamp}`;
    const today = new Date().toISOString().slice(0, 10);

    // A member logs 2 hours on a Lumen task, dated yesterday.
    const member = await (await browser.newContext()).newPage();
    await signIn(member, 'mia@northwind.test', LUMEN_TASK);
    await member.goto(LUMEN_TASK);
    const time = member.getByRole('region', { name: 'Time' });
    await time.getByText('Log time', { exact: true }).click();
    await time.getByLabel('Date').fill(addDays(today, -1));
    await time.getByLabel('Duration').fill('2h');
    await time.getByLabel('Note').fill(note);
    await time.getByRole('button', { name: 'Save time' }).click();
    const entry = time.getByTestId('time-entry').filter({ hasText: note });
    await expect(entry).toBeVisible();

    // The owner drafts an invoice for Lumen and adds the time.
    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner@northwind.test', `/app/northwind/clients/${LUMEN}/invoices`);
    await owner.getByRole('button', { name: 'New invoice' }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Create draft' }).click();
    await expect(owner).toHaveURL(/\/app\/northwind\/invoices\/[0-9a-f-]{36}$/);
    await owner.getByRole('button', { name: 'Add time' }).click();
    const dialog = owner.getByRole('dialog', { name: 'Add tracked time' });
    await expect(dialog.getByTestId('bill-time-preview')).toContainText('$120.00/h');
    await expectNoSeriousA11yIssues(owner);
    await dialog.getByRole('button', { name: 'Add to invoice' }).click();
    await expect(owner.getByText(/Added \d+ lines?\./)).toBeVisible();
    await expect(owner.getByTestId('invoice-time')).toContainText('of tracked time is billed');
    await expect(owner.getByLabel('Line 1 description')).toHaveValue(
      /Claim duplicate listings — \d+\.\d\d h/,
    );

    // The member's entry is now locked.
    await member.reload();
    await expect(entry).toContainText('Invoiced');
    await expect(time.getByRole('button', { name: `Edit ${note}` })).toHaveCount(0);

    // Send keeps it locked (no release on a sent invoice); void releases it.
    await owner.getByRole('button', { name: 'Send invoice' }).click();
    await owner.getByRole('alertdialog').getByRole('button', { name: 'Send invoice' }).click();
    await expect(owner.getByRole('button', { name: 'Void invoice' })).toBeVisible();
    await expect(owner.getByRole('button', { name: 'Release time' })).toHaveCount(0);
    await owner.getByRole('button', { name: 'Void invoice' }).click();
    await owner.getByRole('alertdialog').getByRole('button', { name: 'Void invoice' }).click();
    await expect(owner.getByTestId('invoice-time')).toHaveCount(0);

    await member.reload();
    await expect(entry).not.toContainText('Invoiced');
    await time.getByRole('button', { name: `Delete ${note}` }).click();
    await member.getByRole('button', { name: 'Delete entry' }).click();
    await expect(time.getByText(note)).toHaveCount(0);
  });
});
