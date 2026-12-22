import type { Metadata } from 'next';
import Link from 'next/link';

export const metadata: Metadata = { title: 'Check your email' };

export default function VerifyPage() {
  return (
    <div className="flex flex-col gap-3">
      <h1 className="text-lg font-semibold text-fg">Check your email</h1>
      <p className="text-base text-fg-secondary">
        If the address can be used, we sent a link to confirm it. Open it on this device to
        continue.
      </p>
      <p className="text-sm text-fg-muted">
        Nothing arrived after a few minutes? Check spam, or <Link href="/signup">try again</Link>.
      </p>
    </div>
  );
}
