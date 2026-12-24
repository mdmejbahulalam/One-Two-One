import 'server-only';
import { STORAGE_BUCKET } from '@/config/files';
import {
  nextAttemptAt,
  renderOutboxEmail,
  type DigestItem,
} from '@/features/notifications/templates';
import { runExports } from '@/features/workspace/data-rights/export';
import { email } from '@/lib/adapters/email';
import { serverEnv } from '@/lib/env';
// Service role: cron jobs run without a user session (spec §5.2). Each job below either
// calls a service-role-only database function (which scopes by workspace itself) or, for
// the outbox worker, re-checks that every file and notification it reads belongs to the
// workspace of the email row being sent.
import { createAdminClient } from '@/lib/supabase/admin';

type Admin = ReturnType<typeof createAdminClient>;

export const JOB_NAMES = [
  'invoices-overdue',
  'invoices-recurring',
  'reminders',
  'email-outbox',
  'purge',
  'exports',
  'reports',
  'renewals',
] as const;
export type JobName = (typeof JOB_NAMES)[number];

const EMAIL_BATCH = 50;
const PDF_LINK_SECONDS = 7 * 24 * 3600;

async function rpcCount(p: PromiseLike<{ data: number | null; error: unknown }>): Promise<number> {
  const { data, error } = await p;
  if (error) throw error instanceof Error ? error : new Error(JSON.stringify(error));
  return data ?? 0;
}

async function sendOutbox(admin: Admin): Promise<number> {
  const env = serverEnv();
  const { data: rows, error } = await admin.rpc('job_claim_emails', { p_limit: EMAIL_BATCH });
  if (error) throw new Error(error.message);
  let sent = 0;
  for (const row of rows) {
    try {
      const data = row.data as Record<string, unknown>;
      let message = { subject: row.subject, html: row.html ?? '', text: row.text ?? '' };
      if (row.template) {
        let pdfUrl: string | null = null;
        const fileId = typeof data.pdf_file_id === 'string' ? data.pdf_file_id : null;
        if (fileId) {
          const { data: file } = await admin
            .from('files')
            .select('storage_path')
            .eq('id', fileId)
            .eq('workspace_id', row.workspace_id)
            .is('deleted_at', null)
            .maybeSingle();
          if (file) {
            const { data: signed } = await admin.storage
              .from(STORAGE_BUCKET)
              .createSignedUrl(file.storage_path, PDF_LINK_SECONDS, { download: true });
            pdfUrl = signed?.signedUrl ?? null;
          }
        }
        let digest: DigestItem[] | undefined;
        if (row.template === 'digest.daily' && typeof data.user_id === 'string') {
          const { data: items } = await admin
            .from('notifications')
            .select('title, link_path')
            .eq('user_id', data.user_id)
            .eq('workspace_id', row.workspace_id)
            .is('read_at', null)
            .gt('created_at', new Date(Date.now() - 86_400_000).toISOString())
            .order('created_at', { ascending: false })
            .limit(20);
          digest = (items ?? []).map((i) => ({ title: i.title, link: i.link_path }));
        }
        message = renderOutboxEmail(row, { appUrl: env.NEXT_PUBLIC_APP_URL, pdfUrl, digest });
      }
      const result = await email().send({
        to: row.to_email,
        ...message,
        tag: row.tag ?? row.template ?? undefined,
        idempotencyKey: row.idempotency_key,
      });
      await admin
        .from('email_outbox')
        .update({
          status: 'sent',
          sent_at: new Date().toISOString(),
          provider_message_id: result.id,
          last_error: null,
        })
        .eq('id', row.id);
      sent += 1;
    } catch (e) {
      // The message only, never the payload; after 5 attempts the row stays failed.
      await admin
        .from('email_outbox')
        .update({
          status: 'failed',
          last_error: (e instanceof Error ? e.message : 'send failed').slice(0, 500),
          next_attempt_at: nextAttemptAt(row.attempts).toISOString(),
        })
        .eq('id', row.id);
    }
  }
  return sent;
}

async function purge(admin: Admin): Promise<number> {
  const { data, error } = await admin.rpc('job_purge_deleted', { p_limit: 100 });
  if (error) throw new Error(error.message);
  const paths = data.map((r) => r.storage_path).filter(Boolean);
  for (let i = 0; i < paths.length; i += 100) {
    await admin.storage.from(STORAGE_BUCKET).remove(paths.slice(i, i + 100));
  }
  return paths.length;
}

/** Runs one job and records it in jobs_runs. Every job is idempotent and works in batches. */
export async function runJob(job: JobName): Promise<{ processed: number }> {
  const admin = createAdminClient();
  const { data: run } = await admin.from('jobs_runs').insert({ job }).select('id').single();
  try {
    let processed: number;
    switch (job) {
      case 'invoices-overdue':
        processed = await rpcCount(admin.rpc('job_mark_overdue_invoices'));
        break;
      case 'invoices-recurring':
        processed = await rpcCount(admin.rpc('job_generate_due_invoices', { p_limit: 200 }));
        break;
      case 'reminders':
        processed = await rpcCount(admin.rpc('job_queue_reminders'));
        break;
      case 'email-outbox':
        processed = await sendOutbox(admin);
        break;
      case 'purge':
        processed = await purge(admin);
        break;
      case 'exports':
        processed = await runExports();
        break;
      case 'reports':
        processed = await rpcCount(admin.rpc('job_draft_monthly_reports'));
        break;
      case 'renewals':
        processed = await rpcCount(admin.rpc('job_renewal_reminders'));
        break;
    }
    if (run) {
      await admin
        .from('jobs_runs')
        .update({ status: 'succeeded', processed, finished_at: new Date().toISOString() })
        .eq('id', run.id);
    }
    return { processed };
  } catch (e) {
    if (run) {
      await admin
        .from('jobs_runs')
        .update({
          status: 'failed',
          error: (e instanceof Error ? e.message : 'failed').slice(0, 1000),
          finished_at: new Date().toISOString(),
        })
        .eq('id', run.id);
    }
    throw e;
  }
}
