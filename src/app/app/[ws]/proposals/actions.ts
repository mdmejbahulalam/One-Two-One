'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { storeSignedPdf } from '@/features/contracts/signed-pdf';
import { portalLinkForContact } from '@/features/portal/invite';
import { parseInput, runAction } from '@/lib/actions';
import { email } from '@/lib/adapters/email';
import { enforceRateLimit } from '@/lib/adapters/ratelimit';
import { ADMIN_ROLES, ALL_ROLES, type MemberRole } from '@/lib/auth/roles';
import {
  requireRecentMfa,
  requireRole,
  requireWorkspace,
  type WorkspaceContext,
} from '@/lib/auth/session';
import { todayInTimeZone } from '@/lib/dates';
import { proposalEmail } from '@/lib/email/templates';
import { AppError, type ActionResult } from '@/lib/errors';
import { renderTemplate } from '@/lib/proposals/render';
import { clientIp, userAgent } from '@/lib/request';
import { createClient } from '@/lib/supabase/server';
import type { TablesInsert } from '@/lib/supabase/types';
import {
  proposalSchema,
  proposalTemplateSchema,
  readTemplateBody,
  signSchema,
} from '@/lib/validation/sales';

const uuid = z.uuid();

async function ctxFor(
  slug: string,
  roles: readonly MemberRole[] = ALL_ROLES,
): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, roles);
  return ctx;
}

function refresh(slug: string, proposalId?: string, clientId?: string) {
  revalidatePath(`/app/${slug}/proposals`);
  if (proposalId) revalidatePath(`/app/${slug}/proposals/${proposalId}`);
  if (clientId) revalidatePath(`/app/${slug}/clients/${clientId}/proposals`);
}

/** The proposal in this workspace as the caller sees it (RLS), else NOT_FOUND. */
async function loadProposal(ctx: WorkspaceContext, id: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('proposals')
    .select('id, client_id, title, status')
    .eq('id', uuid.parse(id))
    .eq('workspace_id', ctx.workspace.id)
    .maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that proposal.');
  return data;
}

const createSchema = z.strictObject({
  client_id: z.uuid({ error: 'Choose a client.' }),
  template_id: z
    .union([z.uuid(), z.literal('')])
    .transform((v) => v || null)
    .default(null),
  title: z.string().trim().min(1, 'Give the proposal a title.').max(300),
});

/** Creates a draft (optionally from a template, with variables filled in) and opens the editor. */
export async function createProposalAction(
  slug: string,
  input: unknown,
): Promise<ActionResult<never>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const data = parseInput(createSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { data: client } = await supabase
      .from('clients')
      .select('id, name')
      .eq('id', data.client_id)
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!client) throw new AppError('NOT_FOUND', 'We could not find that client.');

    let body = readTemplateBody({});
    if (data.template_id) {
      const { data: tpl } = await supabase
        .from('proposal_templates')
        .select('body')
        .eq('id', data.template_id)
        .eq('workspace_id', ctx.workspace.id)
        .maybeSingle();
      if (!tpl) throw new AppError('NOT_FOUND', 'We could not find that template.');
      body = readTemplateBody(tpl.body);
    }
    const vars = {
      'client.name': client.name,
      'workspace.name': ctx.workspace.name,
      today: todayInTimeZone(ctx.workspace.timezone),
    };
    // `number` is left out: the proposals_zz_number trigger fills it only when it is null.
    // The generated Insert type marks it required (NOT NULL, no default), hence the assertion.
    const row: Omit<TablesInsert<'proposals'>, 'number'> = {
      workspace_id: ctx.workspace.id,
      client_id: client.id,
      title: renderTemplate(data.title, vars),
      summary_md: renderTemplate(body.summary_md, vars),
      scope_md: renderTemplate(body.scope_md, vars),
      exclusions_md: renderTemplate(body.exclusions_md, vars),
      timeline_md: renderTemplate(body.timeline_md, vars),
      terms_md: renderTemplate(body.terms_md, vars),
      revision_limit: body.revision_limit,
      template_id: data.template_id,
      created_by: ctx.user.id,
    };
    const { data: created, error } = await supabase
      .from('proposals')
      .insert(row as TablesInsert<'proposals'>)
      .select('id')
      .single();
    if (error) throw error;
    if (body.items.length) {
      const { error: itemsError } = await supabase.from('proposal_items').insert(
        body.items.map((i, n) => ({
          proposal_id: created.id,
          workspace_id: ctx.workspace.id,
          client_id: client.id,
          position: n + 1,
          kind: i.kind,
          interval: i.kind === 'recurring' ? (i.interval ?? 'monthly') : null,
          description: renderTemplate(i.description, vars),
          quantity: Number(i.quantity),
          unit_price_minor: i.unit_price_minor,
          amount_minor: 0, // computed by the database
        })),
      );
      if (itemsError) throw itemsError;
    }
    refresh(slug, undefined, client.id);
    redirect(`/app/${slug}/proposals/${created.id}`);
  });
  return result;
}

