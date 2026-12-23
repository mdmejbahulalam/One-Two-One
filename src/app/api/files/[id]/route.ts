import { NextResponse } from 'next/server';
import { SIGNED_URL_TTL_SECONDS, STORAGE_BUCKET } from '@/config/files';
import { createClient } from '@/lib/supabase/server';

/**
 * File download (spec §9): the only way to read a stored file. The files row is read with
 * the caller's RLS client (team with access to the client, or that client's portal users
 * for client-visible files), then a 5-minute signed URL is issued and the browser is
 * redirected to it. Read-only GET. `?inline=1` omits the attachment disposition so images
 * and PDFs can be previewed in the page (Phase 5 deliverable review).
 */
export async function GET(request: Request, { params }: RouteContext<'/api/files/[id]'>) {
  const { id } = await params;
  const notFound = () => new NextResponse('Not found', { status: 404 });
  if (!/^[0-9a-f-]{36}$/i.test(id)) return notFound();
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return new NextResponse('Sign in to download files.', { status: 401 });
  const { data: file } = await supabase
    .from('files')
    .select('storage_path, name')
    .eq('id', id)
    .is('deleted_at', null)
    .maybeSingle();
  if (!file) return notFound();
  const { data, error } = await supabase.storage
    .from(STORAGE_BUCKET)
    .createSignedUrl(
      file.storage_path,
      SIGNED_URL_TTL_SECONDS,
      new URL(request.url).searchParams.get('inline') === '1' ? {} : { download: file.name },
    );
  if (error) return notFound();
  const res = NextResponse.redirect(data.signedUrl, 303);
  res.headers.set('cache-control', 'private, no-store');
  return res;
}
