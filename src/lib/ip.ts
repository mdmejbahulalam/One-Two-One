/** First X-Forwarded-For hop, else X-Real-IP; only plausible IP literals are returned. */
export function parseClientIp(forwardedFor: string | null, realIp: string | null): string | null {
  const first = forwardedFor?.split(',')[0]?.trim();
  const ip = first || realIp?.trim() || null;
  if (!ip) return null;
  return /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : null;
}
