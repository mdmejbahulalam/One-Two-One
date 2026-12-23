import 'server-only';
import { log } from '@/lib/log';
// Service role: audit_logs is append-only and has no INSERT grant for users, so that
// nobody can forge entries. Team changes are audited by database triggers; this module
// records account events (sign-in, failed sign-in, sign-out, MFA changes) server-side.
import { createAdminClient } from '@/lib/supabase/admin';
import { clientIp, userAgent } from '@/lib/request';

export type AuditAction =
  | 'auth.sign_in'
  | 'auth.sign_in_failed'
  | 'auth.sign_out'
  | 'auth.mfa_enrolled'
  | 'auth.mfa_removed'
  | 'workspace.created'
  | 'workspace.settings_changed'
  | 'workspace.ownership_transferred';

export interface AuditEntry {
  action: AuditAction;
  actorId: string | null;
  workspaceId?: string | null;
  entityType?: string;
  entityId?: string | null;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
}

/** Writes an audit row. Never throws into the caller: an audit failure is logged instead. */
export async function audit(entry: AuditEntry): Promise<void> {
  try {
    const { error } = await createAdminClient()
      .from('audit_logs')
      .insert({
        action: entry.action,
        actor_id: entry.actorId,
        actor_kind: entry.actorId ? 'member' : 'system',
        workspace_id: entry.workspaceId ?? null,
        entity_type: entry.entityType ?? null,
        entity_id: entry.entityId ?? null,
        before: (entry.before ?? null) as never,
        after: (entry.after ?? null) as never,
        ip: await clientIp(),
        user_agent: await userAgent(),
      });
    if (error) log.error('audit.not_recorded', { action: entry.action, code: error.code });
  } catch (e) {
    log.error('audit.not_recorded', {
      action: entry.action,
      type: e instanceof Error ? e.name : 'unknown',
    });
  }
}
