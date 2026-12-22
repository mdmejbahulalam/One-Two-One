import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

export const controlClass =
  'w-full rounded-sm border border-border-control bg-raised px-3 text-base text-fg placeholder:text-fg-muted transition-colors hover:border-border-strong disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-danger-solid';

export function Input({ className, ...props }: ComponentProps<'input'>) {
  return <input className={cn(controlClass, 'h-9', className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<'textarea'>) {
  return <textarea className={cn(controlClass, 'min-h-20 py-2', className)} {...props} />;
}

export function Label({ className, ...props }: ComponentProps<'label'>) {
  return <label className={cn('text-sm font-medium text-fg', className)} {...props} />;
}
