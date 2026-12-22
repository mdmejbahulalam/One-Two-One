import 'server-only';
import { notFound } from 'next/navigation';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import { readTemplateBody, type ProposalStatus, type TemplateBody } from '@/lib/validation/sales';

const UUID_RE = /^[0-9a-f-]{36}$/i;

export interface ProposalRow {
  id: string;
  number: string;
  title: string;
  status: ProposalStatus;
  subtotalMinor: number;
  currency: string;
  clientId: string;
  clientName: string;
  sentAt: string | null;
  validUntil: string | null;
  updatedAt: string;
}

/** Proposals visible to the caller (RLS: members see assigned clients), newest first. */
export async function listProposals(
  workspaceId: string,
  opts: { clientId?: string } = {},
): Promise<ProposalRow[]> {
  const supabase = await createClient();
  let q = supabase
    .from('proposals')
    .select(
      'id, number, title, status, subtotal_minor, currency, client_id, sent_at, valid_until, updated_at, client:clients!inner(name, deleted_at)',
    )
    .eq('workspace_id', workspaceId)
    .is('client.deleted_at', null)
    .order('updated_at', { ascending: false })
    .limit(500);
  if (opts.clientId) q = q.eq('client_id', opts.clientId);
  const { data } = await q;
  return (data ?? []).map((p) => ({
    id: p.id,
    number: p.number,
    title: p.title,
    status: p.status,
    subtotalMinor: p.subtotal_minor,
    currency: p.currency,
    clientId: p.client_id,
    clientName: p.client.name,
    sentAt: p.sent_at,
    validUntil: p.valid_until,
    updatedAt: p.updated_at,
  }));
}

export interface ProposalItem {
  id: string;
  kind: 'one_time' | 'recurring';
  interval: 'monthly' | 'quarterly' | 'yearly' | null;
  description: string;
  quantity: string;
  unitPriceMinor: number;
  amountMinor: number;
}

export interface ProposalDetail {
  id: string;
  number: string;
  title: string;
  status: ProposalStatus;
  clientId: string;
  clientName: string;
  currency: string;
  summary_md: string;
  scope_md: string;
  exclusions_md: string;
  timeline_md: string;
  terms_md: string;
  revisionLimit: number;
  validUntil: string | null;
  subtotalMinor: number;
  projectTemplateId: string | null;
  clientStatusOnAccept: 'onboarding' | 'active' | null;
  sentAt: string | null;
  viewedAt: string | null;
  acceptedAt: string | null;
  declinedAt: string | null;
  items: ProposalItem[];
  contract: { id: string; number: string; status: 'draft' | 'sent' | 'signed' | 'void' } | null;
}

/** One proposal with its lines and contract. Works for team and portal users (RLS decides). */
export const getProposal = cache(
  async (workspaceId: string, id: string): Promise<ProposalDetail> => {
    if (!UUID_RE.test(id)) notFound();
    const supabase = await createClient();
    const { data: p } = await supabase
      .from('proposals')
      .select(
        `id, number, title, status, client_id, currency, summary_md, scope_md, exclusions_md, timeline_md, terms_md,
         revision_limit, valid_until, subtotal_minor, project_template_id, client_status_on_accept,
         sent_at, viewed_at, accepted_at, declined_at,
         client:clients!inner(name, deleted_at),
         proposal_items(id, kind, interval, description, quantity, unit_price_minor, amount_minor, position, created_at),
         contracts(id, number, status, created_at)`,
      )
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .is('client.deleted_at', null)
      .maybeSingle();
    if (!p) notFound();
    const items = [...p.proposal_items]
      .sort((a, b) => a.position - b.position || a.created_at.localeCompare(b.created_at))
      .map((i) => ({
        id: i.id,
        kind: i.kind,
        interval: i.interval,
        description: i.description,
        quantity: String(i.quantity),
        unitPriceMinor: i.unit_price_minor,
        amountMinor: i.amount_minor,
      }));
    const contract = [...p.contracts].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    return {
      id: p.id,
      number: p.number,
      title: p.title,
      status: p.status,
      clientId: p.client_id,
      clientName: p.client.name,
      currency: p.currency,
      summary_md: p.summary_md,
      scope_md: p.scope_md,
      exclusions_md: p.exclusions_md,
      timeline_md: p.timeline_md,
      terms_md: p.terms_md,
      revisionLimit: p.revision_limit,
      validUntil: p.valid_until,
      subtotalMinor: p.subtotal_minor,
      projectTemplateId: p.project_template_id,
      clientStatusOnAccept: p.client_status_on_accept as 'onboarding' | 'active' | null,
      sentAt: p.sent_at,
      viewedAt: p.viewed_at,
      acceptedAt: p.accepted_at,
      declinedAt: p.declined_at,
      items,
      contract: contract
        ? { id: contract.id, number: contract.number, status: contract.status }
        : null,
    };
  },
);

