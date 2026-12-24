import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import type { TaskPriority, TaskStatus } from '@/lib/projects/schedule';
import { createClient } from '@/lib/supabase/server';
import type { DeliverableStatus, ProjectStatus } from '@/lib/validation/delivery';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export interface ProjectRow {
  id: string;
  name: string;
  status: ProjectStatus;
  clientId: string;
  clientName: string;
  startDate: string | null;
  endDate: string | null;
  tasksTotal: number;
  tasksDone: number;
}

export async function listProjects(
  workspaceId: string,
  opts: { clientId?: string } = {},
): Promise<ProjectRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from('projects')
    .select(
      'id, name, status, client_id, start_date, end_date, client:clients!inner(name, deleted_at), tasks(status)',
    )
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .is('client.deleted_at', null)
    .order('created_at', { ascending: false })
    .limit(500);
  if (opts.clientId) q = q.eq('client_id', opts.clientId);
  const { data } = await q;
  return (data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    status: p.status,
    clientId: p.client_id,
    clientName: p.client.name,
    startDate: p.start_date,
    endDate: p.end_date,
    tasksTotal: p.tasks.length,
    tasksDone: p.tasks.filter((t) => t.status === 'done').length,
  }));
}

export interface TaskRow {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  assigneeId: string | null;
  dueDate: string | null;
  milestoneId: string | null;
  position: number;
  visibility: 'internal' | 'client';
}

export interface MilestoneRow {
  id: string;
  title: string;
  dueDate: string | null;
  visibility: 'internal' | 'client';
  position: number;
}

export interface DeliverableRow {
  id: string;
  title: string;
  description: string | null;
  status: DeliverableStatus;
  url: string | null;
  fileId: string | null;
  fileName: string | null;
  taskId: string | null;
  createdBy: string | null;
  qcBy: string | null;
  revisionsUsed: number;
  reviews: {
    decision: 'pass' | 'fail';
    notes: string | null;
    reviewerId: string;
    createdAt: string;
  }[];
}

export interface ProjectDetail {
  id: string;
  name: string;
  description: string | null;
  status: ProjectStatus;
  clientId: string;
  clientName: string;
  startDate: string | null;
  endDate: string | null;
  budgetMinor: number | null;
  hourlyRateMinor: number | null;
  currency: string;
  proposalId: string | null;
  milestones: MilestoneRow[];
  tasks: TaskRow[];
  deliverables: DeliverableRow[];
}

export const getProject = cache(async (workspaceId: string, id: string): Promise<ProjectDetail> => {
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const { data: p } = await supabase
    .from('projects')
    .select(
      `id, name, description, status, client_id, start_date, end_date, budget_minor, hourly_rate_minor, currency, proposal_id,
       client:clients!inner(name, deleted_at),
       milestones(id, title, due_date, visibility, position),
       tasks(id, title, status, priority, assignee_id, due_date, milestone_id, position, visibility),
       deliverables(id, title, description, status, url, file_id, task_id, created_by, qc_by, revisions_used, created_at,
         file:files(name), deliverable_reviews(decision, notes, reviewer_id, created_at))`,
    )
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('deleted_at', null)
    .is('client.deleted_at', null)
    .maybeSingle();
  if (!p) notFound();
  return {
    id: p.id,
    name: p.name,
    description: p.description,
    status: p.status,
    clientId: p.client_id,
    clientName: p.client.name,
    startDate: p.start_date,
    endDate: p.end_date,
    budgetMinor: p.budget_minor,
    hourlyRateMinor: p.hourly_rate_minor,
    currency: p.currency,
    proposalId: p.proposal_id,
    milestones: p.milestones
      .map((m) => ({
        id: m.id,
        title: m.title,
        dueDate: m.due_date,
        visibility: m.visibility,
        position: m.position,
      }))
      .sort((a, b) => a.position - b.position),
    tasks: p.tasks
      .map((t) => ({
        id: t.id,
        title: t.title,
        status: t.status,
        priority: t.priority,
        assigneeId: t.assignee_id,
        dueDate: t.due_date,
        milestoneId: t.milestone_id,
        position: t.position,
        visibility: t.visibility,
      }))
      .sort((a, b) => a.position - b.position),
    deliverables: [...p.deliverables]
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map((d) => ({
        id: d.id,
        title: d.title,
        description: d.description,
        status: d.status,
        url: d.url,
        fileId: d.file_id,
        fileName: d.file?.name ?? null,
        taskId: d.task_id,
        createdBy: d.created_by,
        qcBy: d.qc_by,
        revisionsUsed: d.revisions_used,
        reviews: [...d.deliverable_reviews]
          .sort((a, b) => b.created_at.localeCompare(a.created_at))
          .map((r) => ({
            decision: r.decision,
            notes: r.notes,
            reviewerId: r.reviewer_id,
            createdAt: r.created_at,
          })),
      })),
  };
});

