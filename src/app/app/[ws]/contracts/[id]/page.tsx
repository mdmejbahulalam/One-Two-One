import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContractView } from '@/components/sales/contract-view';
import { SignForm } from '@/components/sales/sign-form';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { getContract } from '@/features/sales/queries';
import { hasRole } from '@/lib/auth/roles';
import { requireWorkspace } from '@/lib/auth/session';
import { createClient } from '@/lib/supabase/server';
import { CONTRACT_STATUS_LABELS } from '@/lib/validation/sales';
import { countersignAction, regeneratePdfAction } from '../../proposals/actions';
import { RegeneratePdfButton } from './regenerate-pdf-button';

export const metadata: Metadata = { title: 'Contract' };

export default async function ContractPage({ params }: PageProps<'/app/[ws]/contracts/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requireWorkspace(ws);
  const c = await getContract(ctx.workspace.id, id);
  const slug = ctx.workspace.slug;
  const isAdmin = hasRole(ctx.role, ['owner', 'admin']);
  const countersigned = c.signatures.some((s) => s.signer_kind === 'agency');
  const canCountersign = isAdmin && c.status === 'signed' && !countersigned;
  let consent: string | null = null;
  if (canCountersign) {
    const supabase = await createClient();
    const { data } = await supabase.rpc('signing_consent_text', { p_contract: c.id });
    consent = data;
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-col gap-3">
        <Link href={`/app/${slug}/clients/${c.clientId}/proposals`} className="text-sm">
          ← {c.clientName}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{c.snapshot.title}</h1>
          <StatusBadge status={c.status} label={CONTRACT_STATUS_LABELS[c.status]} />
          <span className="num text-sm text-fg-muted">{c.number}</span>
        </div>
        <div className="flex flex-wrap gap-2">
          {c.proposalId ? (
            <Button asChild variant="ghost">
              <Link href={`/app/${slug}/proposals/${c.proposalId}`}>View proposal</Link>
            </Button>
          ) : null}
          {c.signedPdfFileId ? (
            <Button asChild>
              <a href={`/api/files/${c.signedPdfFileId}`} data-testid="signed-pdf-link">
                <Download aria-hidden /> Download signed PDF
              </a>
            </Button>
          ) : null}
          {isAdmin && c.status === 'signed' ? (
            <RegeneratePdfButton
              regenerate={regeneratePdfAction.bind(null, slug, c.id)}
              hasPdf={Boolean(c.signedPdfFileId)}
            />
          ) : null}
        </div>
        {c.status === 'sent' ? (
          <p className="text-base text-fg-secondary">
            Waiting for the client to sign in their portal.
          </p>
        ) : null}
      </header>
      {canCountersign && consent ? (
        <section
          aria-labelledby="countersign-heading"
          className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
        >
          <h2 id="countersign-heading" className="text-lg font-semibold">
            Countersign
          </h2>
          <p className="text-base text-fg-secondary">
            Optional. Adds your signature and a new signed PDF.
          </p>
          <SignForm
            consentText={consent}
            action={countersignAction.bind(null, slug, c.id)}
            submitLabel="Countersign"
          />
        </section>
      ) : null}
      <ContractView contract={c} timeZone={ctx.workspace.timezone} />
    </div>
  );
}
