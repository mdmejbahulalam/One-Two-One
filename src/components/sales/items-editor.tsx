'use client';

import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { formatMoney, toMinorUnits } from '@/lib/money';
import { lineAmount, proposalTotals } from '@/lib/proposals/totals';
import { INTERVAL_LABELS } from '@/lib/validation/sales';

export interface DraftItem {
  key: string;
  description: string;
  kind: 'one_time' | 'recurring';
  interval: 'monthly' | 'quarterly' | 'yearly' | null;
  quantity: string;
  unit_price: string;
  /** Invoice lines only: the approved change request this line bills. */
  change_request_id?: string | null;
}

export const newItem = (): DraftItem => ({
  key: crypto.randomUUID(),
  description: '',
  kind: 'one_time',
  interval: null,
  quantity: '1',
  unit_price: '',
});

/** Live preview of a line; null when the inputs do not parse yet. */
function preview(item: DraftItem, currency: string): number | null {
  try {
    return lineAmount(item.quantity, toMinorUnits(item.unit_price || '0', currency));
  } catch {
    return null;
  }
}

export function ItemsEditor({
  items,
  onChange,
  currency,
  errors,
  mode = 'proposal',
}: {
  items: DraftItem[];
  onChange: (items: DraftItem[]) => void;
  currency: string;
  errors?: Record<string, string[]>;
  /** Invoices bill each line once: no one-time/recurring choice. */
  mode?: 'proposal' | 'invoice';
}) {
  const invoice = mode === 'invoice';
  const [announce, setAnnounce] = useState('');
  const set = (key: string, patch: Partial<DraftItem>) => {
    onChange(items.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  };
  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to < 0 || to >= items.length) return;
    const next = [...items];
    const [it] = next.splice(index, 1);
    if (!it) return;
    next.splice(to, 0, it);
    setAnnounce(`"${it.description || 'Line'}" moved to position ${String(to + 1)}.`);
    onChange(next);
  };
  const lines = items.flatMap((i) => {
    const amount = preview(i, currency);
    if (amount === null) return [];
    try {
      return [
        {
          kind: i.kind,
          interval: i.interval,
          quantity: i.quantity,
          unit_price_minor: toMinorUnits(i.unit_price || '0', currency),
        },
      ];
    } catch {
      return [];
    }
  });
  const totals = proposalTotals(lines);

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-2 text-lg font-semibold">{invoice ? 'Lines' : 'Fees'}</legend>
      <p className="sr-only" aria-live="polite">
        {announce}
      </p>
      <ol className="flex flex-col gap-3" aria-label={invoice ? 'Invoice lines' : 'Fee lines'}>
        {items.map((it, n) => {
          const amount = preview(it, currency);
          const err = (field: string) => errors?.[`items.${String(n)}.${field}`];
          return (
            <li
              key={it.key}
              className={
                invoice
                  ? 'grid gap-2 rounded-md border border-border-subtle p-3 md:grid-cols-[1fr_6rem_8rem_auto] md:items-end'
                  : 'grid gap-2 rounded-md border border-border-subtle p-3 md:grid-cols-[1fr_9rem_9rem_6rem_8rem_auto] md:items-end'
              }
            >
              <Field label={`Line ${String(n + 1)} description`} errors={err('description')}>
                <Input
                  value={it.description}
                  maxLength={500}
                  onChange={(e) => {
                    set(it.key, { description: e.target.value });
                  }}
                />
              </Field>
              {invoice ? null : (
                <>
                  <Field label="Type">
                    <Select
                      value={it.kind}
                      options={[
                        { value: 'one_time', label: 'One-time' },
                        { value: 'recurring', label: 'Recurring' },
                      ]}
                      onValueChange={(v) => {
                        const kind = v === 'recurring' ? 'recurring' : 'one_time';
                        set(it.key, {
                          kind,
                          interval: kind === 'recurring' ? (it.interval ?? 'monthly') : null,
                        });
                      }}
                    />
                  </Field>
                  <Field label="Billed">
                    <Select
                      value={it.interval ?? 'once'}
                      disabled={it.kind !== 'recurring'}
                      options={
                        it.kind === 'recurring'
                          ? (Object.keys(INTERVAL_LABELS) as (keyof typeof INTERVAL_LABELS)[]).map(
                              (k) => ({
                                value: k,
                                label: INTERVAL_LABELS[k],
                              }),
                            )
                          : [{ value: 'once', label: 'Once' }]
                      }
                      onValueChange={(v) => {
                        if (v === 'monthly' || v === 'quarterly' || v === 'yearly')
                          set(it.key, { interval: v });
                      }}
                    />
                  </Field>
                </>
              )}
              <Field label="Qty" errors={err('quantity')}>
                <Input
                  inputMode="decimal"
                  value={it.quantity}
                  onChange={(e) => {
                    set(it.key, { quantity: e.target.value });
                  }}
                />
              </Field>
              <Field label={`Unit price (${currency})`} errors={err('unit_price')}>
                <Input
                  inputMode="decimal"
                  value={it.unit_price}
                  placeholder="0.00"
                  onChange={(e) => {
                    set(it.key, { unit_price: e.target.value });
                  }}
                />
              </Field>
              <div className="flex items-center gap-1">
                <span
                  className="num min-w-24 text-right text-base"
                  aria-label={`Line ${String(n + 1)} amount`}
                >
                  {amount === null ? '—' : formatMoney(amount, currency)}
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Move line ${String(n + 1)} up`}
                  disabled={n === 0}
                  onClick={() => {
                    move(n, -1);
                  }}
                >
                  <ArrowUp aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Move line ${String(n + 1)} down`}
                  disabled={n === items.length - 1}
                  onClick={() => {
                    move(n, 1);
                  }}
                >
                  <ArrowDown aria-hidden />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Remove line ${String(n + 1)}`}
                  onClick={() => {
                    onChange(items.filter((i) => i.key !== it.key));
                  }}
                >
                  <Trash2 aria-hidden />
                </Button>
              </div>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button
          type="button"
          onClick={() => {
            onChange([...items, newItem()]);
          }}
        >
          <Plus aria-hidden /> {invoice ? 'Add line' : 'Add fee line'}
        </Button>
        <p className="text-base" aria-live="polite">
          {invoice ? 'Subtotal' : 'Total'}{' '}
          <strong className="num">{formatMoney(totals.subtotal, currency)}</strong>
          {!invoice && totals.oneTime && totals.subtotal !== totals.oneTime ? (
            <span className="text-fg-secondary">
              {' '}
              ({formatMoney(totals.oneTime, currency)} one-time)
            </span>
          ) : null}
        </p>
      </div>
    </fieldset>
  );
}
