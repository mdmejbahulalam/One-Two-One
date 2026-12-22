import type { Metadata } from 'next';
import Link from 'next/link';
import { signOutAction } from '@/app/(auth)/actions';
import { Button } from '@/components/ui/button';
import { ROLE_LABELS } from '@/lib/auth/roles';
import { getUser } from '@/lib/auth/session';
import { isInviteToken } from '@/lib/invitations/token';
import { createClient } from '@/lib/supabase/server';
import { AcceptForm } from './accept-form';

export const metadata: Metadata = { title: 'Invitation', referrer: 'no-referrer' };

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <p className="text-md font-semibold tracking-tight text-fg">One Two One</p>
      <main id="main" className="glass flex w-full max-w-sm flex-col gap-4 p-6">
        {children}
      </main>
    </div>
  );
}

function Unavailable({ reason }: { reason: string }) {
  return (
    <Shell>
      <h1 className="text-lg font-semibold text-fg">Invitation unavailable</h1>
      <p className="text-base text-fg-secondary">
        {reason} Ask the person who invited you to send a new one.
      </p>
    </Shell>
  );
}

export default async function InvitePage({ params }: PageProps<'/invite/[token]'>) {
  const { token } = await params;
  if (!isInviteToken(token)) return <Unavailable reason="This link is not valid." />;
  const supabase = await createClient();
  const { data } = await supabase.rpc('invitation_preview', { p_token: token });
  const invite = data?.[0];
  if (!invite) return <Unavailable reason="This link is not valid." />;
  if (invite.status === 'accepted')
    return <Unavailable reason="This invitation has already been used." />;
  if (invite.status === 'expired') return <Unavailable reason="This invitation has expired." />;
  if (invite.status === 'revoked') return <Unavailable reason="This invitation was withdrawn." />;

  const user = await getUser();
  const here = `/invite/${token}`;
  const intro = (
    <div className="flex flex-col gap-1">
      <h1 className="text-lg font-semibold text-fg">Join {invite.workspace_name}</h1>
      <p className="text-base text-fg-secondary">
        You have been invited as {ROLE_LABELS[invite.role].toLowerCase()} using {invite.email}.
      </p>
    </div>
  );

  if (!user) {
    return (
      <Shell>
        {intro}
        <Button asChild variant="primary">
          <Link href={`/signup?next=${encodeURIComponent(here)}`}>Create an account</Link>
        </Button>
        <Button asChild>
          <Link href={`/login?next=${encodeURIComponent(here)}`}>I already have an account</Link>
        </Button>
      </Shell>
    );
  }

  if (user.email?.toLowerCase() !== invite.email.toLowerCase()) {
    return (
      <Shell>
        {intro}
        <p role="alert" className="text-base text-warning">
          You are signed in with a different email. Sign out, then open this link again with{' '}
          {invite.email}.
        </p>
        <form action={signOutAction}>
          <Button type="submit" className="w-full">
            Sign out
          </Button>
        </form>
      </Shell>
    );
  }

  return (
    <Shell>
      {intro}
      <AcceptForm token={token} />
    </Shell>
  );
}
