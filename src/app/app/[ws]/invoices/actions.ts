'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { getInvoice } from '@/features/invoices/queries';
import { renderInvoicePdf } from '@/features/invoices/pdf';
import { formDataToObject, parseInput, runAction } from '@/lib/actions';
import {
  requireRecentMfa,
  requireRole,
  requireWorkspace,
  type WorkspaceContext,
} from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { uploadClientFile } from '@/lib/files/upload';
import { addDays, dateInZone } from '@/lib/invoices/rules';
import { createClient } from '@/lib/supabase/server';
import type { TablesInsert } from '@/lib/supabase/types';
import {
  invoiceSchema,
  newInvoiceSchema,
  paymentSchema,
  reminderDaysSchema,
  scheduleSchema,
} from '@/lib/validation/invoices';

const uuid = z.uuid();
function idOf(value: string): string {
  const r = uuid.safeParse(value);
  if (!r.success) throw new AppError('NOT_FOUND');
  return r.data;
}

/** Money is owner/admin only (members have no invoice policies at all). */
async function adminContext(slug: string): Promise<WorkspaceContext> {
  const ctx = await requireWorkspace(slug);
  requireRole(ctx, ['owner', 'admin']);
  return ctx;
}

function refresh(slug: string) {
  revalidatePath(`/app/${slug}`, 'layout');
  revalidatePath(`/portal/${slug}`, 'layout');
}

type NewItem = Omit<TablesInsert<'invoice_items'>, 'workspace_id' | 'client_id' | 'invoice_id'>;

/**
 * Start a draft: blank, from an accepted proposal's fees, or from a client's approved
 * change requests that are not invoiced yet. Opens the editor.
 */
export async function createInvoiceAction(
  slug: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const created: { id: string | null } = { id: null };
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const input = parseInput(newInvoiceSchema, form);
    const supabase = await createClient();
    let clientId: string;
    let proposalId: string | null = null;
    let items: NewItem[] = [];

    if (input.source === 'proposal') {
      const { data: p } = await supabase
        .from('proposals')
        .select(
          'id, number, client_id, status, proposal_items(description, kind, interval, quantity, unit_price_minor, position)',
        )
        .eq('id', input.proposal_id)
        .eq('workspace_id', ctx.workspace.id)
        .maybeSingle();
      if (!p) throw new AppError('NOT_FOUND', 'We could not find that proposal.');
      if (p.status !== 'accepted') {
        throw new AppError('VALIDATION', 'Only accepted proposals can be invoiced.');
      }
      clientId = p.client_id;
      proposalId = p.id;
      items = [...p.proposal_items]
        .sort((a, b) => a.position - b.position)
        .map((i, n) => ({
          position: n + 1,
          description:
            i.kind === 'recurring' && i.interval
              ? `${i.description} (first ${i.interval === 'monthly' ? 'month' : i.interval === 'quarterly' ? 'quarter' : 'year'})`.slice(
                  0,
                  500,
                )
              : i.description,
          quantity: i.quantity,
          unit_price_minor: i.unit_price_minor,
          amount_minor: 0,
        }));
    } else if (input.source === 'changes') {
      clientId = input.client_id;
      const { data: crs } = await supabase
        .from('change_requests')
        .select('id, number, title, fee_delta_minor, invoice_items(id)')
        .eq('workspace_id', ctx.workspace.id)
        .eq('client_id', clientId)
        .eq('status', 'approved')
        .gt('fee_delta_minor', 0)
        .order('number');
      const open = (crs ?? []).filter((c) => c.invoice_items.length === 0);
      if (!open.length) {
        throw new AppError(
          'VALIDATION',
          'This client has no approved change requests left to invoice.',
          {
            client_id: ['No approved change requests to invoice.'],
          },
        );
      }
      items = open.map((c, n) => ({
        position: n + 1,
        description: `${c.number} ${c.title}`.slice(0, 500),
        quantity: 1,
        unit_price_minor: c.fee_delta_minor,
        amount_minor: 0,
        change_request_id: c.id,
      }));
    } else {
      clientId = input.client_id;
    }

    const { data: client } = await supabase
      .from('clients')
      .select('id')
      .eq('id', clientId)
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!client) throw new AppError('NOT_FOUND', 'We could not find that client.');

    const today = dateInZone(new Date(), ctx.workspace.timezone);
    // No number: the trigger assigns INV-#### when it is null.
    const row: Omit<TablesInsert<'invoices'>, 'number'> = {
      workspace_id: ctx.workspace.id,
      client_id: clientId,
      issue_date: today,
      due_date: addDays(today, 14),
      currency: ctx.workspace.currency,
      proposal_id: proposalId,
      created_by: ctx.user.id,
    };
    const { data: inv, error } = await supabase
      .from('invoices')
      .insert(row as TablesInsert<'invoices'>)
      .select('id')
      .single();
    if (error) throw error;
    if (items.length) {
      const { error: itemsError } = await supabase.from('invoice_items').insert(
        items.map((i) => ({
          ...i,
          workspace_id: ctx.workspace.id,
          client_id: clientId,
          invoice_id: inv.id,
        })),
      );
      if (itemsError) throw itemsError;
    }
    created.id = inv.id;
    return null;
  });
  if (result.ok && created.id) {
    refresh(slug);
    redirect(`/app/${slug}/invoices/${created.id}`);
  }
  return result;
}

