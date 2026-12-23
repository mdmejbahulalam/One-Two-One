import 'server-only';
import { STORAGE_BUCKET } from '@/config/files';
import { EXPORT_LINK_TTL_HOURS } from '@/config/limits';
import { email } from '@/lib/adapters/email';
import { escapeHtml, layout } from '@/lib/email/templates';
import { serverEnv } from '@/lib/env';
// Service role: the export job runs without a user session (spec §5.2, data rights). Every
// query below filters by the export row's own workspace_id; nothing else is read.
import { createAdminClient } from '@/lib/supabase/admin';
import { createZip, toCsv, type ZipEntry } from '@/lib/zip';

type Admin = ReturnType<typeof createAdminClient>;

/**
 * Tables included in a workspace export (every tenant table except operational ones:
 * outbox, rate limits, job runs, cached usage and counters, export requests).
 */
export const EXPORT_TABLES = [
  'workspaces',
  'memberships',
  'invitations',
  'subscriptions',
  'clients',
  'contacts',
  'tags',
  'client_tags',
  'client_assignments',
  'activities',
  'internal_notes',
  'intake_forms',
  'intake_form_fields',
  'form_responses',
  'checklist_templates',
  'checklists',
  'checklist_items',
  'proposal_templates',
  'proposals',
  'proposal_items',
  'contracts',
  'signatures',
  'project_templates',
  'projects',
  'milestones',
  'tasks',
  'task_comments',
  'deliverables',
  'deliverable_reviews',
  'approvals',
  'change_requests',
  'change_request_events',
  'messages',
  'file_requests',
  'files',
  'portal_access',
  'invoices',
  'invoice_items',
  'invoice_schedules',
  'payments',
  'notifications',
  'notification_preferences',
  'audit_logs',
] as const;

const PAGE = 1000;

async function readAll(
  admin: Admin,
  table: string,
  ws: string,
): Promise<Record<string, unknown>[]> {
  const rows: Record<string, unknown>[] = [];
  const column = table === 'workspaces' ? 'id' : 'workspace_id';
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await admin
      .from(table as 'clients')
      .select('*')
      .eq(column, ws)
      .order('created_at')
      .range(from, from + PAGE - 1);
    if (error) throw new Error(`${table}: ${error.message}`);
    rows.push(...(data as Record<string, unknown>[]));
    if (data.length < PAGE) return rows;
  }
}

/** Builds the ZIP (CSV + JSON per table, files manifest, README) for one workspace. */
export async function buildWorkspaceArchive(admin: Admin, ws: string, now = new Date()) {
  const entries: ZipEntry[] = [];
  const counts: Record<string, number> = {};
  for (const table of EXPORT_TABLES) {
    const rows = await readAll(admin, table, ws);
    counts[table] = rows.length;
    entries.push({ name: `csv/${table}.csv`, data: toCsv(rows) });
    entries.push({ name: `json/${table}.json`, data: JSON.stringify(rows, null, 2) });
  }
  const files = await readAll(admin, 'files', ws);
  entries.push({
    name: 'files-manifest.csv',
    data: toCsv(
      files.map((f) => ({
        id: f.id,
        name: f.name,
        mime_type: f.mime_type,
        size_bytes: f.size_bytes,
        client_id: f.client_id,
        storage_path: f.storage_path,
        deleted_at: f.deleted_at,
      })),
    ),
  });
  entries.unshift({
    name: 'README.txt',
    data: `One Two One workspace export\r\nWorkspace: ${ws}\r\nCreated: ${now.toISOString()}\r\n\r\nEach table is included as CSV (csv/) and JSON (json/). File contents are not included; files-manifest.csv lists every stored file, which you can download from the app while the workspace exists.\r\n\r\nRows per table:\r\n${Object.entries(
      counts,
    )
      .map(([t, n]) => `${t}: ${String(n)}`)
      .join('\r\n')}\r\n`,
  });
  return createZip(entries, now);
}

/** Exports job: claims queued exports, uploads the archive and emails the requester. */
export async function runExports(limit = 2): Promise<number> {
  const admin = createAdminClient();
  const env = serverEnv();
  const { data: jobs, error } = await admin.rpc('job_claim_exports', { p_limit: limit });
  if (error) throw new Error(error.message);
  let done = 0;
  for (const job of jobs) {
    try {
      const zip = await buildWorkspaceArchive(admin, job.workspace_id);
      const path = `${job.workspace_id}/exports/${job.id}.zip`;
      const { error: upErr } = await admin.storage
        .from(STORAGE_BUCKET)
        .upload(path, zip, { contentType: 'application/zip', upsert: true });
      if (upErr) throw new Error(upErr.message);
      const expires = new Date(Date.now() + EXPORT_LINK_TTL_HOURS * 3600_000);
      await admin
        .from('data_exports')
        .update({
          status: 'ready',
          storage_path: path,
          size_bytes: zip.length,
          expires_at: expires.toISOString(),
          error: null,
        })
        .eq('id', job.id)
        .eq('workspace_id', job.workspace_id);
      const { data: ws } = await admin
        .from('workspaces')
        .select('name, slug')
        .eq('id', job.workspace_id)
        .single();
      const user = job.requested_by ? await admin.auth.admin.getUserById(job.requested_by) : null;
      const to = user?.data.user?.email;
      if (ws && to) {
        const link = `${env.NEXT_PUBLIC_APP_URL}/app/${ws.slug}/settings/data/exports/${job.id}`;
        await email().send({
          to,
          subject: `Your ${ws.name} export is ready`,
          text: `Your export of ${ws.name} is ready.\n\nDownload it (sign-in required, link valid for ${String(EXPORT_LINK_TTL_HOURS)} hours): ${link}`,
          html: layout(`<h1 style="font-size:18px;margin:0 0 12px">Your export is ready</h1>
<p>Your export of <strong>${escapeHtml(ws.name)}</strong> is ready.</p>
<p><a href="${escapeHtml(link)}" style="display:inline-block;background:#6e56cf;color:#fff;padding:10px 16px;border-radius:6px;text-decoration:none">Download export</a></p>
<p style="font-size:13px;color:#60646c">You need to sign in. The link works for ${String(EXPORT_LINK_TTL_HOURS)} hours.</p>`),
          tag: 'export.ready',
          idempotencyKey: `export-ready:${job.id}`,
        });
      }
      done += 1;
    } catch (e) {
      await admin
        .from('data_exports')
        .update({
          status: job.attempts >= 3 ? 'failed' : 'queued',
          error: (e instanceof Error ? e.message : 'export failed').slice(0, 500),
        })
        .eq('id', job.id);
    }
  }
  return done;
}

/** A 60-second signed URL for a ready export, after the caller's RLS read proved access. */
export async function exportDownloadUrl(
  exportId: string,
  workspaceId: string,
): Promise<string | null> {
  const admin = createAdminClient();
  const { data: row } = await admin
    .from('data_exports')
    .select('storage_path, expires_at, status')
    .eq('id', exportId)
    .eq('workspace_id', workspaceId)
    .maybeSingle();
  if (!row?.storage_path || row.status !== 'ready' || !row.expires_at) return null;
  if (new Date(row.expires_at) < new Date()) return null;
  const { data } = await admin.storage.from(STORAGE_BUCKET).createSignedUrl(row.storage_path, 60, {
    download: `workspace-export-${exportId.slice(0, 8)}.zip`,
  });
  return data?.signedUrl ?? null;
}
