import { defineConfig } from '@playwright/test';
const live = 'NEXT_PUBLIC_EMULATORS=1 NEXT_PUBLIC_FIREBASE_API_KEY=demo NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-ekagrata.firebaseapp.com NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-ekagrata NEXT_PUBLIC_FIREBASE_APP_ID=demo';
export default defineConfig({
  testDir: 'e2e-live', timeout: 120_000, reporter: 'line', workers: 1, expect: { timeout: 20_000 },
  use: { baseURL: 'http://127.0.0.1:3200', viewport: { width: 390, height: 844 } },
  webServer: { command: `${live} npx next build && cp -r .next/static .next/standalone/web/.next/ && cp -r public .next/standalone/web/ && PORT=3200 HOSTNAME=127.0.0.1 node .next/standalone/web/server.js`, url: 'http://127.0.0.1:3200/contact', timeout: 240_000 },
});
