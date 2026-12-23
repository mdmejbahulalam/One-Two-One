'use client';

import '@/styles/globals.css';

/** Last-resort boundary (root layout failed): renders its own html and body. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  const digest =
    typeof error === 'object' && error !== null && 'digest' in error ? String(error.digest) : null;
  return (
    <html lang="en">
      <body>
        <main
          id="main"
          role="alert"
          className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
        >
          <h1 className="text-xl font-semibold">Something went wrong</h1>
          <p className="text-base">Please try again in a moment.</p>
          {digest ? <p className="text-sm">Reference: {digest}</p> : null}
          <button
            type="button"
            className="rounded-md bg-accent px-4 py-2 text-white"
            onClick={() => {
              retry();
            }}
          >
            Try again
          </button>
        </main>
      </body>
    </html>
  );
}
