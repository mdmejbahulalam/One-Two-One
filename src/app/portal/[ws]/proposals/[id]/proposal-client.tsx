'use client';

import { useEffect, useState, useTransition } from 'react';
import { Button } from '@/components/ui/button';
import type { ActionResult } from '@/lib/errors';

/** Records the first view with a POST after the page renders. */
export function MarkViewed({ mark }: { mark: () => Promise<ActionResult<null>> }) {
  useEffect(() => {
    void mark();
  }, [mark]);
  return null;
}

export function AcceptProposal({ accept }: { accept: () => Promise<ActionResult<never>> }) {
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <section
      aria-labelledby="accept-heading"
      className="flex flex-col gap-3 rounded-lg border border-border-subtle p-4"
    >
      <h2 id="accept-heading" className="text-lg font-semibold">
        Ready to go ahead?
      </h2>
      <p className="text-base text-fg-secondary">
        Accepting turns this proposal into a contract with exactly this content. You sign it on the
        next page.
      </p>
      {error ? (
        <p role="alert" className="text-base text-danger">
          {error}
        </p>
      ) : null}
      <div>
        <Button
          variant="primary"
          loading={pending}
          onClick={() => {
            setError(null);
            start(async () => {
              const r = await accept();
              if (!r.ok) setError(r.error.message);
            });
          }}
        >
          Accept proposal
        </Button>
      </div>
    </section>
  );
}
