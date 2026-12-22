import { MarkdownView } from '@/components/markdown-view';
import { Money } from '@/components/ui/money';
import { proposalTotals } from '@/lib/proposals/totals';
import { INTERVAL_LABELS, SECTIONS, type SectionKey } from '@/lib/validation/sales';

export interface DocumentItem {
  kind: 'one_time' | 'recurring';
  interval: 'monthly' | 'quarterly' | 'yearly' | null;
  description: string;
  quantity: string | number;
  unit_price_minor: number;
  amount_minor: number;
}

/** Read-only proposal or contract body: sections, revision limit, fee table and totals. */
export function ProposalDocument({
  sections,
  revisionLimit,
  items,
  currency,
}: {
  sections: Partial<Record<SectionKey, string>>;
  revisionLimit: number;
  items: DocumentItem[];
  currency: string;
}) {
  const totals = proposalTotals(
    items.map((i) => ({
      kind: i.kind,
      interval: i.interval,
      quantity: String(i.quantity),
      unit_price_minor: i.unit_price_minor,
    })),
  );
  return (
    <article className="flex flex-col gap-6">
      {SECTIONS.map(({ key, label }) =>
        sections[key] ? (
          <section key={key} aria-labelledby={`doc-${key}`} className="flex flex-col gap-2">
            <h2 id={`doc-${key}`} className="text-lg font-semibold">
              {label}
            </h2>
            <MarkdownView source={sections[key]} />
          </section>
        ) : null,
      )}
      <section aria-labelledby="doc-revisions" className="flex flex-col gap-1">
        <h2 id="doc-revisions" className="text-lg font-semibold">
          Revisions
        </h2>
        <p className="text-base">Up to {revisionLimit} revision rounds per deliverable.</p>
      </section>
      <section aria-labelledby="doc-fees" className="flex flex-col gap-2">
        <h2 id="doc-fees" className="text-lg font-semibold">
          Fees
        </h2>
        <table className="w-full text-left text-base">
          <caption className="sr-only">Fee lines</caption>
          <thead className="text-sm text-fg-muted">
            <tr>
              <th scope="col" className="py-2 pr-2 font-medium">
                Description
              </th>
              <th scope="col" className="py-2 pr-2 text-right font-medium">
                Qty
              </th>
              <th scope="col" className="py-2 pr-2 text-right font-medium">
                Unit price
              </th>
              <th scope="col" className="py-2 text-right font-medium">
                Amount
              </th>
            </tr>
          </thead>
          <tbody>
            {items.map((i, n) => (
              <tr key={n} className="border-t border-border-subtle">
                <td className="py-2 pr-2">
                  {i.description}
                  {i.kind === 'recurring' && i.interval ? (
                    <span className="text-fg-muted"> ({INTERVAL_LABELS[i.interval]})</span>
                  ) : null}
                </td>
                <td className="num py-2 pr-2 text-right">{String(i.quantity)}</td>
                <td className="py-2 pr-2 text-right">
                  <Money amountMinor={i.unit_price_minor} currency={currency} />
                </td>
                <td className="py-2 text-right">
                  <Money amountMinor={i.amount_minor} currency={currency} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="ml-auto grid grid-cols-[auto_auto] gap-x-6 gap-y-1 text-base">
          {totals.oneTime > 0 ? (
            <>
              <dt className="text-fg-secondary">One-time</dt>
              <dd className="text-right">
                <Money amountMinor={totals.oneTime} currency={currency} />
              </dd>
            </>
          ) : null}
          {(Object.keys(totals.recurring) as (keyof typeof totals.recurring)[]).map((k) =>
            totals.recurring[k] > 0 ? (
              <div key={k} className="contents">
                <dt className="text-fg-secondary">Recurring {INTERVAL_LABELS[k]}</dt>
                <dd className="text-right">
                  <Money amountMinor={totals.recurring[k]} currency={currency} />
                </dd>
              </div>
            ) : null,
          )}
          <dt className="font-semibold">Total</dt>
          <dd className="text-right font-semibold" data-testid="proposal-total">
            <Money amountMinor={totals.subtotal} currency={currency} />
          </dd>
        </dl>
      </section>
    </article>
  );
}
