import { AppError, ERROR_TEXT, type ErrorCode } from '@ekagrata/core';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, GoogleAuthProvider, onIdTokenChanged, signInWithCredential, signInWithPopup, signOut } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getFirestore, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { CallError, type Backend } from './backend';
import { Watchers } from './watchers';

const env = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};
const API = process.env.NEXT_PUBLIC_API_URL, EMULATORS = process.env.NEXT_PUBLIC_EMULATORS === '1';
const SIGN_IN_ERRORS: Record<string, string> = {
  'auth/popup-blocked': 'Your browser blocked the Google window. Allow pop-ups for this site, then try again.',
  'auth/operation-not-supported-in-this-environment': 'Open this page in Chrome or Safari to sign in. It does not work inside other apps.',
  'auth/web-storage-unsupported': 'Open this page in Chrome or Safari to sign in. It does not work inside other apps.',
  'auth/unauthorized-domain': 'This address is not set up for sign-in yet. Please tell the study room.',
};

/** Listens only while the page is on screen, so phones in pockets do not use up the day's free reads. */
function whileVisible(start: () => () => void): () => void {
  let stop: (() => void) | null = null;
  const sync = () => { if (document.hidden) { stop?.(); stop = null; } else stop ??= start(); };
  sync(); document.addEventListener('visibilitychange', sync);
  return () => { document.removeEventListener('visibilitychange', sync); stop?.(); stop = null; };
}
export function firebaseBackend(): Backend {
  if (!env.apiKey || !API) throw new Error('The website settings are missing. Run scripts/deploy.sh, or fill in web/.env.local from web/.env.example.');
  const app = initializeApp(env), auth = getAuth(app), watchers = new Watchers();
  const db = getFirestore(app, process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID || '(default)');
  if (EMULATORS) { connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); connectFirestoreEmulator(db, '127.0.0.1', 8080); }
  async function call(name: string, input: unknown): Promise<unknown> {
    const offline = new CallError('Could not reach the study room. Check your connection and try again.', 'UNKNOWN');
    let body: { result?: unknown; error?: { code: string; message: string } & Record<string, unknown> };
    try {
      const token = await auth.currentUser!.getIdToken();
      const res = await fetch(API!, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name, input }), signal: AbortSignal.timeout(20_000) });
      body = await res.json();
    } catch { throw offline; }
    if (!body.error) return body.result;
    const { code, message } = body.error;
    throw code in ERROR_TEXT && code !== 'NOT_ALLOWED' ? new CallError(new AppError(code as ErrorCode).message, code as ErrorCode, body.error) : new CallError(message ?? offline.message, 'UNKNOWN');
  }
  const self: Backend = {
    now: () => Date.now(),
    canRemind: Boolean(process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY),
    watchMe: (cb) => onIdTokenChanged(auth, async (u) => cb(u ? { uid: u.uid, email: u.email ?? '', isAdmin: (await u.getIdTokenResult()).claims.admin === true } : null)),
    async signIn() {
      try {
        // The emulator has no Google window, so tests name the account they want.
        if (EMULATORS) { const email = localStorage.getItem('testEmail')!; await signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub: email, email, email_verified: true }))); }
        else { const google = new GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' }); await signInWithPopup(auth, google); }
      } catch (e) {
        const { code = '' } = e as { code?: string };
        if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return false;
        console.error(e); throw new Error(SIGN_IN_ERRORS[code] ?? 'Could not sign you in. Check your connection and try again.');
      }
      // Gives admins their access. If it fails, students are not affected and an admin can sign in again.
      const access = (await call('enter', {}).catch(() => null)) as { changed: boolean } | null;
      if (access?.changed) await auth.currentUser?.getIdToken(true);
      return true;
    },
    async signOut() { watchers.closeAll(); await signOut(auth); },
    watchDoc: (path, cb, onError) => watchers.watch(path, cb, onError, (next, fail) => whileVisible(() => onSnapshot(doc(db, path), (d) => next((d.data() as never) ?? null), fail))),
    watchQuery: (q, cb, onError) => watchers.watch(JSON.stringify(q), cb, onError, (next, fail) => whileVisible(() => onSnapshot(query(collection(db, q.collection), ...(q.where ?? []).map(([f, op, v]) => where(f, op, v)), ...(q.orderBy ? [orderBy(...q.orderBy)] : []), ...(q.limit ? [limit(q.limit)] : [])), (s) => next(s.docs.map((d) => d.data() as never)), fail))),
    call: (name, input) => call(name, input) as never,
    async enableReminders() {
      const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
      if (!(await isSupported()) || (await Notification.requestPermission()) !== 'granted') return false;
      const reg = await navigator.serviceWorker.register(`/push-sw.js?${new URLSearchParams(Object.entries(env).map(([k, v]) => [k, v ?? '']))}`);
      const token = await getToken(getMessaging(app), { vapidKey: process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY, serviceWorkerRegistration: reg });
      await self.call('saveFcmToken', { token });
      return true;
    },
  };
  return self;
}
