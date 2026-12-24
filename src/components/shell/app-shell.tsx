'use client';

import {
  CalendarClock,
  Handshake,
  Smile,
  FileText,
  CircleCheckBig,
  Receipt,
  FolderKanban,
  ListChecks,
  ClipboardList,
  Check,
  ChevronsUpDown,
  Home,
  KeyRound,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Search,
  Settings,
  Timer,
  TriangleAlert,
  Users,
} from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, useSyncExternalStore, type ReactNode } from 'react';
import { Avatar } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { CommandPalette, type PaletteCommand } from '@/components/ui/command-palette';
import { Sheet, SheetContent } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Tooltip, TooltipProvider } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import type { NavIcon, NavItem } from './nav';

const ICONS: Record<NavIcon, typeof Home> = {
  home: Home,
  clients: Users,
  proposals: FileText,
  projects: FolderKanban,
  approvals: CircleCheckBig,
  invoices: Receipt,
  tasks: ListChecks,
  time: Timer,
  warnings: TriangleAlert,
  renewals: CalendarClock,
  feedback: Smile,
  referrals: Handshake,
  onboarding: ClipboardList,
  settings: Settings,
};

interface ShellProps {
  workspace: { name: string; slug: string };
  workspaces: { name: string; slug: string }[];
  user: { name: string; email: string };
  /** Notification bell, rendered beside the account menu. */
  bell?: ReactNode;
  nav: NavItem[];
  commands: PaletteCommand[];
  signOut: () => Promise<void>;
  children: ReactNode;
}

const COLLAPSE_KEY = 'oto.sidebar.collapsed';
const COLLAPSE_EVENT = 'oto:sidebar';

function subscribeCollapsed(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(COLLAPSE_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(COLLAPSE_EVENT, onChange);
  };
}
const readCollapsed = () => window.localStorage.getItem(COLLAPSE_KEY) === '1';

