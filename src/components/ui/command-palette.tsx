'use client';

import { Command } from 'cmdk';
import { Dialog } from 'radix-ui';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useEffect, type ReactNode } from 'react';

export interface PaletteCommand {
  id: string;
  label: string;
  group: string;
  href: string;
  icon?: ReactNode;
  keywords?: string[];
}

/** ⌘K / Ctrl+K palette that navigates between the pages that exist. */
export function CommandPalette({
  commands,
  open,
  onOpenChange,
}: {
  commands: PaletteCommand[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key.toLowerCase() === 'k' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        onOpenChange(!open);
      }
    }
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
    };
  }, [open, onOpenChange]);

  const groups = [...new Set(commands.map((c) => c.group))];
  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/60" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-[15vh] left-1/2 z-50 w-[calc(100%-2rem)] max-w-xl -translate-x-1/2 overflow-hidden rounded-lg border border-border-strong bg-panel-solid shadow-2xl"
        >
          <Dialog.Title className="sr-only">Command palette</Dialog.Title>
          <Command label="Command palette" loop>
            <div className="flex items-center gap-2 border-b border-border-subtle px-3">
              <Search className="size-4 text-fg-muted" aria-hidden />
              <Command.Input
                placeholder="Search pages and actions…"
                className="h-11 flex-1 bg-transparent text-base text-fg outline-none placeholder:text-fg-muted"
              />
            </div>
            <Command.List className="max-h-80 overflow-y-auto p-2">
              <Command.Empty className="px-2 py-6 text-center text-sm text-fg-muted">
                No results.
              </Command.Empty>
              {groups.map((group) => (
                <Command.Group
                  key={group}
                  heading={group}
                  className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:text-fg-muted"
                >
                  {commands
                    .filter((c) => c.group === group)
                    .map((c) => (
                      <Command.Item
                        key={c.id}
                        value={`${c.label} ${c.group}`}
                        keywords={c.keywords}
                        onSelect={() => {
                          onOpenChange(false);
                          router.push(c.href);
                        }}
                        className="flex cursor-default items-center gap-2 rounded-sm px-2 py-2 text-base text-fg data-[selected=true]:bg-selected [&_svg]:size-4 [&_svg]:text-fg-muted"
                      >
                        {c.icon}
                        {c.label}
                      </Command.Item>
                    ))}
                </Command.Group>
              ))}
            </Command.List>
          </Command>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
