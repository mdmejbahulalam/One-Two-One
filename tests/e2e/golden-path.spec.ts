import { createClient } from '@supabase/supabase-js';
import { expect, test, type Browser, type Page } from '@playwright/test';
import {
  admin,
  authEmailLink,
  capturedInviteLink,
  capturedLink,
  expectNoSeriousA11yIssues,
  hasSupabase,
  resetRateLimits,
  signIn,
  signUp,
} from './helpers';

/*
 * Section 13 golden path, end to end in a brand-new workspace, followed by billing and data
 * rights (export, deletion grace period). The only fixtures are the starter templates (copied
 * from the seeded Northwind workspace: they have their own editors, covered by earlier specs),
 * the member's client assignment target and the plan switch that billing would normally do.
 */

const SEED_WS = '22222222-0000-4000-8000-000000000001';
const PDF = Buffer.from(
  '%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Count 0/Kids[]>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n',
);
const CONFIRM_LINK = /https?:\/\/\S+\/auth\/confirm\?\S+/;

async function runCron(job: string): Promise<void> {
  const base = process.env.E2E_BASE_URL ?? `http://localhost:${process.env.PORT ?? '3000'}`;
  const res = await fetch(`${base}/api/cron/${job}`, {
    headers: { authorization: `Bearer ${process.env.CRON_SECRET ?? ''}` },
  });
  expect(res.status, `cron ${job}`).toBe(200);
}

async function newPage(browser: Browser): Promise<Page> {
  return (await browser.newContext()).newPage();
}

/** Copies the seeded starter templates (intake form, proposal and project templates). */
async function copyStarterTemplates(ws: string, ownerId: string): Promise<void> {
  const db = admin();
  const { data: form } = await db
    .from('intake_forms')
    .select('id, name, description, version, intake_form_fields(*)')
    .eq('workspace_id', SEED_WS)
    .eq('name', 'SEO onboarding intake')
    .single();
  if (!form) throw new Error('seed intake form missing');
  const { data: newForm, error } = await db
    .from('intake_forms')
    .insert({
      workspace_id: ws,
      name: form.name,
      description: form.description,
      version: form.version,
      created_by: ownerId,
    })
    .select('id')
    .single<{ id: string }>();
  if (error) throw new Error(error.message);
  const fields = (form.intake_form_fields as Record<string, unknown>[]).map((f) => ({
    form_id: newForm.id,
    version: f.version,
    position: f.position,
    type: f.type,
    label: f.label,
    help_text: f.help_text,
    required: f.required,
    options: f.options,
  }));
  const r1 = await db.from('intake_form_fields').insert(fields);
  if (r1.error) throw new Error(r1.error.message);
  for (const table of ['proposal_templates', 'project_templates'] as const) {
    const { data } = await db.from(table).select('name, body').eq('workspace_id', SEED_WS);
    const r = await db
      .from(table)
      .insert(
        (data ?? []).map((t: { name: string; body: unknown }) => ({ ...t, workspace_id: ws })),
      );
    if (r.error) throw new Error(r.error.message);
  }
}

