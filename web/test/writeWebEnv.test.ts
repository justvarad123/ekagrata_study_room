import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { fillEnv } from '../../scripts/write-web-env';
const config = { apiKey: 'k$1', authDomain: 'd', projectId: 'p', appId: '1:2:web:3', messagingSenderId: '2' };
it('fills in the Firebase values and keeps the rest', () => {
  const env = fillEnv(readFileSync('web/.env.example', 'utf8').replace('VAPID_KEY=', 'VAPID_KEY=mine'), `npm notice\n${JSON.stringify({ status: 'success', result: { sdkConfig: config } }, null, 2)}`, 'https://x.netlify.app/');
  expect(env).toContain('NEXT_PUBLIC_FIREBASE_API_KEY=k$1\n'); expect(env).toContain('NEXT_PUBLIC_FIREBASE_APP_ID=1:2:web:3\n'); expect(env).toContain('VAPID_KEY=mine'); expect(env).toContain('NEXT_PUBLIC_API_URL=https://x.netlify.app/api\n');
});
it('stops if a value is missing', () => { expect(() => fillEnv('', '{"result":{"sdkConfig":{}}}')).toThrow(/web app/); });
