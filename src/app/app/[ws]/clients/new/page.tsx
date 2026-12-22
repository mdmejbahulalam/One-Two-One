import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClientAction } from '../actions';
import { ClientForm } from '../client-form';

export const metadata: Metadata = { title: 'New client' };

export default async function NewClientPage({ params }: PageProps<'/app/[ws]/clients/new'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  if (!hasRole(ctx.role, ['owner', 'admin'])) notFound();
  const slug = ctx.workspace.slug;
  return (
    <div className="flex flex-col gap-6">
      <header>
        <Link href={`/app/${slug}/clients`} className="text-sm">
          ← Clients
        </Link>
        <h1 className="text-xl font-semibold">New client</h1>
      </header>
      <ClientForm
        action={createClientAction.bind(null, slug)}
        currency={ctx.workspace.currency}
        submitLabel="Create client"
      />
    </div>
  );
}
