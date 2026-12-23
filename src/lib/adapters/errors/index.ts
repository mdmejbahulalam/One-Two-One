import 'server-only';
import { serverEnv } from '@/lib/env';
import { log } from '@/lib/log';

export interface ErrorContext {
  /** Where it happened, e.g. "action", "cron:purge", "GET /app/[ws]/clients". */
  where: string;
  digest?: string;
}

interface Dsn {
  endpoint: string;
  key: string;
}

/** Parses https://<key>@<host>/<project> into Sentry's envelope endpoint. */
export function parseDsn(dsn: string): Dsn | null {
  try {
    const u = new URL(dsn);
    const project = u.pathname.replace(/^\//, '');
    if (!u.username || !project) return null;
    return { endpoint: `${u.protocol}//${u.host}/api/${project}/envelope/`, key: u.username };
  } catch {
    return null;
  }
}

/**
 * Error tracking adapter: always a structured log line; also Sentry when SENTRY_DSN is set
 * (plain envelope POST, no SDK). Only the error type, message and stack frames are sent:
 * no request bodies, cookies, user data or workspace content.
 */
export async function captureError(err: unknown, ctx: ErrorContext): Promise<void> {
  const name = err instanceof Error ? err.name : 'Error';
  const message = err instanceof Error ? err.message.slice(0, 300) : 'Non-error thrown';
  log.error('error.captured', { where: ctx.where, type: name, digest: ctx.digest });
  const dsnValue = serverEnv().SENTRY_DSN;
  const dsn = dsnValue ? parseDsn(dsnValue) : null;
  if (!dsn) return;
  const eventId = crypto.randomUUID().replace(/-/g, '');
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: 'node',
    level: 'error',
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV,
    tags: { where: ctx.where, ...(ctx.digest ? { digest: ctx.digest } : {}) },
    exception: {
      values: [
        {
          type: name,
          value: message,
          stacktrace: err instanceof Error && err.stack ? { frames: [] } : undefined,
        },
      ],
    },
    extra: {
      stack: err instanceof Error ? (err.stack ?? '').split('\n').slice(0, 20).join('\n') : '',
    },
  };
  const body = [
    JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() }),
    JSON.stringify({ type: 'event' }),
    JSON.stringify(event),
  ].join('\n');
  try {
    await fetch(dsn.endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/x-sentry-envelope',
        'x-sentry-auth': `Sentry sentry_version=7, sentry_key=${dsn.key}, sentry_client=one-two-one/1.0`,
      },
      body,
      signal: AbortSignal.timeout(3000),
    });
  } catch {
    log.warn('error.tracker_unreachable', { where: ctx.where });
  }
}
