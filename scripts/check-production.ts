/** Refuses to continue until everything a live site needs is filled in. Run by scripts/deploy.sh. */
import { existsSync, readFileSync } from 'node:fs';
import { missingFacts } from '../web/src/lib/business';
const project = process.argv[2], problems: string[] = [], notes: string[] = [];
const read = (f: string): Record<string, string> => (existsSync(f) ? Object.fromEntries(readFileSync(f, 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : {});
if (!project) problems.push('Give the Firebase project ID');
const file = 'web/.env.production', web = read(file);
if (!existsSync(file)) problems.push(`${file} does not exist. Run ./scripts/deploy.sh`);
else for (const k of ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'MESSAGING_SENDER_ID']) if (!web[`NEXT_PUBLIC_FIREBASE_${k}`]) problems.push(`NEXT_PUBLIC_FIREBASE_${k} is empty in ${file}`);
if (web.NEXT_PUBLIC_FIREBASE_PROJECT_ID && web.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== project) problems.push(`${file} is for ${web.NEXT_PUBLIC_FIREBASE_PROJECT_ID}, not ${project}`);
if (!/^https:\/\/.+\/api$/.test(web.NEXT_PUBLIC_API_URL ?? '')) problems.push("NEXT_PUBLIC_API_URL must be the server's https address, ending in /api");
if (web.NEXT_PUBLIC_DEMO === '1' || web.NEXT_PUBLIC_EMULATORS === '1') problems.push(`${file} turns on the demo or test mode`);
if (!web.NEXT_PUBLIC_FIREBASE_VAPID_KEY) notes.push('Phone reminders are off: NEXT_PUBLIC_FIREBASE_VAPID_KEY is empty.');
const facts = missingFacts();
if (facts.length) notes.push(`Still empty on the public pages (web/src/lib/business.ts): ${facts.join(', ')}.`);
if (problems.length) { console.error(`Not ready:\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(['Ready to deploy.', ...notes.map((n) => `Note: ${n}`)].join('\n'));
