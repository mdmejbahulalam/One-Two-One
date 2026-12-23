import type { Instrumentation } from 'next';

/** Runs once when a server instance boots: fail fast on bad configuration. */
export async function register(): Promise<void> {
  if (process.env.NEXT_RUNTIME === 'nodejs') {
    const { serverEnv } = await import('@/lib/env');
    serverEnv();
  }
}

/** Server errors go to the error tracker (log line, plus Sentry when SENTRY_DSN is set). */
export const onRequestError: Instrumentation.onRequestError = async (err, request, context) => {
  if (process.env.NEXT_RUNTIME !== 'nodejs') return;
  const { captureError } = await import('@/lib/adapters/errors');
  const digest =
    typeof err === 'object' && err !== null && 'digest' in err ? String(err.digest) : undefined;
  await captureError(err, { where: `${request.method} ${context.routePath}`, digest });
};
