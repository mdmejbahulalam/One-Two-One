'use client';

import { Command } from 'cmdk';
import { Check, ChevronsUpDown } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import { controlClass } from './input';
import type { SelectOption } from './select';

interface ComboboxProps {
  options: readonly SelectOption[];
  value: string | null;
  onChange: (value: string | null) => void;
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  id?: string;
  name?: string;
  className?: string;
  'aria-describedby'?: string;
  'aria-invalid'?: boolean;
}

/** Searchable single select (Popover + cmdk). */
export function Combobox({
  options,
  value,
  onChange,
  placeholder = 'Select…',
  searchPlaceholder = 'Search…',
  emptyText = 'No matches.',
  id,
  name,
  className,
  ...aria
}: ComboboxProps) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.value === value);
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        id={id}
        role="combobox"
        aria-expanded={open}
        {...aria}
        className={cn(
          controlClass,
          'flex h-9 items-center justify-between gap-2 text-left',
          !selected && 'text-fg-muted',
          className,
        )}
      >
        <span className="truncate">{selected?.label ?? placeholder}</span>
        <ChevronsUpDown className="size-4 shrink-0 text-fg-muted" aria-hidden />
      </Popover.Trigger>
      {name ? <input type="hidden" name={name} value={value ?? ''} /> : null}
      <Popover.Portal>
        <Popover.Content
          sideOffset={4}
          align="start"
          className="z-50 w-(--radix-popover-trigger-width) min-w-56 rounded-md border border-border-strong bg-panel-solid shadow-lg"
        >
          <Command className="flex flex-col">
            <Command.Input
              placeholder={searchPlaceholder}
              className="h-9 border-b border-border-subtle bg-transparent px-3 text-base text-fg outline-none placeholder:text-fg-muted"
            />
            <Command.List className="max-h-64 overflow-y-auto p-1">
              <Command.Empty className="px-2 py-3 text-sm text-fg-muted">{emptyText}</Command.Empty>
              {options.map((o) => (
                <Command.Item
                  key={o.value}
                  value={`${o.label} ${o.value}`}
                  disabled={o.disabled}
                  onSelect={() => {
                    onChange(o.value === value ? null : o.value);
                    setOpen(false);
                  }}
                  className="flex cursor-default items-center gap-2 rounded-sm px-2 py-1.5 text-base text-fg data-[disabled=true]:opacity-50 data-[selected=true]:bg-selected"
                >
                  <Check
                    className={cn('size-4', o.value === value ? 'opacity-100' : 'opacity-0')}
                    aria-hidden
                  />
                  {o.label}
                </Command.Item>
              ))}
            </Command.List>
          </Command>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
