'use client';

import { UploadCloud } from 'lucide-react';
import { useId, useRef, useState, type DragEvent } from 'react';
import { cn } from '@/lib/utils';

interface FileDropzoneProps {
  /** Comma-separated MIME types or extensions, as for <input accept>. */
  accept?: string;
  maxBytes: number;
  multiple?: boolean;
  disabled?: boolean;
  label?: string;
  hint?: string;
  name?: string;
  onFiles: (files: File[]) => void;
  /** Reported when a file is over the size limit or not an accepted type (client-side hint only; the server re-checks). */
  onReject?: (message: string) => void;
}

function formatBytes(n: number): string {
  if (n >= 1024 * 1024) return `${Math.round((n / 1024 / 1024) * 10) / 10} MB`;
  return `${Math.round(n / 1024)} KB`;
}

function accepts(file: File, accept?: string): boolean {
  if (!accept) return true;
  return accept
    .split(',')
    .map((a) => a.trim().toLowerCase())
    .some((a) =>
      a.startsWith('.')
        ? file.name.toLowerCase().endsWith(a)
        : a.endsWith('/*')
          ? file.type.startsWith(a.slice(0, -1))
          : file.type === a,
    );
}

/** Drag-and-drop or click-to-browse file picker; keyboard reachable via the native input. */
export function FileDropzone({
  accept,
  maxBytes,
  multiple,
  disabled,
  label = 'Drop a file here or browse',
  hint,
  name,
  onFiles,
  onReject,
}: FileDropzoneProps) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);

  function take(list: FileList | null) {
    if (!list) return;
    const files = Array.from(list);
    const ok: File[] = [];
    for (const f of files) {
      if (!accepts(f, accept)) onReject?.(`${f.name} is not an allowed file type.`);
      else if (f.size > maxBytes) onReject?.(`${f.name} is larger than ${formatBytes(maxBytes)}.`);
      else ok.push(f);
    }
    if (ok.length) onFiles(multiple ? ok : ok.slice(0, 1));
  }

  function onDrop(e: DragEvent) {
    e.preventDefault();
    setOver(false);
    if (!disabled) take(e.dataTransfer.files);
  }

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled) setOver(true);
      }}
      onDragLeave={() => {
        setOver(false);
      }}
      onDrop={onDrop}
      className={cn(
        'relative flex flex-col items-center gap-2 rounded-lg border border-dashed border-border-control px-6 py-8 text-center transition-colors focus-within:border-focus',
        over && 'border-accent bg-accent-soft/40',
        disabled && 'opacity-50',
      )}
    >
      <UploadCloud className="size-6 text-fg-muted" aria-hidden />
      <label htmlFor={id} className="cursor-pointer text-base text-fg">
        {label}
      </label>
      <p className="text-sm text-fg-muted">{hint ?? `Up to ${formatBytes(maxBytes)}`}</p>
      <input
        ref={input}
        id={id}
        name={name}
        type="file"
        accept={accept}
        multiple={multiple}
        disabled={disabled}
        className="absolute inset-0 cursor-pointer opacity-0"
        onChange={(e) => {
          take(e.target.files);
          e.target.value = '';
        }}
      />
    </div>
  );
}
