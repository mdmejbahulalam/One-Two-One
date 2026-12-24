import 'server-only';
import { cache } from 'react';
import { createClient } from '@/lib/supabase/server';
import {
  isWarningKind,
  WARNING_DEFAULTS,
  type WarningKind,
  type WarningSettings,
} from '@/lib/warnings';

export interface Warning {
  kind: WarningKind;
  severity: 'warning' | 'danger';
  clientId: string;
  clientName: string;
  subjectId: string;
  title: string;
  detail: string;
  /** Relative to /app/<slug>. */
  linkPath: string;
  since: string;
}

/** Open warnings the caller may see (RLS applies inside the function). */
export const listWarnings = cache(
  async (workspaceId: string, clientId?: string): Promise<Warning[]> => {
    const supabase = await createClient();
    const { data, error } = await supabase.rpc('client_warnings', {
      p_ws: workspaceId,
      ...(clientId ? { p_client: clientId } : {}),
    });
    if (error) throw error;
    return data
      .filter((r) => isWarningKind(r.kind))
      .map((r) => ({
        kind: r.kind as WarningKind,
        severity: r.severity === 'danger' ? 'danger' : 'warning',
        clientId: r.client_id,
        clientName: r.client_name,
        subjectId: r.subject_id,
        title: r.title,
        detail: r.detail,
        linkPath: r.link_path,
        since: r.since,
      }));
  },
);

export async function getWarningSettings(workspaceId: string): Promise<WarningSettings> {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from('warning_settings')
    .select(
      'late_payment_days, client_reply_days, team_reply_days, scope_requests, scope_budget_pct',
    )
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (error) throw error;
  return data ?? { ...WARNING_DEFAULTS };
}
