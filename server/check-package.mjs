// Packages the functions the way Netlify does, then starts them from the package alone.
import { execFileSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
const out = mkdtempSync(path.join(tmpdir(), 'packed-')), fail = (m) => { console.error(m); process.exit(1); };
execFileSync('npx', ['-y', '@netlify/zip-it-and-ship-it@latest', '--archive-format', 'none', 'server/netlify', out], { stdio: ['ignore', 'ignore', 'inherit'] });
const { functions } = JSON.parse(readFileSync(path.join(out, 'manifest.json'), 'utf8')), api = functions.find((f) => f.name === 'api'), tick = functions.find((f) => f.name === 'tick');
if (!JSON.stringify(api.routes).includes('/api')) fail(`api is not at /api: ${JSON.stringify(api.routes)}`);
if (tick.schedule !== '*/5 * * * *') fail(`tick has no schedule: ${tick.schedule}`);
process.env.FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: 'ekagrata-study-room', client_email: 'x@y.iam.gserviceaccount.com', private_key: generateKeyPairSync('rsa', { modulusLength: 2048 }).privateKey.export({ type: 'pkcs8', format: 'pem' }) });
const load = (n) => import(pathToFileURL(path.join(out, n, 'server/netlify', `${n}.mjs`)));
const res = await (await load('api')).default(new Request('https://x/api', { method: 'POST', body: '{}' }));
if (res.status !== 401) fail(`api answered ${res.status}, wanted 401`);
if (typeof (await load('tick')).default !== 'function') fail('tick does not load');
console.log('The packaged server starts, answers at /api and has its timer.');
process.exit(0);
