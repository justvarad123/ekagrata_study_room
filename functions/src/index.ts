import { randomUUID } from 'node:crypto';
import { AppError, callApi, closeSession, expirePoints, remind, sweep, type Ctx, type Job } from '@ekagrata/core';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { getFunctions } from 'firebase-admin/functions';
import { getMessaging } from 'firebase-admin/messaging';
import { logger, setGlobalOptions } from 'firebase-functions/v2';
import { defineSecret, defineString } from 'firebase-functions/params';
import { HttpsError, onCall, onRequest } from 'firebase-functions/v2/https';
import { onSchedule } from 'firebase-functions/v2/scheduler';
import { onTaskDispatched } from 'firebase-functions/v2/tasks';
import { FirestoreStore } from './firestoreStore';
import { handleWebhook } from './webhook';

const REGION = 'asia-south1';
setGlobalOptions({ region: REGION, maxInstances: 10 });
const app = initializeApp();
const store = new FirestoreStore(getFirestore(app, process.env.FIRESTORE_DATABASE_ID || '(default)'));
const RAZORPAY_KEY_ID = defineString('RAZORPAY_KEY_ID');
const RAZORPAY_KEY_SECRET = defineSecret('RAZORPAY_KEY_SECRET');
const RAZORPAY_WEBHOOK_SECRET = defineSecret('RAZORPAY_WEBHOOK_SECRET');
const DEAD = new Set(['messaging/registration-token-not-registered', 'messaging/invalid-registration-token']);

function context(actorId: string, isAdmin: boolean, phone = ''): Ctx {
  return {
    store, actorId, isAdmin, phone, now: () => Date.now(), newId: () => randomUUID(),
    scheduler: {
      // A visit is already saved when this runs, so a failure must not undo it. The sweep catches up.
      at: async (time, job) => {
        try { await getFunctions().taskQueue(`locations/${REGION}/functions/runJob`).enqueue({ ...job }, { scheduleTime: new Date(time) }); }
        catch (e) { logger.error('Could not schedule job', job, e); }
      },
    },
    notifier: {
      send: async (tokens, title, body) => {
        try {
          const r = await getMessaging().sendEachForMulticast({ tokens, notification: { title, body } });
          return r.responses.flatMap((x, i) => (x.error && DEAD.has(x.error.code) ? [tokens[i]!] : []));
        } catch (e) { logger.error('Could not send reminder', e); return []; }
      },
    },
    gateway: {
      createOrder: async ({ amountPaise, receipt }) => {
        const auth = Buffer.from(`${RAZORPAY_KEY_ID.value()}:${RAZORPAY_KEY_SECRET.value()}`).toString('base64');
        const res = await fetch('https://api.razorpay.com/v1/orders', {
          method: 'POST', headers: { 'content-type': 'application/json', authorization: `Basic ${auth}` },
          body: JSON.stringify({ amount: amountPaise, currency: 'INR', receipt }), signal: AbortSignal.timeout(15_000),
        });
        if (!res.ok) { logger.error('Razorpay order failed', res.status, await res.text()); throw new Error('Razorpay order failed'); }
        return (await res.json()) as { id: string };
      },
    },
  };
}
const system = () => context('system', true);

/** The one door for browsers. Every change is checked in `core` before it is saved. */
export const api = onCall({ secrets: [RAZORPAY_KEY_SECRET], enforceAppCheck: process.env.ENFORCE_APP_CHECK === 'true' }, async (req) => {
  const phone = req.auth?.token.phone_number;
  if (!req.auth || !phone) throw new HttpsError('unauthenticated', 'Please sign in.');
  const { name, input } = (req.data ?? {}) as { name?: unknown; input?: unknown };
  try { return await callApi(context(req.auth.uid, req.auth.token.admin === true, phone), String(name), input); }
  catch (e) {
    if (e instanceof AppError) throw new HttpsError('failed-precondition', e.message, { code: e.code, ...e.data });
    logger.error('Unexpected error', { name }, e);
    throw new HttpsError('internal', 'Something went wrong. Please try again.');
  }
});
export const razorpayWebhook = onRequest({ secrets: [RAZORPAY_WEBHOOK_SECRET] }, async (req, res) => {
  if (req.method !== 'POST') { res.sendStatus(405); return; }
  res.sendStatus(await handleWebhook(system(), req.rawBody, String(req.headers['x-razorpay-signature'] ?? ''), RAZORPAY_WEBHOOK_SECRET.value()));
});
export const runJob = onTaskDispatched<Job>({ retryConfig: { maxAttempts: 3 } }, async (req) => {
  if (req.data.kind === 'close') await closeSession(system(), req.data);
  else await remind(system(), req.data);
});
export const sweepJob = onSchedule('every 5 minutes', () => sweep(system()));
export const expirePointsJob = onSchedule({ schedule: '30 2 * * *', timeZone: 'Asia/Kolkata' }, () => expirePoints(system()));
