/** Reads `firebase apps:sdkconfig WEB --json` from stdin and fills in web/.env.production, keeping other values. An optional argument is the server's address. */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
export function fillEnv(env: string, output: string, server = ''): string {
  const c = JSON.parse(output.slice(output.indexOf('{'))).result?.sdkConfig ?? {};
  for (const [key, field] of Object.entries({ API_KEY: 'apiKey', AUTH_DOMAIN: 'authDomain', PROJECT_ID: 'projectId', APP_ID: 'appId', MESSAGING_SENDER_ID: 'messagingSenderId' })) {
    if (!c[field]) throw new Error(`Firebase did not return ${field}. Does the project have exactly one web app?`);
    env = env.replace(new RegExp(`^NEXT_PUBLIC_FIREBASE_${key}=.*$`, 'm'), () => `NEXT_PUBLIC_FIREBASE_${key}=${c[field]}`);
  }
  if (server) env = env.replace(/^NEXT_PUBLIC_API_URL=.*$/m, () => `NEXT_PUBLIC_API_URL=${new URL('/api', server)}`);
  return env;
}
if (process.argv[1]?.endsWith('write-web-env.ts')) {
  const file = 'web/.env.production';
  writeFileSync(file, fillEnv(readFileSync(existsSync(file) ? file : 'web/.env.example', 'utf8'), readFileSync(0, 'utf8'), process.argv[2]));
  console.log(`Filled in ${file}`);
}
