/**
 * Validates a post-login `next` target. Only same-site absolute paths are allowed, so a
 * crafted link cannot send a user to another origin after sign-in (open redirect).
 */
export function safeNextPath(value: unknown, fallback = '/app'): string {
  if (typeof value !== 'string' || value.length === 0 || value.length > 512) return fallback;
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return fallback;
  if (/[\u0000-\u001f\\]/.test(value)) return fallback;
  try {
    const url = new URL(value, 'https://app.invalid');
    if (url.origin !== 'https://app.invalid') return fallback;
    return url.pathname + url.search + url.hash;
  } catch {
    return fallback;
  }
}
