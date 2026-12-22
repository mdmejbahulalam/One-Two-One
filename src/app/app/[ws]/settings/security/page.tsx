import type { Metadata } from 'next';
import Link from 'next/link';
import { requireWorkspace } from '@/lib/auth/session';
import { setRequireMfaAction } from '../actions';
import { RequireMfaToggle } from './require-mfa-toggle';

export const metadata: Metadata = { title: 'Security' };

export default async function SecurityPage({ params }: PageProps<'/app/[ws]/settings/security'>) {
  const { ws } = await params;
  const ctx = await requireWorkspace(ws);
  const mfaHref = `/mfa?next=${encodeURIComponent(`/app/${ctx.workspace.slug}/settings/security`)}`;
  return (
    <div className="flex max-w-xl flex-col gap-6">
      <section aria-labelledby="own-mfa" className="glass flex flex-col gap-3 p-6">
        <h2 id="own-mfa" className="text-md font-semibold text-fg">
          Your two-factor authentication
        </h2>
        <p className="text-base text-fg-secondary">
          {ctx.assurance.enrolled
            ? 'On. Sign-ins need a code from your authenticator app.'
            : 'Off. Add an authenticator app to protect your account.'}
        </p>
        <Link href={mfaHref} className="self-start text-base">
          {ctx.assurance.enrolled ? 'Manage two-factor' : 'Turn on two-factor'}
        </Link>
      </section>
      <section aria-labelledby="ws-mfa" className="glass flex flex-col gap-3 p-6">
        <h2 id="ws-mfa" className="text-md font-semibold text-fg">
          Require two-factor for everyone
        </h2>
        <p className="text-base text-fg-secondary">
          Members without two-factor will be asked to set it up before they can open this workspace.
        </p>
        {ctx.role === 'owner' ? (
          <RequireMfaToggle
            initial={ctx.workspace.require_mfa}
            action={setRequireMfaAction.bind(null, ctx.workspace.slug)}
          />
        ) : (
          <p className="text-sm text-fg-muted">
            {ctx.workspace.require_mfa ? 'Required.' : 'Not required.'} Only the owner can change
            this.
          </p>
        )}
      </section>
    </div>
  );
}
