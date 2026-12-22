import { ProposalDocument } from '@/components/sales/proposal-document';
import type { ContractDetail } from '@/features/sales/queries';
import { certificateRows } from '@/lib/contracts/evidence';

/** The frozen contract body plus the evidence for each signature. */
export function ContractView({
  contract,
  timeZone,
}: {
  contract: ContractDetail;
  timeZone: string;
}) {
  const s = contract.snapshot;
  return (
    <div className="flex flex-col gap-6">
      <div className="max-w-3xl rounded-lg border border-border-subtle bg-raised p-6">
        <ProposalDocument
          sections={s}
          revisionLimit={s.revision_limit ?? 0}
          currency={s.currency ?? 'USD'}
          items={s.items ?? []}
        />
        <p className="mt-6 text-sm break-all text-fg-muted">
          SHA-256 of this contract: <span className="num">{contract.bodySha256}</span>
        </p>
      </div>
      {contract.signatures.length ? (
        <section aria-labelledby="signatures-heading" className="flex max-w-3xl flex-col gap-3">
          <h2 id="signatures-heading" className="text-lg font-semibold">
            Signatures
          </h2>
          {contract.signatures.map((sig) => (
            <dl
              key={sig.id}
              className="grid gap-x-4 gap-y-1 rounded-lg border border-border-subtle p-4 text-base sm:grid-cols-[12rem_1fr]"
            >
              {certificateRows(sig, timeZone, contract.bodySha256).map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-fg-muted">{label}</dt>
                  <dd className="break-words">{value}</dd>
                </div>
              ))}
            </dl>
          ))}
        </section>
      ) : null}
    </div>
  );
}
