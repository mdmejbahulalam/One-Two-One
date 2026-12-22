'use client';

import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';
import { controlClass } from './input';

/**
 * Date-only picker (YYYY-MM-DD). Uses the browser's native, accessible date control,
 * which gives keyboard entry and a localised calendar without shipping one.
 */
export function DatePicker({ className, ...props }: Omit<ComponentProps<'input'>, 'type'>) {
  return (
    <input
      type="date"
      className={cn(controlClass, 'h-9 [color-scheme:dark]', className)}
      {...props}
    />
  );
}
