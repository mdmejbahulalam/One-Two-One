'use client';

import { useActionState, useState, useTransition } from 'react';
import { FormMessage, SubmitButton, fieldErrors } from '@/components/forms/form-status';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { FileDropzone } from '@/components/ui/file-dropzone';
import { Input } from '@/components/ui/input';
import type { FormState } from '@/lib/actions';
import { contrastRatio, isHexColor, readableTextOn } from '@/lib/color';

export function LogoForm({
  logoUrl,
  upload,
  remove,
}: {
  logoUrl: string | null;
  upload: (prev: FormState, fd: FormData) => Promise<FormState>;
  remove: (prev: FormState) => Promise<FormState>;
}) {
  const [state, setState] = useState<FormState>(null);
  const [rejected, setRejected] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <div className="flex flex-col gap-4">
      {rejected ? (
        <p role="alert" className="text-base text-danger">
          {rejected}
        </p>
      ) : (
        <FormMessage state={state} success="Logo updated." />
      )}
      {logoUrl ? (
        <div className="flex items-center gap-4">
          {/* eslint-disable-next-line @next/next/no-img-element -- short-lived signed URL from private storage */}
          <img
            src={logoUrl}
            alt="Current logo"
            className="h-16 max-w-48 rounded-md bg-white/90 object-contain p-2"
          />
          <Button
            variant="ghost"
            size="sm"
            loading={pending}
            onClick={() => {
              start(async () => {
                setState(await remove(null));
              });
            }}
          >
            Remove logo
          </Button>
        </div>
      ) : null}
      <FileDropzone
        accept="image/png,image/webp,image/svg+xml"
        maxBytes={1024 * 1024}
        label={logoUrl ? 'Drop a new logo or browse' : 'Drop your logo or browse'}
        hint="PNG, WebP or SVG, up to 1 MB."
        disabled={pending}
        onReject={setRejected}
        onFiles={(files) => {
          setRejected(null);
          const file = files[0];
          if (!file) return;
          const fd = new FormData();
          fd.set('logo', file);
          start(async () => {
            setState(await upload(null, fd));
          });
        }}
      />
    </div>
  );
}

export function BrandColorForm({
  initial,
  action,
}: {
  initial: string;
  action: (prev: FormState, fd: FormData) => Promise<FormState>;
}) {
  const [state, formAction] = useActionState(action, null);
  const [value, setValue] = useState(initial);
  const valid = isHexColor(value);
  const text = valid ? readableTextOn(value) : null;
  return (
    <form action={formAction} className="flex flex-col gap-4" noValidate>
      <FormMessage state={state} success="Brand colour saved." />
      <Field
        label="Hex colour"
        hint="Used for buttons and accents on client-facing pages. Leave empty for the default."
        errors={fieldErrors(state, 'brandColor')}
      >
        <Input
          name="brandColor"
          value={value}
          onChange={(e) => {
            setValue(e.target.value.trim());
          }}
          placeholder="#6E56CF"
          maxLength={7}
          spellCheck={false}
          className="font-mono"
        />
      </Field>
      <div className="flex items-center gap-3">
        <input
          type="color"
          aria-label="Pick a colour"
          value={valid ? value : '#6e56cf'}
          onChange={(e) => {
            setValue(e.target.value);
          }}
          className="h-9 w-12 cursor-pointer rounded-sm border border-border-control bg-raised"
        />
        {valid && text ? (
          <span
            className="inline-flex h-9 items-center rounded-sm px-4 text-base font-medium"
            style={{ background: value, color: text.color }}
          >
            Approve
          </span>
        ) : null}
      </div>
      {valid && text ? (
        <p className="text-sm text-fg-secondary" aria-live="polite">
          Buttons will use {text.color === '#ffffff' ? 'white' : 'black'} text (contrast{' '}
          {text.ratio.toFixed(1)}:1). White: {contrastRatio(value, '#ffffff').toFixed(1)}:1, black:{' '}
          {contrastRatio(value, '#000000').toFixed(1)}:1.
        </p>
      ) : null}
      <SubmitButton className="self-start">Save colour</SubmitButton>
    </form>
  );
}
