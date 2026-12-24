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
}

const SELECT =
  'id, user_id, project_id, task_id, entry_date, started_at, minutes, note, billable, projects(name), clients(name), tasks(title)';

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
