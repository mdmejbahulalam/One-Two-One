import 'server-only';
import { createClient } from '@/lib/supabase/server';

export interface AttentionItem {
  key: string;
  kind: 'deliverable' | 'change' | 'proposal' | 'contract' | 'invoice' | 'file' | 'form';
  title: string;
  action: string;
  /** Null when there is no page yet (invoices: Phase 6); shown as plain text. */
  href: string | null;
}

export interface PortalProject {
  id: string;
  name: string;
  endDate: string | null;
  milestones: { id: string; title: string; due: string | null; done: boolean }[];
}

/**
 * Everything waiting for the client, newest kinds first. Every query runs with the portal
 * user's RLS client, so only this client's client-visible rows can appear.
 */
export async function getPortalHome(slug: string, clientId: string) {
  const supabase = await createClient();
  const base = `/portal/${slug}`;
  const [
    deliverables,
    changes,
    proposals,
    contracts,
    invoices,
    requests,
    forms,
    projects,
    activity,
  ] = await Promise.all([
    supabase
      .from('deliverables')
      .select('id, title')
      .eq('client_id', clientId)
      .eq('status', 'shared')
      .order('shared_at'),
    supabase
      .from('change_requests')
      .select('id, number, title')
      .eq('client_id', clientId)
      .eq('status', 'open')
      .eq('requested_by_kind', 'team')
      .order('created_at'),
    supabase
      .from('proposals')
      .select('id, title')
      .eq('client_id', clientId)
      .in('status', ['sent', 'viewed'])
      .order('sent_at'),
    supabase
      .from('contracts')
      .select('id, number, body_snapshot')
      .eq('client_id', clientId)
      .eq('status', 'sent')
      .order('created_at'),
    supabase
      .from('invoices')
      .select('id, number')
      .eq('client_id', clientId)
      .in('status', ['sent', 'partial', 'overdue'])
      .order('due_date'),
    supabase
      .from('file_requests')
      .select('id, title')
      .eq('client_id', clientId)
      .eq('status', 'open')
      .order('created_at'),
    supabase
      .from('form_responses')
      .select('id, form:intake_forms(name)')
      .eq('client_id', clientId)
      .eq('status', 'draft')
      .order('created_at'),
    supabase
      .from('projects')
      .select('id, name, end_date, milestones(id, title, due_date, completed_at, position)')
      .eq('client_id', clientId)
      .in('status', ['planned', 'active', 'on_hold'])
      .order('created_at'),
    supabase
      .from('activities')
      .select('id, subject, created_at')
      .eq('client_id', clientId)
      .order('created_at', { ascending: false })
      .limit(8),
  ]);

  const items: AttentionItem[] = [
    ...(deliverables.data ?? []).map((d) => ({
      key: `d-${d.id}`,
      kind: 'deliverable' as const,
      title: d.title,
      action: 'Review',
      href: `${base}/deliverables/${d.id}`,
    })),
    ...(changes.data ?? []).map((c) => ({
      key: `c-${c.id}`,
      kind: 'change' as const,
      title: `${c.number}: ${c.title}`,
      action: 'Decide',
      href: `${base}/changes#${c.id}`,
    })),
    ...(proposals.data ?? []).map((p) => ({
      key: `p-${p.id}`,
      kind: 'proposal' as const,
      title: p.title,
      action: 'Review proposal',
      href: `${base}/proposals/${p.id}`,
    })),
    ...(contracts.data ?? []).map((c) => ({
      key: `k-${c.id}`,
      kind: 'contract' as const,
      title: (c.body_snapshot as { title?: string }).title ?? c.number,
      action: 'Sign contract',
      href: `${base}/contracts/${c.id}`,
    })),
    ...(invoices.data ?? []).map((i) => ({
      key: `i-${i.id}`,
      kind: 'invoice' as const,
      title: `Invoice ${i.number}`,
      action: 'Unpaid',
      href: null,
    })),
    ...(requests.data ?? []).map((r) => ({
      key: `f-${r.id}`,
      kind: 'file' as const,
      title: r.title,
      action: 'Upload',
      href: `${base}#requests-heading`,
    })),
    ...(forms.data ?? []).map((r) => ({
      key: `r-${r.id}`,
      kind: 'form' as const,
      title: r.form.name,
      action: 'Fill in',
      href: `${base}/forms/${r.id}`,
    })),
  ];

  const portalProjects: PortalProject[] = (projects.data ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    endDate: p.end_date,
    milestones: [...p.milestones]
      .sort((a, b) => a.position - b.position)
      .map((m) => ({ id: m.id, title: m.title, due: m.due_date, done: m.completed_at !== null })),
  }));

  return { items, projects: portalProjects, activity: activity.data ?? [] };
}
