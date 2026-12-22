import type { Metadata } from 'next';
import { headers } from 'next/headers';
import { Toaster } from '@/components/ui/toast';
import { geist, geistMono } from './fonts';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: { default: 'One Two One', template: '%s · One Two One' },
  description: 'Client management for SEO and digital marketing agencies.',
};

export default async function RootLayout({ children }: LayoutProps<'/'>) {
  // Reading request headers makes every page dynamic, which the per-request CSP nonce
  // set in src/proxy.ts requires (Next applies it to its scripts automatically).
  await headers();
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
        <Toaster />
      </body>
    </html>
  );
}
