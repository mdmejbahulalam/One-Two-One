import type { Metadata } from 'next';
import Link from 'next/link';
import { SubmitButton } from '@/components/forms/form-status';
import { confirmLinkAction } from './actions';

export const metadata: Metadata = { title: 'Sign in', robots: { index: false } };

export default async function ConfirmPage({ searchParams }: PageProps<'/auth/confirm'>) {
  const sp = await searchParams;
  const one = (v: string | string[] | undefined) => (typeof v === 'string' ? v : '');
  const tokenHash = one(sp.token_hash);
  const failed = one(sp.error) === 'link' || !tokenHash;
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <p className="text-md font-semibold tracking-tight text-fg">One Two One</p>
      <main id="main" className="glass flex w-full max-w-sm flex-col gap-4 p-6">
        {failed ? (
          <>
            <h1 className="text-lg font-semibold">This link has expired</h1>
            <p className="text-base text-fg-secondary">
              Sign-in links work once and expire after an hour. Ask your agency to send a new one.
            </p>
            <Link href="/login" className="text-base">
              Go to sign in
            </Link>
          </>
        ) : (
          <form action={confirmLinkAction} className="flex flex-col gap-4">
            <h1 className="text-lg font-semibold">Open your client portal</h1>
            <p className="text-base text-fg-secondary">
              Continue to sign in. This link works once.
            </p>
            <input type="hidden" name="token_hash" value={tokenHash} />
            <input type="hidden" name="type" value="magiclink" />
            <input type="hidden" name="next" value={one(sp.next)} />
            <SubmitButton>Continue</SubmitButton>
          </form>
        )}
      </main>
    </div>
  );
}
