import 'server-only';
import { headers } from 'next/headers';
import { parseClientIp } from './ip';

/** Client IP for rate limits and audit. */
export async function clientIp(): Promise<string | null> {
  const h = await headers();
  return parseClientIp(h.get('x-forwarded-for'), h.get('x-real-ip'));
}

export async function userAgent(): Promise<string | null> {
  return (await headers()).get('user-agent')?.slice(0, 500) ?? null;
}
