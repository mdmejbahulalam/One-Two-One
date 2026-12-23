'use client';

import { useRouter } from 'next/navigation';
import { useState, useTransition } from 'react';
import { ItemsEditor, newItem, type DraftItem } from '@/components/sales/items-editor';
import { Button } from '@/components/ui/button';
import { DatePicker } from '@/components/ui/date-picker';
import { Field } from '@/components/ui/field';
import { Input, Textarea } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { addDaysToDate } from '@/lib/dates';
import type { ActionResult } from '@/lib/errors';
import { percentToBps, taxMinor } from '@/lib/invoices/rules';
import { formatMoney, toMinorUnits } from '@/lib/money';
import { lineAmount } from '@/lib/proposals/totals';
import { NET_DAYS_PRESETS } from '@/lib/validation/invoices';

export interface InvoiceEditorValues {
  issue_date: string;
  due_date: string;
  tax_rate: string;
  notes: string;
  items: Omit<DraftItem, 'key'>[];
}

export function InvoiceEditor({
  initial,
  currency,
  save,
}: {
  initial: InvoiceEditorValues;
  currency: string;
  save: (input: unknown) => Promise<ActionResult<null>>;
}) {
  const router = useRouter();
  const [values, setValues] = useState(initial);
  const [items, setItems] = useState<DraftItem[]>(() =>
    initial.items.length
      ? initial.items.map((i) => ({ ...i, key: crypto.randomUUID() }))
      : [newItem()],
  );
  const [result, setResult] = useState<ActionResult<null> | null>(null);
  const [pending, start] = useTransition();
  const errors = result && !result.ok ? result.error.fieldErrors : undefined;
  const set = <K extends keyof InvoiceEditorValues>(k: K, v: InvoiceEditorValues[K]) => {
    setValues((s) => ({ ...s, [k]: v }));
  };

  const subtotal = items.reduce((sum, i) => {
    try {
      return sum + lineAmount(i.quantity, toMinorUnits(i.unit_price || '0', currency));
    } catch {
      return sum;
    }
  }, 0);
  let tax: number | null = null;
  try {
    tax = taxMinor(subtotal, percentToBps(values.tax_rate || '0'));
  } catch {
    tax = null;
  }

  return (
    <form
      className="flex max-w-4xl flex-col gap-6"
      aria-label="Edit invoice"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await save({
            ...values,
            items: items
              .filter((i) => i.description.trim() || i.unit_price.trim())
              .map(({ description, quantity, unit_price, change_request_id }) => ({
                description,
                quantity,
                unit_price,
                change_request_id: change_request_id ?? null,
              })),
          });
          setResult(r);
          if (r.ok) {
            toast.success('Draft saved.');
            router.refresh();
          }
        });
      }}
    >
      {result && !result.ok && !errors ? (
        <p role="alert" className="text-base text-danger">
          {result.error.message}
        </p>
      ) : null}
      <div className="grid gap-4 md:grid-cols-3">
        <Field label="Issue date" errors={errors?.issue_date}>
          <DatePicker
            value={values.issue_date}
            onChange={(e) => {
              set('issue_date', e.target.value);
            }}
          />
        </Field>
        <Field label="Due date" errors={errors?.due_date}>
          <DatePicker
            value={values.due_date}
            onChange={(e) => {
              set('due_date', e.target.value);
            }}
          />
        </Field>
        <Field label="Tax rate (%)" hint="0 if you do not charge tax." errors={errors?.tax_rate}>
          <Input
            inputMode="decimal"
            value={values.tax_rate}
            onChange={(e) => {
              set('tax_rate', e.target.value);
            }}
          />
        </Field>
      </div>
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Payment terms">
        <span className="text-sm text-fg-secondary">Terms:</span>
        {NET_DAYS_PRESETS.map((d) => (
          <Button
            key={d}
            type="button"
            size="sm"
            variant="secondary"
            disabled={!values.issue_date}
            onClick={() => {
              set('due_date', addDaysToDate(values.issue_date, d));
            }}
          >
            Net {d}
          </Button>
        ))}
      </div>
      <ItemsEditor
        items={items}
        onChange={setItems}
        currency={currency}
        errors={errors}
        mode="invoice"
      />
      <dl className="ml-auto grid w-full max-w-xs grid-cols-2 gap-1 text-base" aria-label="Totals">
        <dt className="text-fg-secondary">Subtotal</dt>
        <dd className="num text-right">{formatMoney(subtotal, currency)}</dd>
        <dt className="text-fg-secondary">Tax</dt>
        <dd className="num text-right">{tax === null ? '—' : formatMoney(tax, currency)}</dd>
        <dt className="font-semibold">Total</dt>
        <dd className="num text-right font-semibold" data-testid="invoice-total">
          {tax === null ? '—' : formatMoney(subtotal + tax, currency)}
        </dd>
      </dl>
      <Field
        label="Notes for the client"
        hint="Payment details, thanks, references."
        errors={errors?.notes}
      >
        <Textarea
          rows={3}
          maxLength={5000}
          value={values.notes}
          onChange={(e) => {
            set('notes', e.target.value);
          }}
        />
      </Field>
      <div>
        <Button type="submit" variant="primary" loading={pending}>
          Save draft
        </Button>
      </div>
    </form>
  );
}