export interface ProposalTemplate {
  id: string;
  name: string;
  body: TemplateBody;
}

export async function listProposalTemplates(workspaceId: string): Promise<ProposalTemplate[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from('proposal_templates')
    .select('id, name, body')
    .eq('workspace_id', workspaceId)
    .order('name');
  return (data ?? []).map((t) => ({ id: t.id, name: t.name, body: readTemplateBody(t.body) }));
}

export interface SnapshotItem {
  kind: 'one_time' | 'recurring';
  interval: 'monthly' | 'quarterly' | 'yearly' | null;
  description: string;
  quantity: number | string;
  unit_price_minor: number;
  amount_minor: number;
}

/** contracts.body_snapshot as written by app.proposal_snapshot(). */
export interface ContractSnapshot {
  proposal_number?: string;
  title: string;
  client?: { id: string; name: string };
  workspace?: { id: string; name: string };
  currency?: string;
  summary_md?: string;
  scope_md?: string;
  exclusions_md?: string;
  timeline_md?: string;
  terms_md?: string;
  revision_limit?: number;
  valid_until?: string | null;
  items?: SnapshotItem[];
  subtotal_minor?: number;
}

export interface SignatureRow {
  id: string;
  signer_kind: 'client' | 'agency';
  signer_name: string;
  signer_email: string;
  signed_at: string;
  ip: string | null;
  user_agent: string | null;
  consent_text: string;
  body_sha256: string;
}

export interface ContractDetail {
  id: string;
  number: string;
  status: 'draft' | 'sent' | 'signed' | 'void';
  clientId: string;
  clientName: string;
  proposalId: string | null;
  snapshot: ContractSnapshot;
  bodySha256: string;
  lockedAt: string | null;
  signedPdfFileId: string | null;
  createdAt: string;
  signatures: SignatureRow[];
}

export const getContract = cache(
  async (workspaceId: string, id: string): Promise<ContractDetail> => {
    if (!UUID_RE.test(id)) notFound();
    const supabase = await createClient();
    const { data: c } = await supabase
      .from('contracts')
      .select(
        `id, number, status, client_id, proposal_id, body_snapshot, body_sha256, locked_at, signed_pdf_file_id, created_at,
         client:clients!inner(name),
         signatures(id, signer_kind, signer_name, signer_email, signed_at, ip, user_agent, consent_text, body_sha256)`,
      )
      .eq('id', id)
      .eq('workspace_id', workspaceId)
      .maybeSingle();
    if (!c) notFound();
    return {
      id: c.id,
      number: c.number,
      status: c.status,
      clientId: c.client_id,
      clientName: c.client.name,
      proposalId: c.proposal_id,
      snapshot: c.body_snapshot as unknown as ContractSnapshot,
      bodySha256: c.body_sha256,
      lockedAt: c.locked_at,
      signedPdfFileId: c.signed_pdf_file_id,
      createdAt: c.created_at,
      signatures: [...c.signatures]
        .sort((a, b) => a.signed_at.localeCompare(b.signed_at))
        .map((s) => ({ ...s, ip: typeof s.ip === 'string' ? s.ip : null })),
    };
  },
);

export async function listContracts(workspaceId: string, clientId: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from('contracts')
    .select('id, number, status, created_at, locked_at, body_snapshot')
    .eq('workspace_id', workspaceId)
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });
  return (data ?? []).map((c) => ({
    id: c.id,
    number: c.number,
    status: c.status,
    title: (c.body_snapshot as { title?: string }).title ?? c.number,
    lockedAt: c.locked_at,
  }));
}
