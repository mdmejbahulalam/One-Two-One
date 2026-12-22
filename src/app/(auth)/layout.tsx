import Link from 'next/link';

export default function AuthLayout({ children }: LayoutProps<'/'>) {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-4 py-12">
      <Link href="/" className="text-md font-semibold tracking-tight text-fg no-underline">
        One Two One
      </Link>
      <main id="main" className="glass w-full max-w-sm p-6">
        {children}
      </main>
    </div>
  );
}
