import type { Metadata } from 'next';
import { getClientHub } from '@/features/clients/hub';
import { listMembers } from '@/features/workspace/members';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { deleteClientFileAction, uploadClientFileAction } from '../../actions';
import { FilesManager } from './files-manager';

export const metadata: Metadata = { title: 'Files' };

export default async function FilesPage({ params }: PageProps<'/app/[ws]/clients/[id]/files'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const client = await getClientHub(ctx.workspace.id, id);
  const supabase = await createClient();
  const [{ data: files }, members] = await Promise.all([
    supabase
      .from('files')
      .select(
        'id, name, size_bytes, mime_type, visibility, uploaded_by, uploaded_by_kind, created_at',
      )
      .eq('client_id', client.id)
      .is('deleted_at', null)
      .order('created_at', { ascending: false }),
    listMembers(ctx.workspace.id),
  ]);
  const name = new Map(members.map((m) => [m.id, m.name]));
  const slug = ctx.workspace.slug;
  return (
    <FilesManager
      timeZone={ctx.workspace.timezone}
      files={(files ?? []).map((f) => ({
        id: f.id,
        name: f.name,
        size: f.size_bytes,
        visibility: f.visibility,
        createdAt: f.created_at,
        uploadedBy:
          f.uploaded_by_kind === 'client' ? 'Client' : (name.get(f.uploaded_by ?? '') ?? 'Team'),
      }))}
      upload={uploadClientFileAction.bind(null, slug, client.id)}
      remove={deleteClientFileAction.bind(null, slug, client.id)}
    />
  );
}
