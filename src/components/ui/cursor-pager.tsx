import Link from 'next/link';

/** "Newest / Older" links for keyset-paginated lists. Renders nothing on a single page. */
export function CursorPager({
  first,
  next,
  label,
}: {
  first: string | null;
  next: string | null;
  label: string;
}) {
  if (!first && !next) return null;
  return (
    <nav aria-label={`${label} pages`} className="flex justify-between gap-3 text-base">
      {first ? <Link href={first}>Back to newest</Link> : <span />}
      {next ? <Link href={next}>Older</Link> : null}
    </nav>
  );
}
