import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface TimelineItem {
  id: string;
  title: ReactNode;
  meta?: ReactNode;
  body?: ReactNode;
  icon?: ReactNode;
}

export function Timeline({ items, className }: { items: TimelineItem[]; className?: string }) {
  return (
    <ol
      className={cn('relative flex flex-col gap-5 border-l border-border-strong pl-5', className)}
    >
      {items.map((item) => (
        <li key={item.id} className="relative">
          <span
            aria-hidden
            className="absolute top-1 -left-[27px] grid size-3.5 place-items-center rounded-full border border-border-strong bg-raised text-accent-text"
          >
            {item.icon ?? <span className="size-1.5 rounded-full bg-accent" />}
          </span>
          <div className="flex flex-wrap items-baseline gap-x-2">
            <p className="text-base text-fg">{item.title}</p>
            {item.meta ? <p className="text-sm text-fg-muted">{item.meta}</p> : null}
          </div>
          {item.body ? <div className="mt-1 text-base text-fg-secondary">{item.body}</div> : null}
        </li>
      ))}
    </ol>
  );
}
