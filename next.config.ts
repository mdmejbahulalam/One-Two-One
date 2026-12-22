import type { NextConfig } from 'next';

// Static security headers. The nonce-based CSP is set per request in src/proxy.ts
// because it needs a fresh nonce for every response.
const securityHeaders = [
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains; preload' },
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'X-Frame-Options', value: 'DENY' },
  {
    key: 'Permissions-Policy',
    value: 'camera=(), microphone=(), geolocation=(), payment=(), usb=(), interest-cohort=()',
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    // Client files are up to 25 MB (DEFAULT_MAX_FILE_BYTES) plus multipart overhead; the
    // default action limit is 1 MB. Each action still checks the file size itself.
    serverActions: { bodySizeLimit: '26mb' },
    // The proxy buffers request bodies (default 10 MB); match the upload limit so large
    // uploads reach the action intact.
    proxyClientMaxBodySize: '26mb',
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
  headers() {
    return Promise.resolve([{ source: '/:path*', headers: securityHeaders }]);
  },
};

export default nextConfig;
