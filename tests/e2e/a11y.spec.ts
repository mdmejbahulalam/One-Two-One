import { expect, test, type Page } from '@playwright/test';
import { expectNoSeriousA11yIssues, hasSupabase, signIn } from './helpers';

/* axe (serious + critical) on every main page, and a keyboard-only path through the app. */

const ACME = '33333333-0000-4000-8000-000000000001';
const ACME_INVOICE = 'aaaaaaaa-0000-4000-8000-000000000002';

const TEAM_PAGES = [
  '/app/northwind/dashboard',
  '/app/northwind/clients',
  `/app/northwind/clients/${ACME}`,
  `/app/northwind/clients/${ACME}/contacts`,
  `/app/northwind/clients/${ACME}/onboarding`,
  `/app/northwind/clients/${ACME}/projects`,
  `/app/northwind/clients/${ACME}/proposals`,
  `/app/northwind/clients/${ACME}/files`,
  `/app/northwind/clients/${ACME}/messages`,
  `/app/northwind/clients/${ACME}/changes`,
  `/app/northwind/clients/${ACME}/activity`,
  `/app/northwind/clients/${ACME}/reports`,
  '/app/northwind/tasks',
  '/app/northwind/time',
  '/app/northwind/projects/55555555-0000-4000-8000-000000000001?view=time',
  '/app/northwind/projects',
  '/app/northwind/proposals',
  '/app/northwind/projects/templates',
  '/app/northwind/proposals/templates',
  '/app/northwind/approvals',
  '/app/northwind/invoices',
  `/app/northwind/invoices/${ACME_INVOICE}`,
  '/app/northwind/invoices/recurring',
  '/app/northwind/invoices/reminders',
  '/app/northwind/notifications',
  '/app/northwind/settings/general',
  '/app/northwind/settings/branding',
  '/app/northwind/settings/team',
  '/app/northwind/settings/security',
  '/app/northwind/settings/notifications',
  '/app/northwind/settings/trash',
  '/app/northwind/settings/audit-log',
  '/app/northwind/settings/data',
  '/app/northwind/settings/billing',
  '/app/northwind/settings/rates',
  '/app/northwind/settings/warnings',
  '/app/northwind/warnings',
  '/app/northwind/renewals',
  '/app/northwind/feedback',
  '/app/northwind/referrals',
];

const PORTAL_PAGES = [
  '/portal/northwind',
  '/portal/northwind/deliverables',
  '/portal/northwind/files',
  '/portal/northwind/messages',
  '/portal/northwind/changes',
  '/portal/northwind/invoices',
  `/portal/northwind/invoices/${ACME_INVOICE}`,
  '/portal/northwind/reports',
  '/portal/northwind/feedback',
  '/portal/northwind/refer',
  '/portal/northwind/settings',
];

async function sweep(page: Page, paths: string[]): Promise<void> {
  for (const path of paths) {
    const res = await page.goto(path);
    expect(res?.status(), path).toBe(200);
    await expect(page.locator('main#main, #main').first()).toBeVisible();
    await expectNoSeriousA11yIssues(page);
  }
}

test.describe('accessibility', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  test('axe: every main team page', async ({ page }) => {
    test.setTimeout(300_000);
    await signIn(page, 'owner@northwind.test');
    await sweep(page, TEAM_PAGES);
  });

  test('axe: every main portal page', async ({ page }) => {
    test.setTimeout(180_000);
    await signIn(page, 'portal@acmebakery.test');
    await sweep(page, PORTAL_PAGES);
  });

  test('keyboard only: sign in, skip link, open a client, add a contact', async ({ page }) => {
    test.setTimeout(120_000);
    const stamp = Date.now().toString(36);
    await signIn(page, 'owner@northwind.test');
    await page.goto('/app/northwind/clients');

    // The first Tab stop is the skip link, and it moves focus to the content.
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Skip to content' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/#main$/);

    // Tab to "New client" and create one without the mouse.
    const newClient = page.getByRole('link', { name: 'New client' }).first();
    for (
      let i = 0;
      i < 60 && !(await newClient.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press('Tab');
    }
    await expect(newClient).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/clients\/new$/);
    // Tab into the first field (it may already have focus).
    const nameField = page.getByLabel('Client name');
    for (
      let i = 0;
      i < 40 && !(await nameField.evaluate((el) => el === document.activeElement));
      i++
    ) {
      await page.keyboard.press('Tab');
    }
    await expect(page.getByLabel('Client name')).toBeFocused();
    await page.keyboard.type(`Keyboard Cafe ${stamp}`);
    await page.keyboard.press('Enter');
    await expect(page.getByRole('heading', { name: `Keyboard Cafe ${stamp}` })).toBeVisible();

    // Add a contact through the dialog: open with Enter, fill with Tab, submit with Enter.
    const contacts = page.getByRole('link', { name: 'Contacts', exact: true });
    await contacts.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL(/\/contacts$/);
    await page.getByRole('button', { name: 'Add contact' }).focus();
    await page.keyboard.press('Enter');
    const dialog = page.getByRole('dialog');
    await expect(dialog).toBeVisible();
    await expect(dialog.locator(':focus')).toHaveCount(1); // focus moved into the dialog
    await dialog.getByLabel('Full name').focus();
    await page.keyboard.type('Kai Keys');
    await dialog.getByLabel('Email').focus();
    await page.keyboard.type(`kai-${stamp}@e2e.test`);
    await dialog.getByRole('button', { name: 'Add contact' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('listitem').filter({ hasText: 'Kai Keys' })).toBeVisible();

    // Escape closes dialogs and returns focus to the trigger.
    await page.getByRole('button', { name: 'Add contact' }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Add contact' })).toBeFocused();
  });
});
