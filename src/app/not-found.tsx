import Link from 'next/link';

export default function NotFound() {
  return (
    <main
      id="main"
      className="flex min-h-dvh flex-col items-center justify-center gap-3 px-4 text-center"
    >
      <h1 className="text-xl font-semibold text-fg">Page not found</h1>
      <p className="text-base text-fg-secondary">
        It may have moved, or you may not have access to it.
      </p>
      <Link href="/app">Go to your workspace</Link>
    </main>
  );
}