function NavLinks({
  nav,
  collapsed,
  onNavigate,
}: {
  nav: NavItem[];
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  return (
    <ul className="flex flex-col gap-0.5">
      {nav.map((item) => {
        const Icon = ICONS[item.icon];
        const section = item.href.split('/').slice(0, 4).join('/');
        const active =
          pathname === item.href || pathname.startsWith(`${section}/`) || pathname === section;
        const link = (
          <Link
            href={item.href}
            onClick={onNavigate}
            aria-current={active ? 'page' : undefined}
            className={cn(
              'flex h-9 items-center gap-3 rounded-sm px-2.5 text-base text-fg-secondary no-underline hover:bg-hover hover:text-fg',
              active && 'bg-selected text-fg',
              collapsed && 'justify-center px-0',
            )}
          >
            <Icon className="size-4 shrink-0" aria-hidden />
            {collapsed ? <span className="sr-only">{item.label}</span> : item.label}
          </Link>
        );
        return (
          <li key={item.href}>
            {collapsed ? (
              <Tooltip content={item.label} side="right">
                {link}
              </Tooltip>
            ) : (
              link
            )}
          </li>
        );
      })}
    </ul>
  );
}

function WorkspaceSwitcher({
  workspace,
  workspaces,
  collapsed,
}: {
  workspace: ShellProps['workspace'];
  workspaces: ShellProps['workspaces'];
  collapsed: boolean;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-10 w-full items-center gap-2 rounded-sm px-2 text-left hover:bg-hover',
            collapsed && 'justify-center px-0',
          )}
        >
          <Avatar name={workspace.name} size="sm" className="rounded-sm" />
          <span className="sr-only">Workspace: </span>
          {collapsed ? (
            <span className="sr-only">{workspace.name}</span>
          ) : (
            <>
              <span className="flex-1 truncate text-base font-medium text-fg">
                {workspace.name}
              </span>
              <ChevronsUpDown className="size-4 text-fg-muted" aria-hidden />
            </>
          )}
          <span className="sr-only">. Switch workspace</span>
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Workspaces</DropdownMenuLabel>
        {workspaces.map((w) => (
          <DropdownMenuItem key={w.slug} asChild>
            <Link href={`/app/${w.slug}/dashboard`} className="no-underline">
              <span className="flex-1 truncate">{w.name}</span>
              {w.slug === workspace.slug ? <Check aria-label="Current" /> : null}
            </Link>
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/onboarding/workspace" className="no-underline">
            <Plus aria-hidden /> Create workspace
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Agency shell: collapsible sidebar (240px / 56px rail), top bar with ⌘K search and account menu. */
export function AppShell({
  workspace,
  workspaces,
  user,
  nav,
  commands,
  signOut,
  bell,
  children,
}: ShellProps) {
  const collapsed = useSyncExternalStore(subscribeCollapsed, readCollapsed, () => false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);

  function toggle() {
    window.localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    window.dispatchEvent(new Event(COLLAPSE_EVENT));
  }

  return (
    <TooltipProvider delayDuration={300}>
      <div className="flex min-h-dvh">
        <aside
          aria-label="Sidebar"
          className={cn(
            'sticky top-0 hidden h-dvh shrink-0 flex-col gap-4 border-r border-border-subtle bg-raised/70 p-2 transition-[width] duration-(--duration-base) md:flex',
            collapsed ? 'w-14' : 'w-60',
          )}
        >
          <WorkspaceSwitcher workspace={workspace} workspaces={workspaces} collapsed={collapsed} />
          <nav aria-label="Main" className="flex-1">
            <NavLinks nav={nav} collapsed={collapsed} />
          </nav>
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(!collapsed && 'justify-start')}
          >
            {collapsed ? (
              <PanelLeftOpen aria-hidden />
            ) : (
              <>
                <PanelLeftClose aria-hidden /> Collapse
              </>
            )}
          </Button>
        </aside>

        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetContent side="left" title={workspace.name} className="max-w-72 p-3">
            <nav aria-label="Main">
              <NavLinks
                nav={nav}
                collapsed={false}
                onNavigate={() => {
                  setMobileOpen(false);
                }}
              />
            </nav>
          </SheetContent>
        </Sheet>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-border-subtle bg-canvas/80 px-4 backdrop-blur">
            <Button
              variant="ghost"
              size="icon"
              className="md:hidden"
              aria-label="Open menu"
              onClick={() => {
                setMobileOpen(true);
              }}
            >
              <Menu aria-hidden />
            </Button>
            <button
              type="button"
              onClick={() => {
                setPaletteOpen(true);
              }}
              className="flex h-9 w-full max-w-sm items-center gap-2 rounded-sm border border-border-control bg-raised px-3 text-base text-fg-muted hover:border-border-strong"
            >
              <Search className="size-4" aria-hidden />
              <span className="flex-1 text-left">Search…</span>
              <kbd className="rounded-[4px] border border-border-strong px-1.5 font-mono text-xs">
                ⌘K
              </kbd>
            </button>
            <div className="ml-auto flex items-center gap-2">
              {bell}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button type="button" className="rounded-full">
                    <Avatar name={user.name} />
                    <span className="sr-only">Account: {user.name}</span>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel>
                    <span className="block truncate text-sm text-fg">{user.name}</span>
                    <span className="block truncate">{user.email}</span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild>
                    <Link
                      href={`/mfa?next=${encodeURIComponent(`/app/${workspace.slug}/dashboard`)}`}
                      className="no-underline"
                    >
                      <KeyRound aria-hidden /> Two-factor authentication
                    </Link>
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onSelect={() => {
                      void signOut();
                    }}
                  >
                    <LogOut aria-hidden /> Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main id="main" className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 md:px-8">
            {children}
          </main>
        </div>
      </div>
      <CommandPalette commands={commands} open={paletteOpen} onOpenChange={setPaletteOpen} />
    </TooltipProvider>
  );
}
