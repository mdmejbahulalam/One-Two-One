import { expect, test } from '@playwright/test';
import {
  admin,
  authEmailLink,
  capturedInviteLink,
  expectNoSeriousA11yIssues,
  hasSupabase,
  resetRateLimits,
  signUp,
} from './helpers';

test.describe('sign-up, workspace and team', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  test.beforeEach(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
  });

  test('owner signs up, creates a workspace and invites a member who cannot open Team settings', async ({
    browser,
  }) => {
    test.setTimeout(120_000);
    const stamp = Date.now().toString(36);
    const ownerEmail = `owner-${stamp}@e2e.test`;
    const memberEmail = `member-${stamp}@e2e.test`;
    const password = 'correct-horse-battery-1';

    // 1. Sign up and verify through the email link (Mailpit).
    const owner = await (await browser.newContext()).newPage();
    await owner.goto('/signup');
    await signUp(owner, { name: 'Olive Owner', email: ownerEmail, password });
    await owner.goto(await authEmailLink(ownerEmail));
    await expect(owner).toHaveURL(/\/onboarding\/workspace$/);

    // 2. Create the workspace.
    await owner.getByLabel('Agency name').fill(`E2E Agency ${stamp}`);
    await expect(owner.getByLabel('Workspace address')).toHaveValue(`e2e-agency-${stamp}`);
    await owner.getByRole('button', { name: 'Create workspace' }).click();
    const slug = `e2e-agency-${stamp}`;
    await expect(owner).toHaveURL(new RegExp(`/app/${slug}/dashboard$`));
    await expect(
      owner.getByRole('heading', { name: `Welcome to E2E Agency ${stamp}` }),
    ).toBeVisible();
    await expectNoSeriousA11yIssues(owner);

    // No dead links: every sidebar entry opens a real page.
    const hrefs = await owner
      .getByRole('navigation', { name: 'Main' })
      .getByRole('link')
      .evaluateAll((links) => links.map((l) => l.getAttribute('href')));
    expect(hrefs.length).toBeGreaterThan(0);
    for (const href of hrefs) {
      const res = await owner.request.get(href ?? '');
      expect(res.status(), href ?? '').toBe(200);
    }

    // The Free plan has one seat; billing arrives later, so the fixture moves this workspace to Pro.
    const db = admin();
    const { data: ws } = await db.from('workspaces').select('id').eq('slug', slug).single();
    expect(ws).not.toBeNull();
    await db
      .from('subscriptions')
      .update({ plan_id: 'pro' })
      .eq('workspace_id', ws?.id ?? '');

    // 3. Invite a member.
    await owner.goto(`/app/${slug}/settings/team`);
    await expectNoSeriousA11yIssues(owner);
    await owner.getByLabel('Email').fill(memberEmail);
    await owner.getByRole('button', { name: 'Send invitation' }).click();
    await expect(owner.getByText('Invitation sent.')).toBeVisible();
    await expect(owner.getByRole('listitem').filter({ hasText: memberEmail })).toBeVisible();
    const inviteUrl = await capturedInviteLink(memberEmail);

    // 4. The invitee creates an account from the invitation and accepts it.
    const member = await (await browser.newContext()).newPage();
    await member.goto(inviteUrl);
    await expect(member.getByRole('heading', { name: `Join E2E Agency ${stamp}` })).toBeVisible();
    await expectNoSeriousA11yIssues(member);
    await member.getByRole('link', { name: 'Create an account' }).click();
    await signUp(member, { name: 'Max Member', email: memberEmail, password });
    await member.goto(await authEmailLink(memberEmail));
    await expect(member).toHaveURL(/\/invite\//);
    await member.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(member).toHaveURL(new RegExp(`/app/${slug}/dashboard$`));

    // 5. Members see no Settings entry and cannot open Team settings.
    await expect(
      member.getByRole('navigation', { name: 'Main' }).getByRole('link', { name: 'Settings' }),
    ).toHaveCount(0);
    const res = await member.goto(`/app/${slug}/settings/team`);
    expect(res?.status()).toBe(404);
    await expect(member.getByRole('heading', { name: 'Page not found' })).toBeVisible();

    // The owner now sees two members.
    await owner.goto(`/app/${slug}/settings/team`);
    await expect(
      owner.getByRole('table', { name: 'Members' }).getByText(memberEmail),
    ).toBeVisible();
  });

  test('wrong password is rejected without saying which part was wrong', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email').fill('owner@northwind.test');
    await page.getByLabel('Password').fill('not-the-password');
    await page.getByRole('button', { name: 'Sign in' }).click();
    // Next's route announcer is also role=alert, so match the form message by its text.
    await expect(
      page.getByRole('alert').filter({ hasText: 'Email or password is incorrect.' }),
    ).toBeVisible();
  });
});
