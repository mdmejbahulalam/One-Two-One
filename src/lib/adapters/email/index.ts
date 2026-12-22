import 'server-only';
import { serverEnv } from '@/lib/env';
import { ConsoleEmailAdapter } from './console';
import { ResendEmailAdapter } from './resend';
import type { EmailAdapter } from './types';

export type { EmailAdapter, EmailMessage } from './types';

let adapter: EmailAdapter | undefined;

/** The configured email adapter (EMAIL_PROVIDER=resend|console). */
export function email(): EmailAdapter {
  if (adapter) return adapter;
  const env = serverEnv();
  adapter =
    env.EMAIL_PROVIDER === 'resend' && env.RESEND_API_KEY
      ? new ResendEmailAdapter(env.RESEND_API_KEY, env.EMAIL_FROM)
      : new ConsoleEmailAdapter(env.EMAIL_CAPTURE_FILE);
  return adapter;
}
