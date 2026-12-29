import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'e2e', timeout: 30_000, retries: process.env.CI ? 1 : 0, reporter: 'line',
  use: { baseURL: 'http://127.0.0.1:3100', viewport: { width: 360, height: 780 }, channel: process.env.CI ? undefined : 'chrome', timezoneId: 'Asia/Kolkata', screenshot: 'only-on-failure', ...(process.env.CI ? {} : { launchOptions: { args: ['--no-sandbox'], executablePath: '/usr/bin/google-chrome' }, channel: undefined }) },
  webServer: { command: 'NEXT_PUBLIC_DEMO=1 npx next build && cp -r .next/static .next/standalone/web/.next/ && cp -r public .next/standalone/web/ && PORT=3100 HOSTNAME=127.0.0.1 node .next/standalone/web/server.js', url: 'http://127.0.0.1:3100', timeout: 240_000, reuseExistingServer: !process.env.CI },
});
