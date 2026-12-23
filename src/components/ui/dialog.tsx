'use client';

import { Dialog as D } from 'radix-ui';
import { X } from 'lucide-react';
import { useRef, type ComponentProps, type ReactNode } from 'react';
import { cn } from '@/lib/utils';

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

const overlay = 'fixed inset-0 z-50 bg-black/60';

export function DialogContent({
  title,
  description,
  children,
  className,
  onOpenAutoFocus,
  onCloseAutoFocus,
  ...props
}: ComponentProps<typeof D.Content> & { title: ReactNode; description?: ReactNode }) {
  // Dialogs opened from state (no Radix Trigger) would drop focus on close; return it to
  // whatever had focus when the dialog opened (WCAG 2.4.3).
  const opener = useRef<HTMLElement | null>(null);
  return (
    <D.Portal>
      <D.Overlay className={overlay} />
      <D.Content
        className={cn(
          'glass fixed top-1/2 left-1/2 z-50 grid max-h-[85dvh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto bg-panel-solid p-6 shadow-2xl',
          className,
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
        onOpenAutoFocus={(e) => {
          opener.current =
            document.activeElement instanceof HTMLElement ? document.activeElement : null;
          onOpenAutoFocus?.(e);
        }}
        onCloseAutoFocus={(e) => {
          onCloseAutoFocus?.(e);
          const el = opener.current;
          if (e.defaultPrevented || !el?.isConnected || el === document.body) return;
          e.preventDefault();
          el.focus();
        }}
        {...props}
      >
        <div className="flex flex-col gap-1 pr-8">
          <D.Title className="text-md font-semibold text-fg">{title}</D.Title>
          {description ? (
            <D.Description className="text-base text-fg-secondary">{description}</D.Description>
          ) : null}
        </div>
        {children}
        <D.Close
          className="absolute top-4 right-4 rounded-sm p-1 text-fg-muted hover:bg-hover hover:text-fg"
          aria-label="Close"
        >
          <X className="size-4" aria-hidden />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}

export function DialogFooter({ className, ...props }: ComponentProps<'div'>) {
  return <div className={cn('flex flex-wrap justify-end gap-2', className)} {...props} />;
}

/** Side panel (Radix Dialog) for create/edit forms. */
export function SheetContent({
  title,
  description,
  children,
  className,
  side = 'right',
  ...props
}: ComponentProps<typeof D.Content> & {
  title: ReactNode;
  description?: ReactNode;
  side?: 'right' | 'left';
}) {
  return (
    <D.Portal>
      <D.Overlay className={overlay} />
      <D.Content
        className={cn(
          'fixed inset-y-0 z-50 flex w-full max-w-md flex-col gap-4 overflow-y-auto border-border-strong bg-panel-solid p-6 shadow-2xl',
          side === 'right' ? 'right-0 border-l' : 'left-0 border-r',
          className,
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
        {...props}
      >
        <div className="flex flex-col gap-1 pr-8">
          <D.Title className="text-md font-semibold text-fg">{title}</D.Title>
          {description ? (
            <D.Description className="text-base text-fg-secondary">{description}</D.Description>
          ) : null}
        </div>
        {children}
        <D.Close
          className="absolute top-4 right-4 rounded-sm p-1 text-fg-muted hover:bg-hover hover:text-fg"
          aria-label="Close"
        >
          <X className="size-4" aria-hidden />
        </D.Close>
      </D.Content>
    </D.Portal>
  );
}
export const Sheet = D.Root;
export const SheetTrigger = D.Trigger;
export const SheetClose = D.Close;
