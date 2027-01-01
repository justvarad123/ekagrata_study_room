import { defineConfig } from '@playwright/test';
const live = 'NEXT_PUBLIC_EMULATORS=1 NEXT_PUBLIC_FIREBASE_API_KEY=demo NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=demo-ekagrata.firebaseapp.com NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-ekagrata NEXT_PUBLIC_FIREBASE_APP_ID=demo NEXT_PUBLIC_API_URL=http://127.0.0.1:3201/api';
export default defineConfig({
  testDir: 'e2e-live', timeout: 120_000, reporter: 'line', workers: 1, expect: { timeout: 20_000 },
  use: { baseURL: 'http://127.0.0.1:3200', viewport: { width: 390, height: 844 } },
  webServer: [{ command: 'GCLOUD_PROJECT=demo-ekagrata ADMIN_EMAILS=owner@example.com ALLOWED_ORIGINS=http://127.0.0.1:3200 npx tsx ../server/dev.ts 3201', url: 'http://127.0.0.1:3201/api', ignoreHTTPSErrors: true }, { command: `${live} npx next build && npx tsx ../scripts/serve.ts 3200`, url: 'http://127.0.0.1:3200/contact', timeout: 240_000 }],
});
