import { expect, test } from '@playwright/test';
import { expectNoSeriousA11yIssues } from './helpers';

for (const path of ['/login', '/signup', '/verify', '/reset-password']) {
  test(`${path} renders with no serious accessibility issues`, async ({ page }) => {
    const cspErrors: string[] = [];
    page.on('console', (msg) => {
      if (msg.type() === 'error' && msg.text().includes('Content Security Policy'))
        cspErrors.push(msg.text());
    });
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expectNoSeriousA11yIssues(page);
    expect(cspErrors).toEqual([]);
  });
}

test('protected areas redirect to sign-in and keep the destination', async ({ page }) => {
  await page.goto('/app/northwind/settings/team');
  await expect(page).toHaveURL(/\/login\?next=%2Fapp%2Fnorthwind%2Fsettings%2Fteam$/);
});

test('pages carry a nonce-based CSP that forbids framing', async ({ request }) => {
  const res = await request.get('/login');
  const csp = res.headers()['content-security-policy'] ?? '';
  expect(csp).toMatch(/script-src 'self' 'nonce-[A-Za-z0-9+/=]+' 'strict-dynamic'/);
  expect(csp).toContain("frame-ancestors 'none'");
});

test('an invalid invitation link explains itself', async ({ page }) => {
  await page.goto('/invite/not-a-real-token');
  await expect(page.getByRole('heading', { name: 'Invitation unavailable' })).toBeVisible();
});
