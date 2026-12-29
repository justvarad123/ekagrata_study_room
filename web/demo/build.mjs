// Builds the whole demo into one HTML file: npm run build:demo -w web
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const dir = new URL('.', import.meta.url).pathname, fonts = new URL('../../node_modules/@fontsource-variable/anek-latin/', import.meta.url).pathname;
const r = await build({
  entryPoints: [`${dir}main.tsx`], bundle: true, write: false, minify: true, format: 'iife', platform: 'browser', target: 'es2022', jsx: 'automatic',
  define: { 'process.env.NEXT_PUBLIC_DEMO': '"1"', 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  alias: { 'next/link': `${dir}shims/link.tsx`, 'next/navigation': `${dir}shims/navigation.ts`, '@': `${dir}../src` },
  plugins: [{ name: 'no-firebase', setup: (b) => { b.onLoad({ filter: /firebaseBackend\.ts$/ }, () => ({ contents: 'export const firebaseBackend = () => { throw new Error("demo") }', loader: 'ts' }));
    b.onLoad({ filter: /exportReport\.ts$/ }, () => ({ contents: 'export const exportReport = async () => { throw new Error("The Excel download works on the real site, not in this demo.") }', loader: 'ts' })); } }],
});
const font = readFileSync(`${fonts}wdth.css`, 'utf8').split('/* ').filter((b) => /^anek-latin-latin(-ext)?-/.test(b)).map((b) => `/* ${b}`).join('\n').replace(/url\(\.?\/?([^)]+)\)/g, (_, f) => `url(data:font/woff2;base64,${readFileSync(fonts + f).toString('base64')})`);
const css = readFileSync(`${dir}../src/app/globals.css`, 'utf8'), js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
mkdirSync(`${dir}dist`, { recursive: true });
writeFileSync(`${dir}dist/index.html`, `<!DOCTYPE html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ekagrata Study Room demo</title><meta name="claude:search" content="A working demo of a study room seat app. A live map shows 150 seats as a ruled register. Switch between a flexible student, an hourly student, a seat owner and an admin to take, lend, pay for and manage seats. All people and payments are invented."><style>${font}\n${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`);
console.log(`demo/dist/index.html, ${Math.round(Buffer.byteLength(js) / 1024)} KB of script`);
