import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';

export interface TimeEntry {
  id: string;
  userId: string;
  projectId: string;
  projectName: string;
  clientName: string;
  taskId: string | null;
  taskTitle: string | null;
  entryDate: string;
  startedAt: string | null;
  minutes: number | null;
  note: string | null;
  billable: boolean;
  /** Billed on an invoice: locked until the invoice is voided or the time released. */
  invoiced: boolean;
}

const SELECT =
  'id, user_id, project_id, task_id, entry_date, started_at, minutes, note, billable, invoice_id, projects(name), clients(name), tasks(title)';

interface Row {
  id: string;
  user_id: string;
  project_id: string;
  task_id: string | null;
  entry_date: string;
  started_at: string | null;
  minutes: number | null;
  note: string | null;
  billable: boolean;
  invoice_id: string | null;
  projects: { name: string } | null;
  clients: { name: string } | null;
  tasks: { title: string } | null;
}

function toEntry(r: Row): TimeEntry {
  return {
    id: r.id,
    userId: r.user_id,
    projectId: r.project_id,
    projectName: r.projects?.name ?? 'Project',
    clientName: r.clients?.name ?? 'Client',
    taskId: r.task_id,
    taskTitle: r.tasks?.title ?? null,
    entryDate: r.entry_date,
    startedAt: r.started_at,
    minutes: r.minutes,
    note: r.note,
    billable: r.billable,
    invoiced: r.invoice_id !== null,
  };
}

/** The caller's running timer in this workspace, if any. */
export const getRunningTimer = cache(
  async (workspaceId: string, userId: string): Promise<TimeEntry | null> => {
    const supabase = await createClient();
    const { data } = await supabase
      .from('time_entries')
      .select(SELECT)
      .eq('workspace_id', workspaceId)
      .eq('user_id', userId)
      .is('ended_at', null)
      .is('minutes', null)
      .maybeSingle<Row>();
    return data ? toEntry(data) : null;
  },
);

/** Finished entries on a task, newest first (RLS: clients the caller can access). */
export async function listTaskEntries(workspaceId: string, taskId: string): Promise<TimeEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('time_entries')
    .select(SELECT)
    .eq('workspace_id', workspaceId)
    .eq('task_id', taskId)
    .not('minutes', 'is', null)
    .order('entry_date', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(200)
    .overrideTypes<Row[], { merge: false }>();
  return (data ?? []).map(toEntry);
}

/** One person's finished entries for the seven days from `start`. */
export async function listWeekEntries(
  workspaceId: string,
  userId: string,
  start: string,
  end: string,
): Promise<TimeEntry[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('time_entries')
    .select(SELECT)
    .eq('workspace_id', workspaceId)
    .eq('user_id', userId)
    .gte('entry_date', start)
    .lte('entry_date', end)
    .not('minutes', 'is', null)
    .order('entry_date')
    .order('created_at')
    .limit(1000)
    .overrideTypes<Row[], { merge: false }>();
  return (data ?? []).map(toEntry);
}

export interface SummaryRow {
  taskId: string | null;
  taskTitle: string;
  estimateMinutes: number | null;
  loggedMinutes: number;
  billableMinutes: number;
  costMinor: number | null;
}

/** Per-task time for a project; cost is null unless the caller is owner/admin. */
export async function projectTimeSummary(projectId: string): Promise<SummaryRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('project_time_summary', { p_project: projectId });
  if (error) throw error;
  // Generated RPC types mark every column non-null; the task columns are null on the
  // "not linked to a task" row and cost is null for members.
  const rows = data as unknown as {
    task_id: string | null;
    task_title: string | null;
    estimate_minutes: number | null;
    logged_minutes: number;
    billable_minutes: number;
    cost_minor: number | null;
  }[];
  return rows.map((r) => ({
    taskId: r.task_id,
    taskTitle: r.task_title ?? 'Not linked to a task',
    estimateMinutes: r.estimate_minutes,
    loggedMinutes: r.logged_minutes,
    billableMinutes: r.billable_minutes,
    costMinor: r.cost_minor,
  }));
}

export interface MemberRate {
  userId: string;
  costRateMinor: number;
  currency: string;
}

/** Cost rates (RLS: owner/admin only; members get an empty list). */
export async function listMemberRates(workspaceId: string): Promise<MemberRate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('member_rates')
    .select('user_id, cost_rate_minor, currency')
    .eq('workspace_id', workspaceId);
  return (data ?? []).map((r) => ({
    userId: r.user_id,
    costRateMinor: r.cost_rate_minor,
    currency: r.currency,
  }));
}

export interface UnbilledProject {
  projectId: string;
  name: string;
  minutes: number;
  rateMinor: number | null;
  currency: string;
  firstDate: string;
  lastDate: string;
}

/** A client's unbilled billable time, grouped by project (owner/admin pages). */
export async function listUnbilledByClient(
  workspaceId: string,
  clientId: string,
): Promise<UnbilledProject[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('time_entries')
    .select(
      'project_id, minutes, entry_date, projects!inner(name, hourly_rate_minor, currency, deleted_at)',
    )
    .eq('workspace_id', workspaceId)
    .eq('client_id', clientId)
    .is('invoice_id', null)
    .eq('billable', true)
    .not('minutes', 'is', null)
    .is('projects.deleted_at', null)
    .limit(5000);
  const byProject = new Map<string, UnbilledProject>();
  for (const r of data ?? []) {
    const p = byProject.get(r.project_id) ?? {
      projectId: r.project_id,
      name: r.projects.name,
      minutes: 0,
      rateMinor: r.projects.hourly_rate_minor,
      currency: r.projects.currency,
      firstDate: r.entry_date,
      lastDate: r.entry_date,
    };
    p.minutes += r.minutes;
    if (r.entry_date < p.firstDate) p.firstDate = r.entry_date;
    if (r.entry_date > p.lastDate) p.lastDate = r.entry_date;
    byProject.set(r.project_id, p);
  }
  return [...byProject.values()].sort((a, b) => a.name.localeCompare(b.name));
}

/** Minutes of tracked time billed on an invoice. */
export async function invoiceTimeMinutes(workspaceId: string, invoiceId: string): Promise<number> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('time_entries')
    .select('minutes')
    .eq('workspace_id', workspaceId)
    .eq('invoice_id', invoiceId)
    .limit(5000);
  return (data ?? []).reduce((s, r) => s + (r.minutes ?? 0), 0);
}

/** Billable minutes on a project split into billed and not yet billed. */
export async function projectBilling(
  workspaceId: string,
  projectId: string,
): Promise<{ billed: number; unbilled: number }> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('time_entries')
    .select('minutes, invoice_id')
    .eq('workspace_id', workspaceId)
    .eq('project_id', projectId)
    .eq('billable', true)
    .not('minutes', 'is', null)
    .limit(10000);
  let billed = 0;
  let unbilled = 0;
  for (const r of data ?? []) {
    if (r.invoice_id) billed += r.minutes;
    else unbilled += r.minutes;
  }
  return { billed, unbilled };
}
