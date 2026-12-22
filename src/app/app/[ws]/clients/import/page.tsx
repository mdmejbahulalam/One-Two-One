import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { CSV_IMPORT_MAX_ROWS } from '@/config/limits';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { importClientsAction } from '../actions';
import { ImportWizard } from './import-wizard';

export const metadata: Metadata = { title: 'Import clients' };

export default async function ImportPage({ params }: PageProps<'/app/[ws]/clients/import'>) {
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
        <h1 className="text-xl font-semibold">Import clients</h1>
        <p className="text-base text-fg-secondary">
          Upload a CSV with a header row, up to {CSV_IMPORT_MAX_ROWS.toLocaleString('en')} rows.
          Rows whose website or contact email already exists are skipped.
        </p>
      </header>
      <ImportWizard
        slug={slug}
        currency={ctx.workspace.currency}
        maxRows={CSV_IMPORT_MAX_ROWS}
        importRows={importClientsAction.bind(null, slug)}
      />
    </div>
  );
}
