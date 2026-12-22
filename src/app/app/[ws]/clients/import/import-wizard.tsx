'use client';

import Link from 'next/link';
import Papa from 'papaparse';
import { useMemo, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { toast } from '@/components/ui/toast';
import {
  autoMap,
  IMPORT_FIELDS,
  toRpcRow,
  validateRows,
  type ColumnMapping,
} from '@/lib/csv/import';
import type { ActionResult } from '@/lib/errors';

const NONE = '_none';
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const PREVIEW_ROWS = 50;

type Summary = { created: number; skipped: { row: number; reason: string }[] };

interface Props {
  slug: string;
  currency: string;
  maxRows: number;
  importRows: (rows: ReturnType<typeof toRpcRow>[]) => Promise<ActionResult<Summary>>;
}

export function ImportWizard({ slug, currency, maxRows, importRows }: Props) {
  const [fileName, setFileName] = useState('');
  const [headers, setHeaders] = useState<string[]>([]);
  const [rows, setRows] = useState<string[][]>([]);
  const [mapping, setMapping] = useState<ColumnMapping | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pending, start] = useTransition();

  const result = useMemo(
    () => (mapping ? validateRows(rows, mapping, currency) : null),
    [rows, mapping, currency],
  );

  function reset() {
    setFileName('');
    setHeaders([]);
    setRows([]);
    setMapping(null);
    setError(null);
    setSummary(null);
  }

  function onFile(file: File | undefined) {
    reset();
    if (!file) return;
    if (file.size > MAX_FILE_BYTES) {
      setError('The file is larger than 5 MB.');
      return;
    }
    Papa.parse<string[]>(file, {
      skipEmptyLines: 'greedy',
      complete: (res) => {
        const [head, ...body] = res.data;
        if (!head || body.length === 0) {
          setError('The file needs a header row and at least one data row.');
          return;
        }
        if (body.length > maxRows) {
          setError(`The file has ${String(body.length)} rows. The limit is ${String(maxRows)}.`);
          return;
        }
        setFileName(file.name);
        setHeaders(head.map((h) => h.trim()));
        setRows(body);
        setMapping(autoMap(head));
      },
      error: () => {
        setError('We could not read this file. Save it as CSV (UTF-8) and try again.');
      },
    });
  }

  if (summary) {
    return (
      <section
        aria-labelledby="summary-heading"
        className="flex max-w-2xl flex-col gap-4"
        role="status"
      >
        <h2 id="summary-heading" className="text-lg font-semibold">
          Import finished
        </h2>
        <p data-testid="import-summary">
          Created {summary.created} {summary.created === 1 ? 'client' : 'clients'}. Skipped{' '}
          {summary.skipped.length + (result?.errors.length ?? 0)} rows.
        </p>
        {summary.skipped.length > 0 ? (
          <div>
            <h3 className="font-medium">Skipped as duplicates</h3>
            <ul className="text-sm text-fg-secondary">
              {summary.skipped.slice(0, 100).map((s) => (
                <li key={s.row}>
                  Row {s.row}: {s.reason}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
        <div className="flex gap-2">
          <Button asChild variant="primary">
            <Link href={`/app/${slug}/clients`}>View clients</Link>
          </Button>
          <Button onClick={reset}>Import another file</Button>
        </div>
      </section>
    );
  }

  const validRows = result?.valid ?? [];
  const mappingOptions = [
    { value: NONE, label: 'Do not import' },
    ...headers.map((h, i) => ({ value: String(i), label: h || `Column ${String(i + 1)}` })),
  ];

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="upload-heading" className="flex max-w-xl flex-col gap-3">
        <h2 id="upload-heading" className="text-lg font-semibold">
          1. Choose a file
        </h2>
        <Field label="CSV file" hint="UTF-8, comma separated, first row is the header.">
          <Input
            type="file"
            accept=".csv,text/csv"
            onChange={(e) => {
              onFile(e.target.files?.[0]);
            }}
          />
        </Field>
        {error ? (
          <p role="alert" className="text-base text-danger">
            {error}
          </p>
        ) : null}
        {fileName ? (
          <p className="text-base text-fg-secondary">
            {fileName}: {rows.length} rows
          </p>
        ) : null}
      </section>

      {mapping ? (
        <section aria-labelledby="mapping-heading" className="flex flex-col gap-3">
          <h2 id="mapping-heading" className="text-lg font-semibold">
            2. Match columns
          </h2>
          <div className="grid max-w-3xl gap-3 sm:grid-cols-3">
            {IMPORT_FIELDS.map((f) => (
              <Field key={f.key} label={`${f.label}${f.required ? ' (required)' : ''}`}>
                <Select
                  value={mapping[f.key] === null ? NONE : String(mapping[f.key])}
                  onValueChange={(v) => {
                    setMapping({
                      ...mapping,
                      [f.key]: v === NONE ? null : Number(v),
                    });
                  }}
                  options={mappingOptions}
                />
              </Field>
            ))}
          </div>
        </section>
      ) : null}

      {result ? (
        <section aria-labelledby="preview-heading" className="flex flex-col gap-3">
          <h2 id="preview-heading" className="text-lg font-semibold">
            3. Check and import
          </h2>
          <p data-testid="import-counts">
            {validRows.length} ready to import · {result.errors.length} with errors (not imported)
          </p>
          {result.errors.length > 0 ? (
            <div
              role="region"
              aria-label="Rows with errors"
              tabIndex={0}
              className="max-h-80 overflow-auto rounded-lg border border-border-subtle"
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">Rows with errors</caption>
                <thead className="sticky top-0 bg-raised">
                  <tr>
                    <th scope="col" className="p-2">
                      Row
                    </th>
                    <th scope="col" className="p-2">
                      Problems
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {result.errors.slice(0, 500).map((e) => (
                    <tr key={e.row} className="border-t border-border-subtle">
                      <td className="num p-2 align-top">{e.row}</td>
                      <td className="p-2">{e.messages.join('; ')}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {validRows.length > 0 ? (
            <div
              role="region"
              aria-label="First rows to import"
              tabIndex={0}
              className="max-h-80 overflow-auto rounded-lg border border-border-subtle"
            >
              <table className="w-full text-left text-sm">
                <caption className="sr-only">First rows to import</caption>
                <thead className="sticky top-0 bg-raised">
                  <tr>
                    <th scope="col" className="p-2">
                      Row
                    </th>
                    <th scope="col" className="p-2">
                      Client
                    </th>
                    <th scope="col" className="p-2">
                      Website
                    </th>
                    <th scope="col" className="p-2">
                      Status
                    </th>
                    <th scope="col" className="p-2">
                      Contact
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {validRows.slice(0, PREVIEW_ROWS).map((v) => (
                    <tr key={v.row} className="border-t border-border-subtle">
                      <td className="num p-2">{v.row}</td>
                      <td className="p-2">{v.data.name}</td>
                      <td className="p-2">{v.data.website ?? '—'}</td>
                      <td className="p-2">{v.data.status}</td>
                      <td className="p-2">
                        {[v.data.contact_name, v.data.contact_email].filter(Boolean).join(' · ') ||
                          '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          <div>
            <Button
              variant="primary"
              disabled={validRows.length === 0 || mapping?.name === null}
              loading={pending}
              onClick={() => {
                start(async () => {
                  const r = await importRows(validRows.map((v) => toRpcRow(v.data)));
                  if (r.ok) {
                    // The server numbers rows by position in the batch; show CSV row numbers.
                    setSummary({
                      created: r.data.created,
                      skipped: r.data.skipped.map((s) => ({
                        ...s,
                        row: validRows[s.row - 1]?.row ?? s.row,
                      })),
                    });
                  }
                  if (!r.ok) toast.error(r.error.message);
                });
              }}
            >
              Import {validRows.length} {validRows.length === 1 ? 'client' : 'clients'}
            </Button>
          </div>
        </section>
      ) : null}
    </div>
  );
}
