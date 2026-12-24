import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { signOutAction } from '@/app/(auth)/actions';
import { Button } from '@/components/ui/button';
import { mySuspensions } from '@/features/platform/session';
import { requireUser } from '@/lib/auth/session';

export const metadata: Metadata = { title: 'Workspace suspended' };

/** Shown to a workspace's team and clients while it is suspended. Others get a 404. */
export default async function SuspendedPage({ params }: PageProps<'/suspended/[ws]'>) {
  const { ws } = await params;
  await requireUser(`/suspended/${ws}`);
  const [s] = await mySuspensions(ws);
  if (!s) notFound();
  return (
    <main id="main" className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center gap-4 px-4">
      <h1 className="text-xl font-semibold">{s.name} is suspended</h1>
      <p className="text-base text-fg-secondary">
        This workspace is closed for now, so its pages and client portal are unavailable.
      </p>
      {s.reason ? (
        <p className="glass p-4 text-base">
          <span className="font-medium">Reason: </span>
          {s.reason}
        </p>
      ) : null}
      <p className="text-base text-fg-secondary">
        If you think this is a mistake, contact One Two One support. The workspace owner can reply
        to any billing email from us.
      </p>
      <form action={signOutAction}>
        <Button type="submit" variant="secondary">
          Sign out
        </Button>
      </form>
    </main>
  );
}
