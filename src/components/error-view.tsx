'use client';

import Link from 'next/link';
import { Button } from '@/components/ui/button';

/** Shared body for error boundaries: no message or stack is shown, only the digest id. */
export function ErrorView({
  error,
  retry,
  home,
}: {
  error: unknown;
  retry: () => void;
  home: string;
}) {
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : null;
  return (
    <div
      role="alert"
      className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 px-4 text-center"
    >
      <h1 className="text-xl font-semibold text-fg">Something went wrong</h1>
      <p className="max-w-md text-base text-fg-secondary">
        We could not load this page. Try again; if it keeps happening, contact support
        {digest ? ' and quote the reference below' : ''}.
      </p>
      {digest ? <p className="num text-sm text-fg-muted">Reference: {digest}</p> : null}
      <div className="flex gap-2">
        <Button variant="primary" onClick={retry}>
          Try again
        </Button>
        <Button asChild variant="secondary">
          <Link href={home}>Go home</Link>
        </Button>
      </div>
    </div>
  );
}
