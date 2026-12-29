import type { NextConfig } from 'next';
import path from 'node:path';
const root = path.join(import.meta.dirname, '..');
export default {
  output: 'standalone', transpilePackages: ['@ekagrata/core'], outputFileTracingRoot: root, turbopack: { root }, poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'X-Frame-Options', value: 'DENY' },
    // Seat links carry the QR token, so never pass the address on to other sites.
    { key: 'Referrer-Policy', value: 'same-origin' },
  ] }],
} satisfies NextConfig;
