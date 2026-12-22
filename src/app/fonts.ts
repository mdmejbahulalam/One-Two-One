import localFont from 'next/font/local';

// Self-hosted from D:\designhub\02-Fonts (OFL). Variable fonts cover weights 400–600.
export const geist = localFont({
  src: '../../public/fonts/Geist-Variable.woff2',
  variable: '--font-geist',
  weight: '400 600',
  display: 'swap',
});

export const geistMono = localFont({
  src: '../../public/fonts/GeistMono-Variable.woff2',
  variable: '--font-geist-mono',
  weight: '400 600',
  display: 'swap',
});
