// Builds the whole demo into one HTML file: npm run build:demo -w web
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { build } from 'esbuild';
const dir = new URL('.', import.meta.url).pathname;
const r = await build({
  entryPoints: [`${dir}main.tsx`], bundle: true, write: false, minify: true, format: 'iife', platform: 'browser', target: 'es2022', jsx: 'automatic',
  define: { 'process.env.NEXT_PUBLIC_DEMO': '"1"', 'process.env.NODE_ENV': '"production"', global: 'globalThis' },
  alias: { 'next/link': `${dir}shims/link.tsx`, 'next/navigation': `${dir}shims/navigation.ts`, '@': `${dir}../src` },
  plugins: [{ name: 'no-firebase', setup: (b) => { b.onLoad({ filter: /firebaseBackend\.ts$/ }, () => ({ contents: 'export const firebaseBackend = () => { throw new Error("demo") }', loader: 'ts' }));
    b.onLoad({ filter: /exportReport\.ts$/ }, () => ({ contents: 'export const exportReport = async () => { throw new Error("The Excel download works on the real site, not in this demo.") }', loader: 'ts' })); } }],
});
const mods = new URL('../../node_modules/', import.meta.url).pathname, img = new URL('../public/img/', import.meta.url).pathname;
const data = (file, type) => `data:${type};base64,${readFileSync(file).toString('base64')}`;
const face = (dir, css, keep) => readFileSync(`${mods}${dir}/${css}`, 'utf8').split(/(?=@font-face)/).filter((b) => keep.test(b)).join('\n').replace(/url\(\.?\/?([^)]+\.woff2)\)/g, (_, f) => `url(${data(`${mods}${dir}/${f}`, 'font/woff2')})`).replace(/, url\([^)]+\.woff\) format\('woff'\)/g, '');
const font = [face('@fontsource-variable/anek-latin', 'wdth.css', /files\/anek-latin-latin(-ext)?-/), face('@fontsource-variable/anek-devanagari', 'wght.css', /files\/anek-devanagari-devanagari-/), face('@fontsource/dm-serif-display', 'latin-400.css', /files/), face('@fontsource/rozha-one', 'devanagari-400.css', /files/)].join('\n');
const css = ['globals', 'home'].map((n) => readFileSync(`${dir}../src/app/${n}.css`, 'utf8')).join('\n'), js = r.outputFiles[0].text.replaceAll('</script', '<\\/script').replace(/\/img\/([\w-]+\.webp)/g, (_, f) => data(img + f, 'image/webp'));
mkdirSync(`${dir}dist`, { recursive: true });
writeFileSync(`${dir}dist/index.html`, `<!DOCTYPE html><html lang="en-IN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Ekagrata Study Room demo</title><meta name="claude:search" content="A working demo of a study room seat app. A live map shows 150 seats as a ruled register. Switch between a flexible student, an hourly student, a seat owner and an admin to take, lend, pay for and manage seats. All people and payments are invented."><style>${font}\n${css}</style></head><body><div id="app"></div><script>${js}</script></body></html>`);
console.log(`demo/dist/index.html, ${Math.round(Buffer.byteLength(js) / 1024)} KB of script`);
