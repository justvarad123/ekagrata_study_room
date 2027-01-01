import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { initializeFirestore } from 'firebase-admin/firestore';
import { getMessaging } from 'firebase-admin/messaging';
import { FirestoreStore } from './firestoreStore';
import type { Deps } from './handler';

const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);
const list = (v = '') => v.split(',').map((x) => x.trim()).filter(Boolean);
let deps: Deps | undefined;

/** Connects to Firebase with the settings in the environment. Kept between requests. */
export function connect(env = process.env): Deps {
  if (deps) return deps;
  const emulator = Boolean(env.FIRESTORE_EMULATOR_HOST);
  if (!emulator && !env.FIREBASE_SERVICE_ACCOUNT) throw new Error('FIREBASE_SERVICE_ACCOUNT is not set');
  const key = emulator ? { project_id: env.GCLOUD_PROJECT } : JSON.parse(env.FIREBASE_SERVICE_ACCOUNT!);
  const projectId = key.project_id as string;
  const app = getApps()[0] ?? initializeApp({ projectId, ...(emulator ? {} : { credential: cert({ projectId, clientEmail: key.client_email, privateKey: key.private_key }) }) });
  // REST starts much faster than gRPC on a server that sleeps between requests.
  const auth = getAuth(app), db = initializeFirestore(app, { preferRest: !emulator });
  return (deps = {
    store: new FirestoreStore(db), now: () => Date.now(),
    adminEmails: list(env.ADMIN_EMAILS).map((e) => e.toLowerCase()),
    origins: [`https://${projectId}.web.app`, `https://${projectId}.firebaseapp.com`, ...list(env.ALLOWED_ORIGINS)],
    verify: async (token) => { const t = await auth.verifyIdToken(token); return { uid: t.uid, email: t.email ?? '', emailVerified: t.email_verified === true, admin: t.admin === true }; },
    setAdmin: (uid, on) => auth.setCustomUserClaims(uid, on ? { admin: true } : null),
    notifier: {
      send: async (tokens, title, body) => {
        try {
          const r = await getMessaging(app).sendEachForMulticast({ tokens, notification: { title, body } });
          return r.responses.flatMap((x, i) => (x.error && DEAD.has(x.error.code) ? [tokens[i]!] : []));
        } catch (e) { console.error('Could not send reminder', e); return []; }
      },
    },
  });
}
