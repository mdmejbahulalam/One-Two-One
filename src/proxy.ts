import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import { buildCsp, createNonce } from '@/lib/csp';
import { publicEnv } from '@/lib/env';

/** Paths that need a signed-in user. Everything else is public. */
const PROTECTED = [
  /^\/app(\/|$)/,
  /^\/admin(\/|$)/,
  /^\/suspended(\/|$)/,
  /^\/onboarding(\/|$)/,
  /^\/mfa(\/|$)/,
  /^\/portal(\/|$)/,
  /^\/reset-password\/update(\/|$)/,
];
/** Auth pages a signed-in user has no reason to see. */
const GUEST_ONLY = [/^\/login$/, /^\/signup$/];

/**
 * Runs before every page: sets a per-request nonce CSP, refreshes the Supabase session
 * cookie, and redirects signed-out users away from protected areas. This is an
 * optimistic check only; pages and actions verify the session and role again.
 */
export async function proxy(request: NextRequest) {
  const env = publicEnv();
  const nonce = createNonce();
  const csp = buildCsp({
    nonce,
    supabaseUrl: env.NEXT_PUBLIC_SUPABASE_URL,
    dev: process.env.NODE_ENV === 'development',
    https: env.NEXT_PUBLIC_APP_URL.startsWith('https://'),
  });

  const forward = () => {
    const headers = new Headers(request.headers);
    headers.set('x-nonce', nonce);
    headers.set('content-security-policy', csp);
    return NextResponse.next({ request: { headers } });
  };

  let response = forward();
  const supabase = createServerClient(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll(cookiesToSet, cacheHeaders) {
          for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
          response = forward();
          for (const { name, value, options } of cookiesToSet)
            response.cookies.set(name, value, options);
          for (const [key, value] of Object.entries(cacheHeaders)) response.headers.set(key, value);
        },
      },
    },
  );

  // Refreshes an expiring session and verifies the JWT. Do not run code between the
  // client creation and this call (see @supabase/ssr guidance).
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims.sub);
  const { pathname, search } = request.nextUrl;

  let redirectTo: URL | null = null;
  if (!signedIn && PROTECTED.some((p) => p.test(pathname))) {
    redirectTo = new URL('/login', request.url);
    redirectTo.searchParams.set('next', pathname + search);
  } else if (signedIn && GUEST_ONLY.some((p) => p.test(pathname))) {
    redirectTo = new URL('/app', request.url);
  }

  if (redirectTo) {
    const redirect = NextResponse.redirect(redirectTo);
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    redirect.headers.set('content-security-policy', csp);
    return redirect;
  }

  response.headers.set('content-security-policy', csp);
  return response;
}

export const config = {
  matcher: [
    {
      source:
        '/((?!api/|_next/static|_next/image|fonts/|favicon.ico|.*\\.(?:png|jpg|jpeg|gif|webp|svg|ico|woff2|txt)$).*)',
      missing: [
        { type: 'header', key: 'next-router-prefetch' },
        { type: 'header', key: 'purpose', value: 'prefetch' },
      ],
    },
  ],
};