/** Saves a draft: fields and the full list of fee lines. */
export async function saveProposalAction(
  slug: string,
  id: string,
  input: unknown,
): Promise<ActionResult<null>> {
  let clientId: string | undefined;
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug);
    const proposal = await loadProposal(ctx, id);
    clientId = proposal.client_id;
    if (proposal.status !== 'draft') {
      throw new AppError(
        'VALIDATION',
        'A sent proposal cannot be edited. Move it back to draft first.',
      );
    }
    const data = parseInput(
      proposalSchema(ctx.workspace.currency),
      input as Record<string, unknown>,
    );
    const supabase = await createClient();
    if (data.project_template_id) {
      const { data: tpl } = await supabase
        .from('project_templates')
        .select('id')
        .eq('id', data.project_template_id)
        .eq('workspace_id', ctx.workspace.id)
        .maybeSingle();
      if (!tpl) throw new AppError('NOT_FOUND', 'We could not find that project template.');
    }
    const { items, ...fields } = data;
    const { error } = await supabase.from('proposals').update(fields).eq('id', proposal.id);
    if (error) throw error;

    // Insert the new lines first, then remove the old ones, so a failure never empties the list.
    const { data: old } = await supabase
      .from('proposal_items')
      .select('id')
      .eq('proposal_id', proposal.id);
    if (items.length) {
      const { error: insertError } = await supabase.from('proposal_items').insert(
        items.map((i, n) => ({
          proposal_id: proposal.id,
          workspace_id: ctx.workspace.id,
          client_id: proposal.client_id,
          position: n + 1,
          kind: i.kind,
          interval: i.interval,
          description: i.description,
          quantity: Number(i.quantity),
          unit_price_minor: i.unit_price_minor,
          amount_minor: i.amount_minor,
        })),
      );
      if (insertError) throw insertError;
    }
    const oldIds = (old ?? []).map((o) => o.id);
    if (oldIds.length) {
      const { error: deleteError } = await supabase
        .from('proposal_items')
        .delete()
        .in('id', oldIds);
      if (deleteError) throw deleteError;
    }
    return null;
  });
  if (result.ok) refresh(slug, id, clientId);
  return result;
}

/** Owner/admin: sends the proposal to a contact with an email address (portal link). */
export async function sendProposalAction(
  slug: string,
  id: string,
  contactId: string,
): Promise<ActionResult<null>> {
  let clientId: string | undefined;
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const proposal = await loadProposal(ctx, id);
    clientId = proposal.client_id;
    const supabase = await createClient();
    const { data: contact } = await supabase
      .from('contacts')
      .select('id, full_name, email')
      .eq('id', uuid.parse(contactId))
      .eq('client_id', proposal.client_id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!contact) throw new AppError('NOT_FOUND', 'We could not find that contact.');
    if (!contact.email)
      throw new AppError('VALIDATION', 'Add an email address to this contact first.');
    await enforceRateLimit('invite', [await clientIp(), ctx.user.id]);

    if (proposal.status === 'draft') {
      const { error } = await supabase
        .from('proposals')
        .update({ status: 'sent' })
        .eq('id', proposal.id);
      if (error) throw error;
    } else if (proposal.status !== 'sent' && proposal.status !== 'viewed') {
      throw new AppError('VALIDATION', 'Only draft or sent proposals can be sent.');
    }
    const link = await portalLinkForContact({
      supabase,
      workspaceId: ctx.workspace.id,
      clientId: proposal.client_id,
      contact: { id: contact.id, full_name: contact.full_name, email: contact.email },
      invitedBy: ctx.user.id,
      nextPath: `/portal/${ctx.workspace.slug}/proposals/${proposal.id}`,
    });
    const now = new Date().toISOString();
    await email().send({
      ...proposalEmail({
        to: contact.email,
        contactName: contact.full_name,
        workspaceName: ctx.workspace.name,
        proposalTitle: proposal.title,
        url: link,
      }),
      idempotencyKey: `proposal:${proposal.id}:${contact.id}:${now}`,
    });
    await supabase.from('activities').insert({
      client_id: proposal.client_id,
      workspace_id: ctx.workspace.id,
      kind: 'email',
      subject: `Proposal sent: ${proposal.title}`,
      body: `Sent to ${contact.full_name}.`,
      source: 'app',
      visibility: 'internal',
      actor_id: ctx.user.id,
      actor_kind: 'member',
      created_by: ctx.user.id,
    });
    return null;
  });
  if (result.ok) refresh(slug, id, clientId);
  return result;
}

