// Bundles the shared rules into the function and writes the small package.json that is deployed.
import { copyFileSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const dir = new URL('.', import.meta.url).pathname;
await build({ entryPoints: [`${dir}src/index.ts`], outfile: `${dir}lib/index.js`, bundle: true, platform: 'node', target: 'node22', format: 'esm', external: ['firebase-admin', 'firebase-admin/*', 'firebase-functions', 'firebase-functions/*'], sourcemap: true });
const p = JSON.parse(readFileSync(`${dir}package.json`, 'utf8'));
writeFileSync(`${dir}lib/package.json`, JSON.stringify({ name: 'ekagrata-functions', private: true, type: 'module', main: 'index.js', engines: p.engines, dependencies: p.dependencies }, null, 2));
// Project settings, such as functions/.env.my-project, are deployed with the code.
for (const f of readdirSync(dir)) if (f.startsWith('.env')) copyFileSync(dir + f, `${dir}lib/${f}`);
