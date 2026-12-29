import { defineConfig } from 'vitest/config';
const emulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
export default defineConfig({
  test: {
    projects: [
      { test: { name: 'core', include: ['core/test/**/*.test.ts'] } },
      { test: { name: 'functions', include: ['functions/test/**/*.test.ts'], testTimeout: emulator ? 60_000 : 10_000 } },
      { test: { name: 'web', include: ['web/test/**/*.test.ts'] } },
    ],
  },
});
