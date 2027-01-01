/** Refuses to continue until everything a live site needs is filled in. Run by scripts/deploy.sh. */
import { existsSync, readFileSync } from 'node:fs';
import { missingFacts } from '../web/src/lib/business';
const project = process.argv[2], problems: string[] = [];
const read = (f: string) => (existsSync(f) ? Object.fromEntries(readFileSync(f, 'utf8').split('\n').filter((l) => /^\w+=/.test(l)).map((l) => [l.slice(0, l.indexOf('=')), l.slice(l.indexOf('=') + 1).trim()])) : null);
const need = (f: string, keys: string[]) => { const v = read(f); if (!v) problems.push(`${f} does not exist`); else for (const k of keys) if (!v[k]) problems.push(`${k} is empty in ${f}`); return v ?? {}; };
if (!project) problems.push('Give the Firebase project ID');
const web = need('web/.env.production', ['API_KEY', 'AUTH_DOMAIN', 'PROJECT_ID', 'APP_ID', 'MESSAGING_SENDER_ID', 'VAPID_KEY'].map((k) => `NEXT_PUBLIC_FIREBASE_${k}`).concat('NEXT_PUBLIC_RAZORPAY_KEY_ID'));
const server = need(`functions/.env.${project}`, ['RAZORPAY_KEY_ID']);
if (web.NEXT_PUBLIC_FIREBASE_PROJECT_ID && web.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== project) problems.push(`web/.env.production is for ${web.NEXT_PUBLIC_FIREBASE_PROJECT_ID}, not ${project}`);
if (web.NEXT_PUBLIC_RAZORPAY_KEY_ID !== server.RAZORPAY_KEY_ID) problems.push('The Razorpay key ID differs between the website and the server');
if (web.NEXT_PUBLIC_DEMO === '1' || web.NEXT_PUBLIC_EMULATORS === '1') problems.push('web/.env.production turns on the demo or test mode');
if (server.ENFORCE_APP_CHECK === 'true' && !web.NEXT_PUBLIC_APP_CHECK_KEY) problems.push('App Check is enforced but the website has no NEXT_PUBLIC_APP_CHECK_KEY');
const live = web.NEXT_PUBLIC_RAZORPAY_KEY_ID?.startsWith('rzp_live_'), facts = missingFacts();
if (live && facts.length) problems.push(`Fill in web/src/lib/business.ts before taking real money: ${facts.join(', ')}`);
if (problems.length) { console.error(`Not ready:\n- ${problems.join('\n- ')}`); process.exit(1); }
console.log(live ? 'Ready. This deploy takes REAL payments.' : `Ready. Razorpay is in test mode.${facts.length ? ` Still empty on the public pages: ${facts.join(', ')}.` : ''}`);
