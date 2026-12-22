import { expect, test } from '@playwright/test';
import {
  capturedLink,
  expectNoSeriousA11yIssues,
  hasSupabase,
  resetRateLimits,
  signIn,
} from './helpers';

test.describe('Phase 4: get a contract signed, run a project', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');

  test.beforeAll(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
  });

  test('proposal from template → send → client accepts and signs → PDF → project → Kanban by keyboard', async ({
    browser,
  }) => {
    test.setTimeout(240_000);
    const stamp = Date.now().toString(36);
    const clientName = `E2E Bistro ${stamp}`;
    const contactEmail = `bistro-${stamp}@e2e.test`;

    // Agency: a fresh client with a contact.
    const agency = await (await browser.newContext()).newPage();
    await signIn(agency, 'owner@northwind.test', '/app/northwind/clients');
    await agency.goto('/app/northwind/clients/new');
    await agency.getByLabel('Client name').fill(clientName);
    await agency.getByRole('button', { name: 'Create client' }).click();
    await expect(agency.getByRole('heading', { name: clientName })).toBeVisible();
    const clientUrl = agency.url();
    await agency.goto(`${clientUrl}/contacts`);
    await agency.getByRole('button', { name: 'Add contact' }).click();
    const contactDialog = agency.getByRole('dialog');
    await contactDialog.getByLabel('Full name').fill('Basil Moss');
    await contactDialog.getByLabel('Email').fill(contactEmail);
    await contactDialog.getByRole('button', { name: 'Add contact' }).click();
    await expect(agency.getByRole('listitem').filter({ hasText: 'Basil Moss' })).toBeVisible();

    // Proposal from the seeded template; variables are filled in and escaped.
    await agency.goto(`${clientUrl}/proposals`);
    await expectNoSeriousA11yIssues(agency);
    await agency.getByRole('button', { name: 'New proposal' }).click();
    const newDialog = agency.getByRole('dialog');
    await newDialog.getByRole('combobox', { name: 'Template' }).click();
    await agency.getByRole('option', { name: 'Local SEO retainer' }).click();
    await newDialog.getByLabel('Title').fill('Local SEO for {{client.name}}');
    await newDialog.getByRole('button', { name: 'Create draft' }).click();
    await expect(agency).toHaveURL(/\/app\/northwind\/proposals\/[0-9a-f-]{36}$/);
    await expect(
      agency.getByRole('heading', { name: `Local SEO for ${clientName}` }),
    ).toBeVisible();
    await expect(agency.getByLabel('Summary')).toHaveValue(
      // The seeded template ends with "{{workspace.name}}."; the name itself ends with a period.
      `SEO retainer for ${clientName} by Northwind Search Co..`,
    );

    // One fee line, on-accept project template and client status.
    await agency.getByLabel('Line 1 description').fill('Monthly SEO retainer');
    await agency.getByLabel('Qty').fill('2');
    await agency.getByLabel('Unit price (USD)').fill('1250.50');
    await expect(agency.getByLabel('Line 1 amount')).toHaveText('$2,501.00');
    await agency.getByRole('combobox', { name: 'Create a project from' }).click();
    await agency.getByRole('option', { name: 'Local SEO launch' }).click();
    await agency.getByRole('combobox', { name: 'Move the client to' }).click();
    await agency.getByRole('option', { name: 'Active' }).click();
    await agency.getByRole('button', { name: 'Save draft' }).click();
    await expect(agency.getByText('Draft saved.')).toBeVisible();
    await expectNoSeriousA11yIssues(agency);

    // Send to the contact's portal.
    await agency.getByRole('button', { name: 'Send to client' }).click();
    await agency.getByRole('dialog').getByRole('button', { name: 'Send proposal' }).click();
    await expect(agency.getByText('Proposal sent.')).toBeVisible();
    await expect(agency.getByText('Sent', { exact: true })).toBeVisible();

    // Client: one-time link → proposal → accept → sign.
    const link = await capturedLink(contactEmail, /https?:\/\/\S+\/auth\/confirm\?\S+/);
    const portal = await (await browser.newContext()).newPage();
    await portal.goto(link);
    await portal.getByRole('button', { name: 'Continue' }).click();
    await expect(portal).toHaveURL(/\/portal\/northwind\/proposals\/[0-9a-f-]{36}$/);
    await expect(portal.getByTestId('proposal-total')).toHaveText('$2,501.00');
    // Opening the proposal records "viewed" (POST from the page), which the agency sees.
    await expect(async () => {
      await agency.reload();
      await expect(agency.getByText('Viewed', { exact: true })).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await expectNoSeriousA11yIssues(portal);
    await portal.getByRole('button', { name: 'Accept proposal' }).click();
    await expect(portal).toHaveURL(/\/portal\/northwind\/contracts\/[0-9a-f-]{36}$/);
    await portal.getByLabel('Type your full name').fill('Basil Moss');
    await portal
      .getByRole('checkbox', {
        name: /I agree that typing my name below is my electronic signature/,
      })
      .check();
    await expectNoSeriousA11yIssues(portal);
    await portal.getByRole('button', { name: 'Sign contract' }).click();

    // The signed PDF exists and downloads for the client.
    const pdfLink = portal.getByTestId('signed-pdf-link');
    await expect(pdfLink).toBeVisible();
    await expect(portal.getByText('Basil Moss (client)', { exact: true })).toBeVisible();
    const href = await pdfLink.getAttribute('href');
    const pdf = await portal.request.get(href ?? '');
    expect(pdf.ok()).toBe(true);
    expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

    // Agency: client is Active and the project was created from the template.
    await agency.goto(`${clientUrl}/projects`);
    await expect(agency.getByText('Active', { exact: true }).first()).toBeVisible();
    await agency.getByRole('link', { name: `Local SEO for ${clientName}` }).click();
    await expect(
      agency.getByRole('region', { name: 'Audit', exact: true }).or(agency.getByLabel('Audit')),
    ).toBeVisible();
    await expectNoSeriousA11yIssues(agency);

    // Kanban: move "Crawl site" from To do to In progress with the keyboard.
    await agency.getByRole('link', { name: 'Board', exact: true }).click();
    await expectNoSeriousA11yIssues(agency);
    const card = agency.getByRole('button', { name: 'Move Crawl site, To do' });
    await card.focus();
    await agency.keyboard.press('Alt+ArrowRight');
    await expect(agency.getByTestId('board-announcement')).toHaveText(
      'Crawl site moved to In progress.',
    );
    await expect(
      agency.getByRole('button', { name: 'Move Crawl site, In progress' }),
    ).toBeVisible();
    await agency.reload();
    await expect(
      agency.getByRole('region', { name: 'In progress', exact: true }).getByText('Crawl site'),
    ).toBeVisible();
  });
});