export interface ChecklistItem {
  id: string;
  title: string;
  done: boolean;
}

export interface TaskDetail extends TaskRow {
  description: string | null;
  estimateMinutes: number | null;
  projectId: string;
  projectName: string;
  clientId: string;
  checklist: ChecklistItem[];
  comments: {
    id: string;
    body: string;
    visibility: 'internal' | 'client';
    authorId: string | null;
    createdAt: string;
  }[];
  attachments: { id: string; name: string; sizeBytes: number }[];
}

function readChecklist(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  return raw.flatMap((i: unknown) => {
    if (!i || typeof i !== 'object') return [];
    const o = i as Record<string, unknown>;
    return typeof o.id === 'string' && typeof o.title === 'string'
      ? [{ id: o.id, title: o.title, done: o.done === true }]
      : [];
  });
}

export const getTask = cache(async (workspaceId: string, id: string): Promise<TaskDetail> => {
  if (!UUID_RE.test(id)) notFound();
  const supabase = await createClient();
  const { data: t } = await supabase
    .from('tasks')
    .select(
      `id, title, description, status, priority, assignee_id, due_date, milestone_id, position, visibility, checklist,
       estimate_minutes, project_id, client_id, project:projects!inner(name, deleted_at),
       task_comments(id, body, visibility, author_id, created_at)`,
    )
    .eq('id', id)
    .eq('workspace_id', workspaceId)
    .is('project.deleted_at', null)
    .maybeSingle();
  if (!t) notFound();
  const { data: files } = await supabase
    .from('files')
    .select('id, name, size_bytes')
    .eq('task_id', t.id)
    .is('deleted_at', null)
    .order('created_at');
  return {
    id: t.id,
    title: t.title,
    description: t.description,
    status: t.status,
    priority: t.priority,
    assigneeId: t.assignee_id,
    dueDate: t.due_date,
    milestoneId: t.milestone_id,
    position: t.position,
    visibility: t.visibility,
    estimateMinutes: t.estimate_minutes,
    projectId: t.project_id,
    projectName: t.project.name,
    clientId: t.client_id,
    checklist: readChecklist(t.checklist),
    comments: [...t.task_comments]
      .sort((a, b) => a.created_at.localeCompare(b.created_at))
      .map((c) => ({
        id: c.id,
        body: c.body,
        visibility: c.visibility,
        authorId: c.author_id,
        createdAt: c.created_at,
      })),
    attachments: (files ?? []).map((f) => ({ id: f.id, name: f.name, sizeBytes: f.size_bytes })),
  };
});

export interface MyTask {
  id: string;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  dueDate: string | null;
  projectId: string;
  projectName: string;
  clientName: string;
}

/** Open tasks assigned to the user in this workspace (RLS also limits members to assigned clients). */
export async function listMyTasks(workspaceId: string, userId: string): Promise<MyTask[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('tasks')
    .select(
      'id, title, status, priority, due_date, project_id, project:projects!inner(name, deleted_at, client:clients!inner(name, deleted_at))',
    )
    .eq('workspace_id', workspaceId)
    .eq('assignee_id', userId)
    .neq('status', 'done')
    .is('project.deleted_at', null)
    .is('project.client.deleted_at', null)
    .order('due_date', { ascending: true, nullsFirst: false })
    .limit(500);
  return (data ?? []).map((t) => ({
    id: t.id,
    title: t.title,
    status: t.status,
    priority: t.priority,
    dueDate: t.due_date,
    projectId: t.project_id,
    projectName: t.project.name,
    clientName: t.project.client.name,
  }));
}

export interface ProjectTemplateRow {
  id: string;
  name: string;
  description: string | null;
  body: unknown;
}

export async function listProjectTemplates(workspaceId: string): Promise<ProjectTemplateRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('project_templates')
    .select('id, name, description, body')
    .eq('workspace_id', workspaceId)
    .order('name');
  return data ?? [];
}
