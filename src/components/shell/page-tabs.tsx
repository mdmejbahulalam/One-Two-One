'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

export function PageTabs({
  tabs,
  label,
}: {
  tabs: { label: string; href: string }[];
  label: string;
}) {
  const pathname = usePathname();
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b border-border-subtle">
      {tabs.map((t) => {
        const active = pathname === t.href;
        return (
          <Link
            key={t.href}
            href={t.href}
            aria-current={active ? 'page' : undefined}
            className={cn(
              '-mb-px border-b-2 border-transparent px-3 py-2 whitespace-nowrap text-base text-fg-secondary no-underline hover:text-fg',
              active && 'border-accent text-fg',
            )}
          >
            {t.label}
          </Link>
        );
      })}
    </nav>
  );
}
