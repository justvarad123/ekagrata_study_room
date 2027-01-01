import { AppError, ERROR_TEXT, type ErrorCode } from '@ekagrata/core';
import { initializeApp } from 'firebase/app';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'firebase/app-check';
import { connectAuthEmulator, getAuth, onIdTokenChanged, RecaptchaVerifier, signInWithPhoneNumber, signOut } from 'firebase/auth';
import { collection, connectFirestoreEmulator, doc, getFirestore, limit, onSnapshot, orderBy, query, where } from 'firebase/firestore';
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions';
import { CallError, type Backend } from './backend';

declare global { interface Window { Razorpay?: new (o: object) => { open(): void } } }
const env = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY, authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID, appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
};
const SMS_ERRORS: Record<string, string> = {
  'auth/invalid-phone-number': 'Check the mobile number. It should have 10 digits.',
  'auth/too-many-requests': 'Too many tries. Wait a few minutes, then try again.',
  'auth/invalid-verification-code': 'That code is not right. Check the text message.',
  'auth/code-expired': 'That code has expired. Ask for a new one.',
};
const plain = (e: unknown) => new Error(SMS_ERRORS[(e as { code?: string }).code ?? ''] ?? 'Could not sign you in. Check your connection and try again.');
const loadScript = (src: string) => new Promise<void>((ok, no) => {
  const s = document.createElement('script'); s.src = src; s.onload = () => ok(); s.onerror = () => no(new CallError(ERROR_TEXT.PAYMENT_FAILED, 'PAYMENT_FAILED')); document.head.append(s);
});

export function firebaseBackend(): Backend {
  if (!env.apiKey) throw new Error('Firebase settings are missing. Copy web/.env.example to web/.env.local and fill it in.');
  const app = initializeApp(env), siteKey = process.env.NEXT_PUBLIC_APP_CHECK_KEY;
  // Proves requests come from this website. Turned on with the matching server setting, ENFORCE_APP_CHECK.
  if (siteKey) initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(siteKey), isTokenAutoRefreshEnabled: true });
  const functions = getFunctions(app, 'asia-south1'), auth = getAuth(app), db = getFirestore(app, process.env.NEXT_PUBLIC_FIRESTORE_DATABASE_ID || '(default)'), api = httpsCallable(functions, 'api');
  if (process.env.NEXT_PUBLIC_EMULATORS === '1') {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true }); auth.settings.appVerificationDisabledForTesting = true;
    connectFirestoreEmulator(db, '127.0.0.1', 8080); connectFunctionsEmulator(functions, '127.0.0.1', 5001);
  }
  const self: Backend = {
    now: () => Date.now(),
    watchMe: (cb) => onIdTokenChanged(auth, async (u) => cb(u ? { uid: u.uid, phone: u.phoneNumber ?? '', isAdmin: (await u.getIdTokenResult()).claims.admin === true } : null)),
    async sendCode(phone) {
      const box = document.createElement('div'); document.body.append(box);
      const verifier = new RecaptchaVerifier(auth, box, { size: 'invisible' });
      try {
        const sent = await signInWithPhoneNumber(auth, phone, verifier);
        return async (code) => { try { await sent.confirm(code); } catch (e) { throw plain(e); } };
      } catch (e) { throw plain(e); } finally { verifier.clear(); box.remove(); }
    },
    signOut: () => signOut(auth),
    watchDoc: (path, cb, onError) => onSnapshot(doc(db, path), (d) => cb((d.data() as never) ?? null), onError),
    watchQuery: (q, cb, onError) => onSnapshot(query(collection(db, q.collection), ...(q.where ?? []).map(([f, op, v]) => where(f, op, v)), ...(q.orderBy ? [orderBy(...q.orderBy)] : []), ...(q.limit ? [limit(q.limit)] : [])), (s) => cb(s.docs.map((d) => d.data() as never)), onError),
    async call(name, input) {
      try { return (await api({ name, input })).data as never; }
      catch (e) {
        const { details } = e as { details?: { code?: ErrorCode } & Record<string, unknown> };
        if (details?.code && details.code in ERROR_TEXT) throw new CallError(new AppError(details.code).message, details.code, details);
        throw new CallError('Could not reach the study room. Check your connection and try again.', 'UNKNOWN');
      }
    },
    async pay(o, who) {
      if (!window.Razorpay) await loadScript('https://checkout.razorpay.com/v1/checkout.js');
      return new Promise((done) => new window.Razorpay!({
        key: process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID, order_id: o.orderId, amount: o.amountRupees * 100, currency: 'INR', name: 'Ekagrata Study Room',
        prefill: { name: who.name, contact: who.phone }, theme: { color: '#1d3fbb' }, handler: () => done(true), modal: { ondismiss: () => done(false) },
      }).open());
    },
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
