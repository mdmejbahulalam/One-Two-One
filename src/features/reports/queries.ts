import 'server-only';
import { notFound } from 'next/navigation';
import { parseReportData, type ReportData } from '@/lib/reports';
import { createClient } from '@/lib/supabase/server';

export interface ReportRow {
  id: string;
  title: string;
  periodStart: string;
  periodEnd: string;
  status: 'draft' | 'sent';
  sentAt: string | null;
  generatedAt: string;
}

export interface ReportDetail extends ReportRow {
  clientId: string;
  clientName: string;
  summary: string;
  data: ReportData;
}

const COLUMNS = 'id, title, period_start, period_end, status, sent_at, generated_at';

function toRow(r: {
  id: string;
  title: string;
  period_start: string;
  period_end: string;
  status: 'draft' | 'sent';
  sent_at: string | null;
  generated_at: string;
}): ReportRow {
  return {
    id: r.id,
    title: r.title,
    periodStart: r.period_start,
    periodEnd: r.period_end,
    status: r.status,
    sentAt: r.sent_at,
    generatedAt: r.generated_at,
  };
}

/** A client's reports, newest period first. RLS: team with access; portal sees sent only. */
export async function listClientReports(clientId: string): Promise<ReportRow[]> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('client_reports')
    .select(COLUMNS)
    .eq('client_id', clientId)
    .order('period_end', { ascending: false })
    .limit(200);
  if (error) throw error;
  return data.map(toRow);
}

/** One report in a workspace (and optionally for one client); 404 when RLS hides it. */
export async function getReport(
  workspaceId: string,
  reportId: string,
  clientId?: string,
): Promise<ReportDetail> {
  if (!/^[0-9a-f-]{36}$/i.test(reportId)) notFound();
  const supabase = await createClient();
  let query = supabase
    .from('client_reports')
    .select(`${COLUMNS}, client_id, summary, data, client:clients!inner(name)`)
    .eq('id', reportId)
    .eq('workspace_id', workspaceId);
  if (clientId) query = query.eq('client_id', clientId);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  if (!data) notFound();
  return {
    ...toRow(data),
    clientId: data.client_id,
    clientName: data.client.name,
    summary: data.summary,
    data: parseReportData(data.data),
  };
}
