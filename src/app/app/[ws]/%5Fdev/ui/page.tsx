import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { requireWorkspace } from '@/lib/auth/session';
import { Gallery } from './gallery';

export const metadata: Metadata = { title: 'UI gallery', robots: { index: false } };

/** Component gallery for development. Not linked anywhere; 404 in production builds. */
export default async function UiGalleryPage({ params }: PageProps<'/app/[ws]/_dev/ui'>) {
  if (process.env.NODE_ENV === 'production') notFound();
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  return <Gallery timeZone={ctx.workspace.timezone} currency={ctx.workspace.currency} />;
}
