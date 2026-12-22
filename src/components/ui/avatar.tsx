import { cn } from '@/lib/utils';

export function initials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s@._-]+/)
    .filter(Boolean);
  const letters =
    parts.length > 1
      ? (parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')
      : (parts[0] ?? '?').slice(0, 2);
  return letters.toUpperCase();
}

/** Initials avatar. Images are added when profile photos exist. */
export function Avatar({
  name,
  size = 'md',
  className,
}: {
  name: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}) {
  return (
    <span
      aria-hidden
      title={name}
      className={cn(
        'inline-grid shrink-0 place-items-center rounded-full bg-accent-soft font-medium text-accent-text',
        size === 'sm' && 'size-6 text-xs',
        size === 'md' && 'size-8 text-sm',
        size === 'lg' && 'size-10 text-base',
        className,
      )}
    >
      {initials(name)}
    </span>
  );
}
