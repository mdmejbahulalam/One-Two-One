import { NextResponse, type NextRequest } from 'next/server';
import { audit } from '@/lib/audit';
import { safeNextPath } from '@/lib/redirect';
import { createClient } from '@/lib/supabase/server';

/**
 * PKCE return URL for email links (sign-up confirmation, password reset). Exchanges the
 * one-time code for a session cookie. This is the one GET that changes state; it cannot
 * be a POST because email clients open links with GET, and the code is single-use and
 * bound to the verifier cookie set in this browser, so a forged link does nothing.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const code = url.searchParams.get('code');
  const next = safeNextPath(url.searchParams.get('next'));
  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      await audit({
        action: 'auth.sign_in',
        actorId: data.user.id,
        after: { method: 'email_link' },
      });
      return NextResponse.redirect(new URL(next, url.origin));
    }
  }
  return NextResponse.redirect(new URL('/login?error=link', url.origin));
}
