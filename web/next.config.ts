import type { NextConfig } from 'next';
import path from 'node:path';
const root = path.join(import.meta.dirname, '..');
export default {
  // Always defined, so the bundler can drop the demo from the live build.
  env: { NEXT_PUBLIC_DEMO: process.env.NEXT_PUBLIC_DEMO ?? '0', NEXT_PUBLIC_EMULATORS: process.env.NEXT_PUBLIC_EMULATORS ?? '0' },
  output: 'standalone', transpilePackages: ['@ekagrata/core'], outputFileTracingRoot: root, turbopack: { root }, poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: [
    { key: 'X-Content-Type-Options', value: 'nosniff' },
    { key: 'Strict-Transport-Security', value: 'max-age=31536000; includeSubDomains' },
    { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
    { key: 'X-Frame-Options', value: 'DENY' },
    // Seat links carry the QR token, so never pass the address on to other sites.
    { key: 'Referrer-Policy', value: 'same-origin' },
  ] }],
} satisfies NextConfig;
