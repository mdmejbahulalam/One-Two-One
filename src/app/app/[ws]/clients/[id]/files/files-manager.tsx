'use client';

import { FileText, Trash2 } from 'lucide-react';
import { useActionState, useRef, useState, useTransition } from 'react';
import { FormMessage, SubmitButton } from '@/components/forms/form-status';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { Field } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { RelativeTime } from '@/components/ui/relative-time';
import { EmptyState } from '@/components/ui/states';
import { toast } from '@/components/ui/toast';
import { ALLOWED_FILE_TYPES } from '@/config/files';
import type { FormState } from '@/lib/actions';
import type { ActionResult } from '@/lib/errors';

export interface FileRow {
  id: string;
  name: string;
  size: number;
  visibility: 'internal' | 'client';
  createdAt: string;
  uploadedBy: string;
}

const ACCEPT = Object.values(ALLOWED_FILE_TYPES)
  .flat()
  .map((e) => `.${e}`)
  .join(',');

export function formatBytes(n: number): string {
  if (n < 1024) return `${String(n)} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(0)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export function FilesManager({
  timeZone,
  files,
  upload,
  remove,
}: {
  timeZone: string;
  files: FileRow[];
  upload: (prev: FormState, fd: FormData) => Promise<FormState>;
  remove: (fileId: string) => Promise<ActionResult<unknown>>;
}) {
  const form = useRef<HTMLFormElement>(null);
  const [shared, setShared] = useState(false);
  const [state, action] = useActionState(async (prev: FormState, fd: FormData) => {
    const r = await upload(prev, fd);
    if (r?.ok) {
      toast.success('File uploaded.');
      form.current?.reset();
    }
    return r;
  }, null);
  const [removing, setRemoving] = useState<FileRow | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
      <section aria-labelledby="files-heading" className="flex flex-col gap-4">
        <h2 id="files-heading" className="text-lg font-semibold">
          Files
        </h2>
        {files.length === 0 ? (
          <EmptyState
            icon={FileText}
            title="No files yet"
            description="Uploads from your team and the client show up here."
          />
        ) : (
          <ul className="divide-y divide-border-subtle rounded-lg border border-border-subtle">
            {files.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center gap-3 p-3">
                <div className="flex min-w-0 flex-1 flex-col">
                  <a href={`/api/files/${f.id}`} className="truncate font-medium">
                    {f.name}
                  </a>
                  <span className="text-sm text-fg-secondary">
                    {formatBytes(f.size)} · {f.uploadedBy} ·{' '}
                    <RelativeTime value={f.createdAt} timeZone={timeZone} />
                  </span>
                </div>
                <Badge tone={f.visibility === 'client' ? 'info' : 'neutral'}>
                  {f.visibility === 'client' ? 'Shared with client' : 'Team only'}
                </Badge>
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    setRemoving(f);
                  }}
                >
                  <Trash2 aria-hidden />
                  <span className="sr-only">Delete {f.name}</span>
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
      <section aria-labelledby="upload-heading" className="flex flex-col gap-3">
        <h2 id="upload-heading" className="text-lg font-semibold">
          Upload
        </h2>
        <form ref={form} action={action} className="flex flex-col gap-3">
          <FormMessage state={state} />
          <Field label="File" hint="PDF, images, Office, CSV, TXT or ZIP. Up to 25 MB.">
            <Input type="file" name="file" accept={ACCEPT} required />
          </Field>
          <div className="flex items-center gap-2">
            <Checkbox
              id="share-with-client"
              checked={shared}
              onCheckedChange={(v) => {
                setShared(v === true);
              }}
            />
            <label htmlFor="share-with-client" className="text-base">
              Share with the client in their portal
            </label>
            <input type="hidden" name="visibility" value={shared ? 'client' : 'internal'} />
          </div>
          <div>
            <SubmitButton>Upload file</SubmitButton>
          </div>
        </form>
      </section>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(o) => {
          if (!o) setRemoving(null);
        }}
        title={`Delete ${removing?.name ?? 'file'}?`}
        description="It is removed for your team and the client."
        confirmLabel="Delete file"
        destructive
        pending={pending}
        onConfirm={() => {
          const f = removing;
          setRemoving(null);
          if (!f) return;
          start(async () => {
            const r = await remove(f.id);
            if (r.ok) toast.success('File deleted.');
            else toast.error(r.error.message);
          });
        }}
      />
    </div>
  );
}
