'use server';

import { revalidatePath } from 'next/cache';
import { z } from 'zod';
import { parseInput, runAction } from '@/lib/actions';
import { ADMIN_ROLES } from '@/lib/auth/roles';
import { requireRole, requireWorkspace } from '@/lib/auth/session';
import { AppError, type ActionResult } from '@/lib/errors';
import { toMinorUnits } from '@/lib/money';
import { createClient } from '@/lib/supabase/server';
import { isIsoDate, parseDuration } from '@/lib/time/duration';

const uuid = z.uuid();

const entrySchema = z.object({
  entry_date: z.string().refine(isIsoDate, 'Pick a date.'),
  duration: z.string().transform((s, c) => {
    const m = parseDuration(s);
    if (m === null) {
      c.addIssue({
        code: 'custom',
        message: 'Use a duration like 1h 30m, 45m or 1:30 (up to 24h).',
      });
      return z.NEVER;
    }
    return m;
  }),
  note: z
    .string()
    .trim()
    .max(2000)
    .transform((s) => s || null),
  billable: z.boolean(),
});

const rateSchema = z.object({ rate: z.string().trim().max(20) });

function refresh(slug: string) {
  // Timers show in the top bar on every page, so refresh the whole workspace layout.
  revalidatePath(`/app/${slug}`, 'layout');
}

async function taskRef(workspaceId: string, taskId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('tasks')
    .select('id, project_id, client_id')
    .eq('id', uuid.parse(taskId))
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (!data) throw new AppError('NOT_FOUND', 'We could not find that task.');
  return data;
}

export async function startTimerAction(slug: string, taskId: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const task = await taskRef(ctx.workspace.id, taskId);
    const supabase = await createClient();
    const { error } = await supabase.rpc('start_timer', { p_task: task.id });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function stopTimerAction(slug: string): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    await requireWorkspace(slug);
    const supabase = await createClient();
    const { error } = await supabase.rpc('stop_timer');
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function logTimeAction(
  slug: string,
  taskId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const task = await taskRef(ctx.workspace.id, taskId);
    const data = parseInput(entrySchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { error } = await supabase.from('time_entries').insert({
      workspace_id: ctx.workspace.id,
      client_id: task.client_id, // re-derived from the task by the database
      project_id: task.project_id,
      task_id: task.id,
      user_id: ctx.user.id,
      entry_date: data.entry_date,
      minutes: data.duration,
      note: data.note,
      billable: data.billable,
    });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function updateEntryAction(
  slug: string,
  entryId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const data = parseInput(entrySchema, input as Record<string, unknown>);
    const supabase = await createClient();
    // RLS limits updates to the author or owner/admin; no row back means not allowed.
    const { data: rows, error } = await supabase
      .from('time_entries')
      .update({
        entry_date: data.entry_date,
        minutes: data.duration,
        note: data.note,
        billable: data.billable,
      })
      .eq('id', uuid.parse(entryId))
      .eq('workspace_id', ctx.workspace.id)
      .not('minutes', 'is', null)
      .select('id');
    if (error) throw error;
    if (!rows.length) throw new AppError('NOT_FOUND', 'We could not find that time entry.');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

export async function deleteEntryAction(
  slug: string,
  entryId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    const supabase = await createClient();
    const { data: rows, error } = await supabase
      .from('time_entries')
      .delete()
      .eq('id', uuid.parse(entryId))
      .eq('workspace_id', ctx.workspace.id)
      .select('id');
    if (error) throw error;
    if (!rows.length) throw new AppError('NOT_FOUND', 'We could not find that time entry.');
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Owner/admin: a member's internal cost per hour, in the workspace currency. Empty clears it. */
export async function saveMemberRateAction(
  slug: string,
  userId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const { rate } = parseInput(rateSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const uid = uuid.parse(userId);
    if (!rate) {
      const { error } = await supabase
        .from('member_rates')
        .delete()
        .eq('workspace_id', ctx.workspace.id)
        .eq('user_id', uid);
      if (error) throw error;
      return null;
    }
    let minor: number;
    try {
      minor = toMinorUnits(rate, ctx.workspace.currency);
      if (minor < 0) throw new RangeError('negative');
    } catch {
      throw new AppError('VALIDATION', undefined, { rate: ['Enter an amount like 45 or 45.50.'] });
    }
    const { error } = await supabase.from('member_rates').upsert(
      {
        workspace_id: ctx.workspace.id,
        user_id: uid,
        cost_rate_minor: minor,
        currency: ctx.workspace.currency,
      },
      { onConflict: 'workspace_id,user_id' },
    );
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Owner/admin: the project's billable rate per hour. Empty clears it. */
export async function saveProjectRateAction(
  slug: string,
  projectId: string,
  input: unknown,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const { rate } = parseInput(rateSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { data: project } = await supabase
      .from('projects')
      .select('id, currency')
      .eq('id', uuid.parse(projectId))
      .eq('workspace_id', ctx.workspace.id)
      .is('deleted_at', null)
      .maybeSingle();
    if (!project) throw new AppError('NOT_FOUND', 'We could not find that project.');
    let minor: number | null = null;
    if (rate) {
      try {
        minor = toMinorUnits(rate, project.currency);
        if (minor < 0) throw new RangeError('negative');
      } catch {
        throw new AppError('VALIDATION', undefined, {
          rate: ['Enter an amount like 120 or 95.50.'],
        });
      }
    }
    const { error } = await supabase
      .from('projects')
      .update({ hourly_rate_minor: minor })
      .eq('id', project.id);
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}

const billSchema = z.object({
  project_id: z.uuid(),
  through: z.string().refine(isIsoDate, 'Pick a date.'),
  per_task: z.boolean(),
});

/** Owner/admin: add a project's unbilled time to a draft invoice as lines. */
export async function billTimeAction(
  slug: string,
  invoiceId: string,
  input: unknown,
): Promise<ActionResult<number>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const data = parseInput(billSchema, input as Record<string, unknown>);
    const supabase = await createClient();
    const { data: lines, error } = await supabase.rpc('bill_time', {
      p_invoice: uuid.parse(invoiceId),
      p_project: data.project_id,
      p_through: data.through,
      p_per_task: data.per_task,
    });
    if (error) throw error;
    return lines;
  });
  if (result.ok) refresh(slug);
  return result;
}

/** Owner/admin: unlink a draft invoice's tracked time (its lines stay editable). */
export async function releaseTimeAction(
  slug: string,
  invoiceId: string,
): Promise<ActionResult<null>> {
  const result = await runAction(async () => {
    const ctx = await requireWorkspace(slug);
    requireRole(ctx, ADMIN_ROLES);
    const supabase = await createClient();
    const { error } = await supabase.rpc('release_time', { p_invoice: uuid.parse(invoiceId) });
    if (error) throw error;
    return null;
  });
  if (result.ok) refresh(slug);
  return result;
}