/** Save a draft's dates, tax, notes and lines (lines are replaced, never emptied on failure). */
export async function saveInvoiceAction(
  slug: string,
  id: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const invoice = await getInvoice(ctx.workspace.id, idOf(id));
    if (invoice.status !== 'draft') {
      throw new AppError(
        'VALIDATION',
        'A sent invoice cannot be edited. Void it and issue a new one.',
      );
    }
    const data = parseInput(invoiceSchema(invoice.currency), input as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase
      .from('invoices')
      .update({
        issue_date: data.issue_date,
        due_date: data.due_date,
        tax_rate_bps: data.tax_rate,
        notes: data.notes || null,
      })
      .eq('id', invoice.id);
    if (error) throw error;
    if (data.items.length) {
      const { error: insertError } = await supabase.from('invoice_items').insert(
        data.items.map((i, n) => ({
          workspace_id: ctx.workspace.id,
          client_id: invoice.clientId,
          invoice_id: invoice.id,
          position: n + 1,
          description: i.description,
          quantity: i.quantity,
          unit_price_minor: i.unit_price_minor,
          amount_minor: i.amount_minor,
          change_request_id: i.change_request_id,
        })),
      );
      if (insertError) throw insertError;
    }
    const oldIds = invoice.items.map((i) => i.id);
    if (oldIds.length) {
      const { error: deleteError } = await supabase.from('invoice_items').delete().in('id', oldIds);
      if (deleteError) throw deleteError;
    }
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/**
 * Send: store the PDF as a client-visible file, then mark the invoice sent. The database
 * checks the lines and total, emails the client's billing contacts and audits it.
 */
export async function sendInvoiceAction(slug: string, id: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    requireRecentMfa(ctx);
    const invoice = await getInvoice(ctx.workspace.id, idOf(id));
    if (invoice.status !== 'draft')
      throw new AppError('VALIDATION', 'This invoice was already sent.');
    if (!invoice.items.length || invoice.totalMinor <= 0) {
      throw new AppError(
        'VALIDATION',
        'Add at least one line with a positive total before sending.',
      );
    }
    const supabase = await createClient();
    const bytes = await renderInvoicePdf(invoice, ctx.workspace.name, ctx.workspace.brand_color);
    const fileId = await uploadClientFile({
      supabase,
      workspaceId: ctx.workspace.id,
      clientId: invoice.clientId,
      file: new File([Buffer.from(bytes)], `${invoice.number}.pdf`, { type: 'application/pdf' }),
      visibility: 'client',
      uploader: { id: ctx.user.id, kind: 'member' },
    });
    const { error } = await supabase
      .from('invoices')
      .update({ status: 'sent', pdf_file_id: fileId })
      .eq('id', invoice.id)
      .eq('status', 'draft');
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function voidInvoiceAction(slug: string, id: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    requireRecentMfa(ctx);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('invoices')
      .update({ status: 'void' })
      .eq('id', idOf(id))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (!data.length) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function deleteDraftAction(slug: string, id: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('invoices')
      .delete()
      .eq('id', idOf(id))
      .eq('workspace_id', ctx.workspace.id)
      .eq('status', 'draft')
      .select('id');
    if (error) throw error;
    if (!data.length)
      throw new AppError('VALIDATION', 'Only drafts can be deleted. Void a sent invoice.');
    return null;
  });
  if (result.ok) {
    refresh(slug);
    redirect(`/app/${slug}/invoices`);
  }
  return result;
}

/** Record money received; the database derives Part paid / Paid and audits it. */
export async function recordPaymentAction(
  slug: string,
  id: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    requireRecentMfa(ctx);
    const invoice = await getInvoice(ctx.workspace.id, idOf(id));
    const input = parseInput(paymentSchema(invoice.currency), form);
    const supabase = await createClient();
    const { error } = await supabase.from('payments').insert({
      workspace_id: ctx.workspace.id,
      client_id: invoice.clientId,
      invoice_id: invoice.id,
      amount_minor: input.amount,
      currency: invoice.currency,
      method: input.method,
      // A date without a time: noon UTC keeps it on the same calendar day everywhere.
      paid_at: `${input.paid_on}T12:00:00Z`,
      reference: input.reference || null,
      recorded_by: ctx.user.id,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function createScheduleAction(
  slug: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const input = parseInput(scheduleSchema(ctx.workspace.currency), form);
    const supabase = await createClient();
    const row: Omit<TablesInsert<'invoice_schedules'>, 'anchor_day'> = {
      workspace_id: ctx.workspace.id,
      client_id: input.client_id,
      interval: input.interval,
      next_run_date: input.next_run_date,
      end_date: input.end_date,
      net_days: input.net_days,
      auto_send: input.auto_send,
      currency: ctx.workspace.currency,
      items: [{ description: input.description, quantity: 1, unit_price_minor: input.amount }],
      created_by: ctx.user.id,
    };
    const { error } = await supabase
      .from('invoice_schedules')
      .insert(row as TablesInsert<'invoice_schedules'>);
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function setScheduleActiveAction(
  slug: string,
  id: string,
  active: boolean,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('invoice_schedules')
      .update({ active })
      .eq('id', idOf(id))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (!data.length) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function deleteScheduleAction(slug: string, id: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const supabase = await createClient();
    const { data, error } = await supabase
      .from('invoice_schedules')
      .delete()
      .eq('id', idOf(id))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (!data.length) throw new AppError('NOT_FOUND');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function saveReminderDaysAction(
  slug: string,
  _prev: unknown,
  form: FormData,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await adminContext(slug);
    const input = parseInput(reminderDaysSchema, formDataToObject(form));
    const supabase = await createClient();
    const { error } = await supabase
      .from('workspaces')
      .update({ invoice_reminder_days: input.days })
      .eq('id', ctx.workspace.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}
