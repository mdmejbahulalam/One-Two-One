'use client';

import { ErrorView } from '@/components/error-view';

/** Root error boundary. Server errors are reported by instrumentation (onRequestError). */
export default function Error({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <main id="main">
      <ErrorView error={error} retry={retry} home="/app" />
    </main>
  );
}
