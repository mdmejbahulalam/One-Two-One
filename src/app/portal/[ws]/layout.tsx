import { signOutAction } from '@/app/(auth)/actions';
import { PageTabs } from '@/components/shell/page-tabs';
import { Button } from '@/components/ui/button';
import { requirePortal } from '@/features/portal/session';
import { isHexColor, readableTextOn } from '@/lib/color';

/** Calm client portal shell: the agency's name and colour, a few plain sections. */
export default async function PortalLayout({ children, params }: LayoutProps<'/portal/[ws]'>) {
  const { ws } = await params;
  const ctx = await requirePortal(ws);
  const base = `/portal/${ctx.workspace.slug}`;
  const brand =
    ctx.workspace.brandColor && isHexColor(ctx.workspace.brandColor)
      ? ctx.workspace.brandColor
      : null;
  const tabs = [
    { label: 'Home', href: base },
    { label: 'Deliverables', href: `${base}/deliverables` },
    { label: 'Changes', href: `${base}/changes` },
    { label: 'Messages', href: `${base}/messages` },
    { label: 'Invoices', href: `${base}/invoices` },
    { label: 'Reports', href: `${base}/reports` },
    { label: 'Feedback', href: `${base}/feedback` },
    { label: 'Refer', href: `${base}/refer` },
    { label: 'Files', href: `${base}/files` },
    { label: 'Settings', href: `${base}/settings` },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-border-subtle">
        <div className="mx-auto flex max-w-3xl flex-col gap-3 px-4 pt-3">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span
                aria-hidden
                className="flex size-9 items-center justify-center rounded-lg bg-accent font-semibold text-white"
                style={
                  brand ? { background: brand, color: readableTextOn(brand).color } : undefined
                }
              >
                {ctx.workspace.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="flex flex-col">
                <span className="font-semibold">{ctx.workspace.name}</span>
                <span className="text-sm text-fg-secondary">Client portal · {ctx.client.name}</span>
              </div>
            </div>
            <form action={signOutAction}>
              <Button type="submit" size="sm" variant="ghost">
                Sign out
              </Button>
            </form>
          </div>
          <PageTabs label="Portal sections" tabs={tabs} />
        </div>
      </header>
      <main id="main" className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-8 px-4 py-8">
        {children}
      </main>
    </div>
  );
}
