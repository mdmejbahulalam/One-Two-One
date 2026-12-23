import { FileText } from 'lucide-react';
import type { Metadata } from 'next';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { requirePortal } from '@/features/portal/session';
import { formatBytes } from '@/lib/files/format';
import { createClient } from '@/lib/supabase/server';
import { FileRequestUpload } from '../file-request-upload';
import { uploadPortalFileAction } from '../scope-actions';

export const metadata: Metadata = { title: 'Files' };

/** Files shared with the client, and an upload area for theirs. */
export default async function PortalFiles({ params }: PageProps<'/portal/[ws]/files'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const supabase = await createClient();
  // RLS: only this client's client-visible, non-deleted files.
  const { data } = await supabase
    .from('files')
    .select('id, name, size_bytes, uploaded_by_kind, created_at')
    .eq('client_id', ctx.client.id)
    .order('created_at', { ascending: false })
    .limit(500);
  const files = data ?? [];
  return (
    <>
      <section aria-labelledby="upload-heading" className="flex flex-col gap-3">
        <h1 id="upload-heading" className="text-xl font-semibold">
          Files
        </h1>
        <p className="text-base text-fg-secondary">
          Send the team a file. Images and PDFs work best; the size limit is 25 MB.
        </p>
        <FileRequestUpload
          title="your file"
          success="Uploaded. The team can see it now."
          upload={uploadPortalFileAction.bind(null, ctx.workspace.slug)}
        />
      </section>
      <section aria-labelledby="shared-heading" className="flex flex-col gap-3">
        <h2 id="shared-heading" className="text-lg font-semibold">
          Shared files
        </h2>
        {files.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No files yet"
            description="Files you upload and files the team shares with you appear here."
          />
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                <a href={`/api/files/${f.id}`} className="min-w-0 flex-1 font-medium break-all">
                  {f.name}
                </a>
                <span className="text-sm text-fg-muted">
                  {formatBytes(f.size_bytes)} ·{' '}
                  {f.uploaded_by_kind === 'client' ? 'From you' : 'From the team'} ·{' '}
                  <RelativeTime value={f.created_at} timeZone={ctx.workspace.timezone} />
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
