import { Download } from 'lucide-react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { ContractView } from '@/components/sales/contract-view';
import { SignForm } from '@/components/sales/sign-form';
import { StatusBadge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { requirePortal } from '@/features/portal/session';
import { getContract } from '@/features/sales/queries';
import { createClient } from '@/lib/supabase/server';
import { CONTRACT_STATUS_LABELS } from '@/lib/validation/sales';
import { signContractAction } from '../../sales-actions';

export const metadata: Metadata = { title: 'Contract' };

export default async function PortalContractPage({
  params,
}: PageProps<'/portal/[ws]/contracts/[id]'>) {
  const { ws, id } = await params;
  const ctx = await requirePortal(ws);
  const c = await getContract(ctx.workspace.id, id);
  const slug = ctx.workspace.slug;
  let consent: string | null = null;
  if (c.status === 'sent') {
    const supabase = await createClient();
    const { data } = await supabase.rpc('signing_consent_text', { p_contract: c.id });
    consent = data;
  }
  return (
    <>
      <header className="flex flex-col gap-2">
        <Link href={`/portal/${slug}`} className="text-sm">
          ← Back to your portal
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-xl font-semibold">{c.snapshot.title}</h1>
          <StatusBadge status={c.status} label={CONTRACT_STATUS_LABELS[c.status]} />
        </div>
        {c.signedPdfFileId ? (
          <div>
            <Button asChild>
              <a href={`/api/files/${c.signedPdfFileId}`} data-testid="signed-pdf-link">
                <Download aria-hidden /> Download signed PDF
              </a>
            </Button>
          </div>
        ) : null}
      </header>
      {consent ? (
        <section
          aria-labelledby="sign-heading"
          className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
        >
          <h2 id="sign-heading" className="text-lg font-semibold">
            Sign this contract
          </h2>
          <p className="text-base text-fg-secondary">
            Read the contract below. Your name, the time, your IP address and browser are recorded
            with your signature.
          </p>
          <SignForm
            consentText={consent}
            action={signContractAction.bind(null, slug, c.id)}
            submitLabel="Sign contract"
          />
        </section>
      ) : null}
      <ContractView contract={c} timeZone={ctx.workspace.timezone} />
    </>
  );
}