const statusSchema = z.enum(['draft', 'declined', 'expired']);

/** Owner/admin: move back to draft (to edit), or record that it was declined or expired. */
export async function setProposalStatusAction(
  slug: string,
  id: string,
  status: string,
): Promise<ActionResult<null>> {
  let clientId: string | undefined;
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const proposal = await loadProposal(ctx, id);
    clientId = proposal.client_id;
    const supabase = await createClient();
    const { error } = await supabase
      .from('proposals')
      .update({ status: statusSchema.parse(status) })
      .eq('id', proposal.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug, id, clientId);
  return result;
}

export async function deleteProposalAction(slug: string, id: string): Promise<ActionResult<never>> {
  return runAction(async () => {
    const ctx = await ctxFor(slug);
    const proposal = await loadProposal(ctx, id);
    if (proposal.status !== 'draft')
      throw new AppError('VALIDATION', 'Only drafts can be deleted.');
    const supabase = await createClient();
    const { error, count } = await supabase
      .from('proposals')
      .delete({ count: 'exact' })
      .eq('id', proposal.id);
    if (error) throw error;
    if (!count) throw new AppError('FORBIDDEN', 'You cannot delete this proposal.');
    refresh(slug, undefined, proposal.client_id);
    redirect(`/app/${slug}/proposals`);
  });
}

// ---------------------------------------------------------------- templates ----

export async function saveProposalTemplateAction(
  slug: string,
  id: string | null,
  input: unknown,
): Promise<ActionResult<{ id: string }>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const data = parseInput(
      proposalTemplateSchema(ctx.workspace.currency),
      input as Record<string, unknown>,
    );
    const body = {
      summary_md: data.summary_md,
      scope_md: data.scope_md,
      exclusions_md: data.exclusions_md,
      timeline_md: data.timeline_md,
      terms_md: data.terms_md,
      revision_limit: data.revision_limit,
      items: data.items.map((i) => ({
        description: i.description,
        kind: i.kind,
        interval: i.interval,
        quantity: i.quantity,
        unit_price_minor: i.unit_price_minor,
      })),
    };
    const supabase = await createClient();
    if (id) {
      const { data: row, error } = await supabase
        .from('proposal_templates')
        .update({ name: data.name, body })
        .eq('id', uuid.parse(id))
        .eq('workspace_id', ctx.workspace.id)
        .select('id')
        .maybeSingle();
      if (error) throw error;
      if (!row) throw new AppError('NOT_FOUND', 'We could not find that template.');
      return { id: row.id };
    }
    const { data: row, error } = await supabase
      .from('proposal_templates')
      .insert({ workspace_id: ctx.workspace.id, name: data.name, body, created_by: ctx.user.id })
      .select('id')
      .single();
    if (error) throw error;
    return { id: row.id };
  });
  if (result.ok) revalidatePath(`/app/${slug}/proposals/templates`);
  return result;
}

export async function deleteProposalTemplateAction(
  slug: string,
  id: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    const supabase = await createClient();
    const { error } = await supabase
      .from('proposal_templates')
      .delete()
      .eq('id', uuid.parse(id))
      .eq('workspace_id', ctx.workspace.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/proposals/templates`);
  return result;
}

// ---------------------------------------------------------------- contracts ----

/** Owner/admin countersign (AAL2 when MFA is enrolled), then the signed PDF is re-rendered. */
export async function countersignAction(
  slug: string,
  contractId: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    requireRecentMfa(ctx);
    const data = parseInput(signSchema, form);
    const supabase = await createClient();
    const id = uuid.parse(contractId);
    const { data: consent, error: consentError } = await supabase.rpc('signing_consent_text', {
      p_contract: id,
    });
    if (consentError) throw consentError;
    const { error } = await supabase.rpc('sign_contract', {
      p_contract: id,
      p_name: data.name,
      p_consent: consent,
      p_ip: (await clientIp()) ?? '',
      p_user_agent: (await userAgent()) ?? '',
    });
    if (error) throw error;
    await storeSignedPdf({
      workspaceId: ctx.workspace.id,
      timeZone: ctx.workspace.timezone,
      contractId: id,
      uploader: { id: ctx.user.id, kind: 'member' },
    });
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/contracts/${contractId}`);
  return result;
}

/** Owner/admin: render and store the signed PDF again (for example if the first upload failed). */
export async function regeneratePdfAction(
  slug: string,
  contractId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await ctxFor(slug, ADMIN_ROLES);
    await storeSignedPdf({
      workspaceId: ctx.workspace.id,
      timeZone: ctx.workspace.timezone,
      contractId: uuid.parse(contractId),
      uploader: { id: ctx.user.id, kind: 'member' },
    });
    return null;
  });
  if (result.ok) revalidatePath(`/app/${slug}/contracts/${contractId}`);
  return result;
}
