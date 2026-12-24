import { createHmac } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';
import { admin, expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

const STAFF = '11111111-0000-4000-8000-000000000091';
const BLUEPEAK = '22222222-0000-4000-8000-000000000002';

/** RFC 6238 code (SHA-1, 30 s, 6 digits) for a base32 secret, as an authenticator app shows. */
function totp(secret: string): string {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  let bits = '';
  for (const c of secret.replace(/=+$/, '').toUpperCase()) {
    bits += alphabet.indexOf(c).toString(2).padStart(5, '0');
  }
  const key = Buffer.from((bits.match(/.{8}/g) ?? []).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(Date.now() / 30_000)));
  const h = createHmac('sha1', key).update(counter).digest();
  const offset = (h[h.length - 1] ?? 0) & 0xf;
  return String((h.readUInt32BE(offset) & 0x7fffffff) % 1_000_000).padStart(6, '0');
}

async function enrollTwoFactor(page: Page) {
  await expect(page).toHaveURL(/\/mfa/);
  await page.getByRole('button', { name: 'Set up authenticator app' }).click();
  await page.getByText('Can’t scan? Enter this key instead').click();
  const secret = (await page.locator('details code').textContent()) ?? '';
  await page.getByLabel('6-digit code').fill(totp(secret.trim()));
  await page.getByRole('button', { name: 'Turn on two-factor' }).click();
}

/*
 * Phase 13: a platform admin sets up two-factor, suspends Bluepeak (whose owner then sees
 * the notice instead of the app), lifts it, and finds both actions in the log.
 */
test.describe('platform admin console', () => {
  test.skip(!hasSupabase, 'needs the local Supabase stack');

  test.beforeEach(async () => {
    const db = admin();
    const { data } = await db.auth.admin.mfa.listFactors({ userId: STAFF });
    for (const f of data?.factors ?? []) {
      await db.auth.admin.mfa.deleteFactor({ id: f.id, userId: STAFF });
    }
    await db
      .from('workspaces')
      .update({ suspended_at: null, suspended_reason: null })
      .eq('id', BLUEPEAK);
  });

  test('workspace members cannot open the console', async ({ page }) => {
    await signIn(page, 'owner@northwind.test');
    const res = await page.goto('/admin');
    expect(res?.status()).toBe(404);
  });

  test('two-factor, suspend, notice, lift and log', async ({ browser }) => {
    test.setTimeout(180_000);
    const staff = await (await browser.newContext()).newPage();
    await signIn(staff, 'staff@onetwoone.test', '/admin');
    await staff.goto('/admin');
    await enrollTwoFactor(staff);
    await expect(staff).toHaveURL(/\/admin$/);
    await expect(staff.getByRole('heading', { name: 'Overview' })).toBeVisible();
    await expectNoSeriousA11yIssues(staff);

    await staff.getByRole('link', { name: 'Workspaces' }).click();
    await staff.getByLabel('Search workspaces').fill('bluepeak');
    await staff.getByRole('button', { name: 'Search' }).click();
    await expect(staff.getByTestId('admin-workspace')).toHaveCount(1);
    await expectNoSeriousA11yIssues(staff);
    await staff.getByRole('link', { name: 'Bluepeak Digital' }).click();
    await expect(staff.getByRole('heading', { name: 'Team' })).toBeVisible();
    await expectNoSeriousA11yIssues(staff);

    await staff.getByLabel('Reason').fill('Unpaid invoices since October.');
    await staff.getByRole('button', { name: 'Suspend workspace' }).click();
    await staff.getByRole('alertdialog').getByRole('button', { name: 'Suspend' }).click();
    await expect(staff.getByRole('button', { name: 'Lift suspension' })).toBeVisible();

    const owner = await (await browser.newContext()).newPage();
    await signIn(owner, 'owner@bluepeak.test');
    await expect(owner).toHaveURL(/\/suspended\/bluepeak/);
    await expect(owner.getByText('Unpaid invoices since October.')).toBeVisible();
    await expectNoSeriousA11yIssues(owner);
    const direct = await owner.goto('/app/bluepeak/clients');
    expect(direct?.url()).toMatch(/\/suspended\/bluepeak/);

    await staff.getByRole('button', { name: 'Lift suspension' }).click();
    await expect(staff.getByRole('button', { name: 'Suspend workspace' })).toBeVisible();
    await owner.goto('/app/bluepeak/dashboard');
    await expect(owner).toHaveURL(/\/app\/bluepeak\/dashboard/);

    await staff.getByRole('link', { name: 'Log' }).click();
    await expect(
      staff.getByTestId('admin-log').filter({ hasText: 'suspended' }).first(),
    ).toBeVisible();
    await expect(
      staff.getByTestId('admin-log').filter({ hasText: 'lifted the suspension of' }).first(),
    ).toBeVisible();
    await expectNoSeriousA11yIssues(staff);
    await staff.getByRole('link', { name: 'Users' }).click();
    await expect(
      staff.getByTestId('admin-user').filter({ hasText: 'staff@onetwoone.test' }),
    ).toContainText('Platform admin');
    await expectNoSeriousA11yIssues(staff);
  });
});