test.describe('Section 13: golden path', () => {
  test.skip(!hasSupabase && !process.env.CI, 'needs the local Supabase stack');
  // One long journey: a retry repeats every step, so allow just one.
  test.describe.configure({ mode: 'serial', retries: 1 });

  test.beforeAll(async () => {
    if (!hasSupabase) throw new Error('Supabase env missing in CI');
    await resetRateLimits();
  });

  test('sign up → team → client → intake → proposal signed → project → deliverable approved → invoice paid → isolation → billing → data rights', async ({
    browser,
  }) => {
    test.setTimeout(420_000);
    const stamp = Date.now().toString(36);
    const wsName = `Northwind Test ${stamp}`;
    const slug = `northwind-test-${stamp}`;
    const ownerEmail = `gp-owner-${stamp}@e2e.test`;
    const memberEmail = `gp-member-${stamp}@e2e.test`;
    const avaEmail = `gp-ava-${stamp}@e2e.test`;
    const hugoEmail = `gp-hugo-${stamp}@e2e.test`;
    const password = 'correct-horse-battery-1';
    const db = admin();

    // 1. Owner signs up, verifies the email and creates "Northwind Test".
    const owner = await newPage(browser);
    await owner.goto('/signup');
    await signUp(owner, { name: 'Olive Owner', email: ownerEmail, password });
    await owner.goto(await authEmailLink(ownerEmail));
    await expect(owner).toHaveURL(/\/onboarding\/workspace$/);
    await owner.getByLabel('Agency name').fill(wsName);
    await expect(owner.getByLabel('Workspace address')).toHaveValue(slug);
    await owner.getByRole('button', { name: 'Create workspace' }).click();
    await expect(owner).toHaveURL(new RegExp(`/app/${slug}/dashboard$`));
    await expect(owner.getByRole('heading', { name: `Welcome to ${wsName}` })).toBeVisible();

    const { data: ws } = await db
      .from('workspaces')
      .select('id, owner_id')
      .eq('slug', slug)
      .single<{ id: string; owner_id: string }>();
    if (!ws) throw new Error('workspace not created');
    // Fixtures: starter templates, and the Agency plan (billing is manual in CI; checked below).
    await copyStarterTemplates(ws.id, ws.owner_id);
    await db.rpc('job_apply_subscription', { p_ws: ws.id, p_plan: 'agency', p_status: 'active' });

    // 2. Invite a member, who signs up from the invitation and accepts it.
    await owner.goto(`/app/${slug}/settings/team`);
    await owner.getByLabel('Email').fill(memberEmail);
    await owner.getByRole('button', { name: 'Send invitation' }).click();
    await expect(owner.getByText('Invitation sent.')).toBeVisible();
    const member = await newPage(browser);
    await member.goto(await capturedInviteLink(memberEmail));
    await member.getByRole('link', { name: 'Create an account' }).click();
    await signUp(member, { name: 'Max Member', email: memberEmail, password });
    await member.goto(await authEmailLink(memberEmail));
    await member.getByRole('button', { name: 'Accept invitation' }).click();
    await expect(member).toHaveURL(new RegExp(`/app/${slug}/dashboard$`));

    // 3. Client "Acme Bakery" with a decision-maker contact; the member is assigned.
    await owner.goto(`/app/${slug}/clients/new`);
    await owner.getByLabel('Client name').fill('Acme Bakery');
    await owner.getByRole('button', { name: 'Create client' }).click();
    await expect(owner.getByRole('heading', { name: 'Acme Bakery' })).toBeVisible();
    const clientUrl = owner.url();
    const clientId = clientUrl.split('/').at(-1) ?? '';
    await owner.getByLabel('Max Member').check();
    await owner.getByRole('button', { name: 'Save assignees' }).click();
    await expect(owner.getByText('Assignees saved.')).toBeVisible();
    await owner.goto(`${clientUrl}/contacts`);
    await owner.getByRole('button', { name: 'Add contact' }).click();
    const contactDialog = owner.getByRole('dialog');
    await contactDialog.getByLabel('Full name').fill('Ava Brooks');
    await contactDialog.getByLabel('Email').fill(avaEmail);
    await contactDialog.getByLabel('Receives invoices and payment reminders').check();
    await contactDialog.getByRole('button', { name: 'Add contact' }).click();
    await expect(
      owner.getByRole('listitem').filter({ hasText: 'Ava Brooks' }).getByText('Decision maker'),
    ).toBeVisible();

    // 4. Intake: file request + form; the contact completes both in the portal.
    await owner.goto(`${clientUrl}/onboarding`);
    await owner.getByLabel('What do you need?').fill('Logo');
    await owner.getByRole('button', { name: 'Request file' }).click();
    await expect(owner.getByText('Waiting', { exact: true })).toBeVisible();
    await owner.goto(`${clientUrl}/contacts`);
    await owner.getByRole('button', { name: 'Send intake to Ava Brooks' }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Send intake' }).click();
    await expect(owner.getByText('Intake sent to Ava Brooks.')).toBeVisible();

    const portal = await newPage(browser);
    await portal.goto(await capturedLink(avaEmail, CONFIRM_LINK));
    await portal.getByRole('button', { name: 'Continue' }).click();
    await expect(portal).toHaveURL(new RegExp(`/portal/${slug}$`));
    await portal.getByRole('link', { name: 'Fill in SEO onboarding intake' }).click();
    await portal.getByLabel('Main services').fill('Sourdough and wedding cakes');
    await expect(portal.getByTestId('autosave-status')).toHaveText('All changes saved');
    await portal.getByLabel('More bookings').check();
    await portal.getByLabel('I have added you as a user in Google Search Console').check();
    await portal.getByRole('button', { name: 'Submit answers' }).click();
    await expect(portal).toHaveURL(new RegExp(`/portal/${slug}$`));
    await portal.getByLabel('File for Logo').setInputFiles({
      name: 'logo.pdf',
      mimeType: 'application/pdf',
      buffer: PDF,
    });
    await portal.getByRole('button', { name: 'Upload Logo' }).click();
    await expect(portal.getByTestId('portal-progress')).toHaveText('All done. Thank you!');

    // 5. Proposal from the template → sent → the contact accepts and signs → locked PDF.
    await owner.goto(`${clientUrl}/proposals`);
    await owner.getByRole('button', { name: 'New proposal' }).click();
    const newProposal = owner.getByRole('dialog');
    await newProposal.getByRole('combobox', { name: 'Template' }).click();
    await owner.getByRole('option', { name: 'Local SEO retainer' }).click();
    await newProposal.getByLabel('Title').fill('Local SEO for {{client.name}}');
    await newProposal.getByRole('button', { name: 'Create draft' }).click();
    await expect(owner.getByRole('heading', { name: 'Local SEO for Acme Bakery' })).toBeVisible();
    await owner.getByLabel('Line 1 description').fill('Monthly SEO retainer');
    await owner.getByLabel('Qty').fill('1');
    await owner.getByLabel('Unit price (USD)').fill('1500');
    await owner.getByRole('combobox', { name: 'Create a project from' }).click();
    await owner.getByRole('option', { name: 'Local SEO launch' }).click();
    await owner.getByRole('button', { name: 'Save draft' }).click();
    await expect(owner.getByText('Draft saved.')).toBeVisible();
    await owner.getByRole('button', { name: 'Send to client' }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Send proposal' }).click();
    await expect(owner.getByText('Proposal sent.')).toBeVisible();

    await portal.goto(await capturedLink(avaEmail, CONFIRM_LINK));
    await portal.getByRole('button', { name: 'Continue' }).click();
    await expect(portal).toHaveURL(new RegExp(`/portal/${slug}/proposals/[0-9a-f-]{36}$`));
    await portal.getByRole('button', { name: 'Accept proposal' }).click();
    await portal.getByLabel('Type your full name').fill('Ava Brooks');
    await portal
      .getByRole('checkbox', {
        name: /I agree that typing my name below is my electronic signature/,
      })
      .check();
    await portal.getByRole('button', { name: 'Sign contract' }).click();
    const pdfHref = await portal.getByTestId('signed-pdf-link').getAttribute('href');
    const signed = await portal.request.get(pdfHref ?? '');
    expect(signed.ok()).toBe(true);
    expect((await signed.body()).subarray(0, 5).toString()).toBe('%PDF-');

    // 6. The project exists from the template; the member completes its task.
    await member.goto(`/app/${slug}/clients/${clientId}/projects`);
    await member.getByRole('link', { name: 'Local SEO for Acme Bakery' }).click();
    await expect(member).toHaveURL(new RegExp(`/app/${slug}/projects/[0-9a-f-]{36}$`));
    const projectUrl = new URL(member.url()).pathname;
    await member.getByRole('combobox', { name: 'Status of Crawl site' }).click();
    await member.getByRole('option', { name: 'Done' }).click();
    // The status saves in the background and the list refreshes; poll the stored value.
    await expect(async () => {
      await member.reload();
      await expect(member.getByRole('combobox', { name: 'Status of Crawl site' })).toHaveText(
        'Done',
        { timeout: 1_000 },
      );
    }).toPass({ timeout: 20_000 });

    // 7. The member adds a deliverable; the owner passes QC and shares it; the client approves.
    const deliverable = `Local SEO audit ${stamp}`;
    await member.goto(`${projectUrl}?view=deliverables`);
    await member.getByRole('button', { name: 'Add deliverable' }).click();
    const addDialog = member.getByRole('dialog');
    await addDialog.getByLabel('Title').fill(deliverable);
    await addDialog.getByLabel('Link').fill('https://docs.example/audit');
    await addDialog.getByRole('button', { name: 'Add deliverable' }).click();
    await expect(member.getByText('Deliverable added.')).toBeVisible();
    await member.getByRole('button', { name: `Submit for QC ${deliverable}`, exact: true }).click();
    await expect(member.getByText('Sent to QC.')).toBeVisible();

    await owner.goto(`${projectUrl}?view=deliverables`);
    await owner.getByRole('button', { name: `Review ${deliverable}`, exact: true }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Pass QC' }).click();
    await owner
      .getByRole('button', { name: `Share with client ${deliverable}`, exact: true })
      .click();
    await expect(owner.getByText('Shared with the client.')).toBeVisible();

    await portal.goto(`/portal/${slug}`);
    await portal
      .getByTestId('attention-list')
      .getByRole('link', { name: `Review ${deliverable}`, exact: true })
      .click();
    await portal.getByRole('button', { name: `Approve ${deliverable}`, exact: true }).click();
    await expect(portal.getByText('Approved', { exact: true }).first()).toBeVisible();

    // 8. Invoice sent; a partial then a full payment; Paid.
    await owner.goto(`${clientUrl}/invoices`);
    await owner.getByRole('button', { name: 'New invoice' }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Create draft' }).click();
    await expect(owner).toHaveURL(new RegExp(`/app/${slug}/invoices/[0-9a-f-]{36}$`));
    const invoiceId = owner.url().split('/').at(-1) ?? '';
    await owner.getByLabel('Line 1 description').fill('Local SEO setup');
    await owner.getByLabel('Qty').fill('1');
    await owner.getByLabel('Unit price (USD)').fill('1000');
    await owner.getByRole('button', { name: 'Save draft' }).click();
    await expect(owner.getByText('Draft saved.')).toBeVisible();
    await owner.getByRole('button', { name: 'Send invoice' }).click();
    await owner.getByRole('alertdialog').getByRole('button', { name: 'Send invoice' }).click();
    await expect(owner.getByText('Invoice sent.')).toBeVisible();
    const heading = owner.getByRole('heading', { level: 1 });
    for (const amount of ['400', null]) {
      await owner.getByRole('button', { name: 'Record payment' }).click();
      const pay = owner.getByRole('dialog');
      if (amount) await pay.getByLabel('Amount (USD)').fill(amount);
      await pay.getByRole('button', { name: 'Record payment' }).click();
      await expect(owner.getByText('Payment recorded.')).toBeVisible();
      await expect(heading).toContainText(amount ? 'Part paid' : 'Paid');
    }
    await portal.goto(`/portal/${slug}/invoices/${invoiceId}`);
    await expect(portal.getByRole('heading', { level: 1 })).toContainText('Paid');

    // 9. Isolation: a second client's portal user and another workspace's owner see nothing.
    await owner.goto(`/app/${slug}/clients/new`);
    await owner.getByLabel('Client name').fill('Harbor Test');
    await owner.getByRole('button', { name: 'Create client' }).click();
    await expect(owner.getByRole('heading', { name: 'Harbor Test' })).toBeVisible();
    await owner.goto(`${owner.url()}/contacts`);
    await owner.getByRole('button', { name: 'Add contact' }).click();
    await owner.getByRole('dialog').getByLabel('Full name').fill('Hugo Lind');
    await owner.getByRole('dialog').getByLabel('Email').fill(hugoEmail);
    await owner.getByRole('dialog').getByRole('button', { name: 'Add contact' }).click();
    await owner.getByRole('button', { name: 'Send intake to Hugo Lind' }).click();
    await owner.getByRole('dialog').getByRole('button', { name: 'Send intake' }).click();
    await expect(owner.getByText('Intake sent to Hugo Lind.')).toBeVisible();
    const hugo = await newPage(browser);
    await hugo.goto(await capturedLink(hugoEmail, CONFIRM_LINK));
    await hugo.getByRole('button', { name: 'Continue' }).click();
    await expect(hugo).toHaveURL(new RegExp(`/portal/${slug}$`));
    await expect(hugo.getByText('Acme Bakery')).toHaveCount(0);
    await expect(hugo.getByText(deliverable)).toHaveCount(0);
    for (const path of [
      `/portal/${slug}/invoices/${invoiceId}`,
      `/portal/${slug}/invoices/${invoiceId}/pdf`,
      `/app/${slug}/clients/${clientId}`,
    ]) {
      expect((await hugo.request.get(path)).status(), `portal user: ${path}`).toBe(404);
    }
    const hugoInvoices = await hugo.request.get(`/portal/${slug}/invoices`);
    expect(await hugoInvoices.text()).not.toContain('Local SEO setup');

    const other = await newPage(browser);
    await signIn(other, 'owner@bluepeak.test', '/app/bluepeak/dashboard');
    for (const path of [
      `/app/${slug}/dashboard`,
      `/app/${slug}/clients/${clientId}`,
      `/app/${slug}/invoices/${invoiceId}`,
      `/app/${slug}/invoices/${invoiceId}/pdf`,
      `/portal/${slug}/invoices/${invoiceId}`,
    ]) {
      expect((await other.request.get(path)).status(), `other owner: ${path}`).toBe(404);
    }
    // API: the same user's own session reads no rows of this workspace through PostgREST.
    const api = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL ?? '',
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '',
      { auth: { persistSession: false } },
    );
    await resetRateLimits();
    const login = await api.auth.signInWithPassword({
      email: 'owner@bluepeak.test',
      password: 'Password123!',
    });
    expect(login.error).toBeNull();
    for (const table of ['clients', 'contacts', 'invoices', 'proposals', 'deliverables', 'files']) {
      const { data, error } = await api.from(table).select('id').eq('workspace_id', ws.id);
      expect(error, table).toBeNull();
      expect(data, table).toEqual([]);
    }
    const { data: byId } = await api.from('invoices').select('id').eq('id', invoiceId);
    expect(byId).toEqual([]);

    // Billing (owner only): plan and usage; manual provider shows "Contact us".
    await owner.goto(`/app/${slug}/settings/billing`);
    await expect(owner.getByTestId('current-plan')).toContainText('Agency plan');
    await expect(owner.getByRole('meter', { name: 'Clients' })).toHaveCount(0); // unlimited
    await expect(owner.getByRole('meter', { name: 'Team seats' })).toHaveAttribute(
      'aria-valuenow',
      '2',
    );
    await expectNoSeriousA11yIssues(owner);
    expect((await member.request.get(`/app/${slug}/settings/billing`)).status()).toBe(404);

    // A downgrade deletes nothing but blocks new creates, with the upgrade dialog.
    await db.rpc('job_apply_subscription', { p_ws: ws.id, p_plan: 'free', p_status: 'active' });
    await db.from('clients').insert({ workspace_id: ws.id, name: `Filler ${stamp}` });
    await owner.goto(`/app/${slug}/clients/new`);
    await owner.getByLabel('Client name').fill('Over the limit');
    await owner.getByRole('button', { name: 'Create client' }).click();
    const limit = owner.getByRole('dialog', { name: 'You have reached your plan limit' });
    await expect(limit).toBeVisible();
    await limit.getByRole('link', { name: 'See plans' }).click();
    await expect(owner).toHaveURL(new RegExp(`/app/${slug}/settings/billing$`));
    await expect(owner.getByTestId('current-plan')).toContainText('Free plan');
    await owner.goto(`/app/${slug}/clients`);
    await expect(owner.getByRole('link', { name: 'Acme Bakery', exact: true })).toBeVisible();

    // Data rights: export ZIP by the job, emailed link, 24h download.
    await owner.goto(`/app/${slug}/settings/data`);
    await expectNoSeriousA11yIssues(owner);
    await owner.getByRole('button', { name: 'Request export' }).click();
    await expect(owner.getByText('Export requested.', { exact: false })).toBeVisible();
    await runCron('exports');
    const exportLink = await capturedLink(
      ownerEmail,
      new RegExp(`https?://\\S+/app/${slug}/settings/data/exports/[0-9a-f-]{36}`),
    );
    const zip = await owner.request.get(new URL(exportLink).pathname);
    expect(zip.ok()).toBe(true);
    expect((await zip.body()).subarray(0, 2).toString()).toBe('PK');
    expect((await member.request.get(new URL(exportLink).pathname)).status()).toBe(404);
    expect((await other.request.get(new URL(exportLink).pathname)).status()).toBe(404);

    // Deletion: owner types the name; 7-day grace with a banner; cancel restores.
    await owner.reload();
    await owner.getByRole('button', { name: 'Delete workspace' }).click();
    const del = owner.getByRole('dialog');
    await del.getByLabel(`Type ${wsName} to confirm`).fill(wsName);
    await del.getByRole('button', { name: 'Delete workspace' }).click();
    await expect(owner.getByTestId('deletion-banner')).toBeVisible();
    await member.goto(`/app/${slug}/dashboard`);
    await expect(member.getByTestId('deletion-banner')).toContainText('Ask the owner');
    await owner.getByRole('button', { name: 'Cancel deletion' }).click();
    await expect(owner.getByTestId('deletion-banner')).toHaveCount(0);
    const { data: audit } = await db
      .from('audit_logs')
      .select('action')
      .eq('workspace_id', ws.id)
      .like('action', 'workspace.%')
      .overrideTypes<{ action: string }[], { merge: false }>();
    expect((audit ?? []).map((a) => a.action).sort()).toEqual([
      'workspace.created',
      'workspace.deletion_cancelled',
      'workspace.deletion_requested',
      'workspace.export_requested',
    ]);
  });
});
