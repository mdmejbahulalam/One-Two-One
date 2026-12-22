'use client';

import { Checkbox as C, Switch as Sw } from 'radix-ui';
import { Check, Minus } from 'lucide-react';
import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export function Checkbox({ className, ...props }: ComponentProps<typeof C.Root>) {
  return (
    <C.Root
      className={cn(
        'peer grid size-4 shrink-0 place-items-center rounded-[4px] border border-border-control bg-raised disabled:opacity-50 data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent',
        className,
      )}
      {...props}
    >
      <C.Indicator className="text-white">
        {props.checked === 'indeterminate' ? (
          <Minus className="size-3" aria-hidden />
        ) : (
          <Check className="size-3" aria-hidden />
        )}
      </C.Indicator>
    </C.Root>
  );
}

export function Switch({ className, ...props }: ComponentProps<typeof Sw.Root>) {
  return (
    <Sw.Root
      className={cn(
        'inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-border-control bg-raised transition-colors disabled:opacity-50 data-[state=checked]:border-accent data-[state=checked]:bg-accent',
        className,
      )}
      {...props}
    >
      <Sw.Thumb className="block size-3.5 translate-x-0.5 rounded-full bg-fg transition-transform duration-(--duration-fast) data-[state=checked]:translate-x-[18px]" />
    </Sw.Root>
  );
}
