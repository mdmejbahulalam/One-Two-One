/**
 * Content-Security-Policy for every HTML response (§9). Scripts need the per-request
 * nonce ('strict-dynamic' lets Next's chunks load their children). Styles allow inline
 * because React/Radix position popovers with style attributes, which nonces cannot cover;
 * script execution, the real XSS risk, stays nonce-only.
 */
export function buildCsp(opts: {
  nonce: string;
  supabaseUrl: string;
  dev: boolean;
  https: boolean;
}): string {
  const supabase = new URL(opts.supabaseUrl).origin;
  // Realtime (notification bell) uses a websocket to the same Supabase host.
  const realtime = supabase.replace(/^http/, 'ws');
  const directives: [string, string[]][] = [
    ['default-src', ["'self'"]],
    [
      'script-src',
      [
        "'self'",
        `'nonce-${opts.nonce}'`,
        "'strict-dynamic'",
        ...(opts.dev ? ["'unsafe-eval'"] : []),
      ],
    ],
    ['style-src', ["'self'", "'unsafe-inline'"]],
    ['img-src', ["'self'", 'blob:', 'data:', supabase]],
    ['font-src', ["'self'"]],
    ['connect-src', ["'self'", supabase, realtime, ...(opts.dev ? ['ws:'] : [])]],
    // Inline PDF preview of a deliverable: a 5-minute signed storage URL.
    ['frame-src', [supabase]],
    ['object-src', ["'none'"]],
    ['base-uri', ["'self'"]],
    ['form-action', ["'self'"]],
    ['frame-ancestors', ["'none'"]],
  ];
  const policy = directives.map(([name, values]) => `${name} ${values.join(' ')}`);
  if (opts.https) policy.push('upgrade-insecure-requests');
  return policy.join('; ');
}

/** 128-bit random nonce, base64. */
export function createNonce(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return btoa(String.fromCharCode(...bytes));
}
