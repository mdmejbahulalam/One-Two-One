import { signOutAction } from '@/app/(auth)/actions';
import { Button } from '@/components/ui/button';
import { requirePortal } from '@/features/portal/session';

/** Minimal client portal (Phase 3 slice: progress, intake, file requests). */
export default async function PortalLayout({ children, params }: LayoutProps<'/portal/[ws]'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-3 px-4 py-3">
          <div className="flex flex-col">
            <span className="font-semibold">{ctx.workspace.name}</span>
            <span className="text-sm text-fg-secondary">Client portal · {ctx.client.name}</span>
          </div>
          <form action={signOutAction}>
            <Button type="submit" size="sm" variant="ghost">
              Sign out
            </Button>
          </form>
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8">
        {children}
      </main>
    </div>
  );
}
