import type { Metadata } from 'next';
import { geist, geistMono } from './fonts';
import '@/styles/globals.css';

export const metadata: Metadata = {
  title: { default: 'One Two One', template: '%s · One Two One' },
  description: 'Client management for SEO and digital marketing agencies.',
};

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <body>
        <a href="#main" className="skip-link">
          Skip to content
        </a>
        {children}
      </body>
    </html>
  );
}
