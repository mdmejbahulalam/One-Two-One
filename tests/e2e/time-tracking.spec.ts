import { expect, test } from '@playwright/test';
import { expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

/* Phase 8: timers, manual time, timesheet and CSV, project time and margins, cost rates. */

const ACME_PROJECT = '/app/northwind/projects/55555555-0000-4000-8000-000000000001';
const CRAWL_TASK = `${ACME_PROJECT}/tasks/66666666-0000-4000-8000-000000000001`;

test.describe('time tracking', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  test('a member times a task, logs and edits time, and sees it on the timesheet', async ({
    page,
  }) => {
    await signIn(page, 'mia@northwind.test', CRAWL_TASK);
    await page.goto(CRAWL_TASK);
    const time = page.getByRole('region', { name: 'Time' });
    await expect(page.getByTestId('task-time-total')).toContainText('of 2h estimated');
    await expectNoSeriousA11yIssues(page);

    // Timer: start on the task, then stop it from the top bar.
    await time.getByRole('button', { name: 'Start timer' }).click();
    const bar = page.getByTestId('running-timer');
    await expect(bar).toBeVisible();
    await expect(bar).toContainText('Fix crawl errors');
    await bar.getByRole('button', { name: 'Stop' }).click();
    await expect(page.getByText('Time logged.')).toBeVisible();
    await expect(bar).toHaveCount(0);

    // Manual entry, with a bad duration first.
    await time.getByText('Log time', { exact: true }).click();
    await time.getByLabel('Duration').fill('abc');
    await time.getByLabel('Note').fill('E2E keyword pass');
    await time.getByRole('button', { name: 'Save time' }).click();
    await expect(time.getByText(/Use a duration like/)).toBeVisible();
    await time.getByLabel('Duration').fill('1h 30m');
    await time.getByRole('button', { name: 'Save time' }).click();
    const entry = time.getByTestId('time-entry').filter({ hasText: 'E2E keyword pass' });
    await expect(entry).toContainText('1h 30m');

    // Edit it.
    await time.getByRole('button', { name: 'Edit E2E keyword pass' }).click();
    const dialog = page.getByRole('dialog', { name: 'Edit time' });
    await dialog.getByLabel('Duration').fill('45m');
    await dialog.getByRole('button', { name: 'Save' }).click();
    await expect(dialog).toHaveCount(0);
    await expect(entry).toContainText('45m');

    // Timesheet and CSV.
    await page.getByRole('link', { name: 'Timesheet' }).first().click();
    await expect(page.getByRole('heading', { name: 'Timesheet', level: 1 })).toBeVisible();
    await expect(page.getByText('E2E keyword pass')).toBeVisible();
    await expectNoSeriousA11yIssues(page);
    const csv = await page.request.get('/app/northwind/time/export');
    expect(csv.status()).toBe(200);
    expect(csv.headers()['content-type']).toContain('text/csv');
    const body = await csv.text();
    expect(body).toContain('E2E keyword pass');
    expect(body).toContain('0.75');

    // Members see project time but never cost or margin.
    await page.goto(`${ACME_PROJECT}?view=time`);
    await expect(page.getByTestId('project-logged')).toBeVisible();
    await expect(page.getByTestId('project-margin')).toHaveCount(0);
    await expect(page.getByRole('columnheader', { name: 'Cost' })).toHaveCount(0);
    expect((await page.goto('/app/northwind/settings/rates'))?.status()).toBe(404);

    // Clean up the manual entry.
    await page.goto(CRAWL_TASK);
    await time.getByRole('button', { name: 'Delete E2E keyword pass' }).click();
    await page.getByRole('button', { name: 'Delete entry' }).click();
    await expect(time.getByText('E2E keyword pass')).toHaveCount(0);
  });

  test('owners see margins and set cost and billable rates', async ({ page }) => {
    await signIn(page, 'owner@northwind.test', '/app/northwind/settings/rates');
    await page.goto('/app/northwind/settings/rates');
    await expect(page.getByLabel(/Mia .* per hour/)).toHaveValue('40.00');
    await expectNoSeriousA11yIssues(page);

    await page.goto(`${ACME_PROJECT}?view=time`);
    await expect(page.getByTestId('project-margin')).toBeVisible();
    await expect(page.getByRole('columnheader', { name: 'Cost' })).toBeVisible();
    await expectNoSeriousA11yIssues(page);
    const rate = page.getByLabel('Hourly rate (USD)');
    await expect(rate).toHaveValue('120.00');
    await rate.fill('-5');
    await page.getByRole('button', { name: 'Save rate' }).click();
    await expect(page.getByText('Enter an amount like 120 or 95.50.')).toBeVisible();
    await rate.fill('120');
    await page.getByRole('button', { name: 'Save rate' }).click();
    await expect(page.getByText('Rate saved.')).toBeVisible();
  });

  test('time stays inside the client assignment and the workspace', async ({ page, browser }) => {
    await signIn(page, 'leo@northwind.test', '/app/northwind/time');
    expect((await page.goto(`${ACME_PROJECT}?view=time`))?.status()).toBe(404);
    expect((await page.goto(CRAWL_TASK))?.status()).toBe(404);
    await page.goto('/app/northwind/time');
    await expect(page.getByText('Keyword clustering')).toHaveCount(0);

    // Another workspace's owner, in a fresh session.
    const other = await (await browser.newContext()).newPage();
    await signIn(other, 'owner@bluepeak.test', '/app/bluepeak/time');
    const csv = await other.request.get('/app/northwind/time/export');
    expect(csv.status()).toBe(404);
    await other.context().close();
  });
});
