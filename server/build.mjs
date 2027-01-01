// Netlify cannot follow the shared TypeScript package, so bundle our own code first. firebase-admin stays a normal dependency.
import { build } from 'esbuild';
const dir = new URL('.', import.meta.url).pathname;
await build({ entryPoints: [`${dir}src/main.ts`], outfile: `${dir}dist/main.mjs`, bundle: true, platform: 'node', target: 'node22', format: 'esm', external: ['firebase-admin', 'firebase-admin/*'] });
