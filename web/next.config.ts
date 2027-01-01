import type { NextConfig } from 'next';
import path from 'node:path';
const root = path.join(import.meta.dirname, '..');
export default {
  // Plain files for Firebase Hosting. Response headers are set in firebase.json.
  output: 'export', transpilePackages: ['@ekagrata/core'], turbopack: { root },
  // Always defined, so the bundler can drop the demo and the test mode from the live build.
  env: { NEXT_PUBLIC_DEMO: process.env.NEXT_PUBLIC_DEMO ?? '0', NEXT_PUBLIC_EMULATORS: process.env.NEXT_PUBLIC_EMULATORS ?? '0' },
} satisfies NextConfig;
