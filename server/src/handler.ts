import { randomUUID } from 'node:crypto';
import { AppError, callApi, seedDocs, type Ctx, type Store } from '@ekagrata/core';

export interface SignIn { uid: string; email: string; emailVerified: boolean; admin: boolean }
export interface Deps {
  store: Store; notifier: Ctx['notifier']; now(): number;
  /** Who may use the admin screens. This list decides; the sign-in claim only lets the database show them data. */
  adminEmails: string[];
  /** Websites that may call this API from a browser. */
  origins: string[];
  verify(token: string): Promise<SignIn>;
  setAdmin(uid: string, on: boolean): Promise<void>;
}
export const context = (d: Pick<Deps, 'store' | 'notifier' | 'now'>, actorId: string, isAdmin: boolean, email = ''): Ctx =>
  ({ store: d.store, notifier: d.notifier, now: d.now, newId: () => randomUUID(), actorId, isAdmin, email });

/** After signing in: brings the admin claim up to date, and creates the seats the first time an admin arrives. */
async function enter(d: Deps, who: SignIn, admin: boolean) {
  if (admin) await d.store.run(async (tx) => {
    if (await tx.get('settings/current')) return;
    for (const [path, doc] of seedDocs(() => randomUUID().replaceAll('-', ''))) tx.set(path, doc);
  });
  if (who.admin !== admin) await d.setAdmin(who.uid, admin);
  return { admin, changed: who.admin !== admin };
}
/** The one door for browsers. Every change is checked in `core` before it is saved. */
export async function handle(req: Request, d: Deps): Promise<Response> {
  const origin = req.headers.get('origin') ?? '';
  const headers: Record<string, string> = { 'cache-control': 'no-store', vary: 'Origin' };
  if (d.origins.includes(origin)) Object.assign(headers, { 'access-control-allow-origin': origin, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400' });
  const fail = (status: number, code: string, message: string, data: object = {}) => Response.json({ error: { ...data, code, message } }, { status, headers });
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (req.method !== 'POST') return fail(405, 'BAD_INPUT', 'Use POST.');
  const text = await req.text();
  if (text.length > 20_000) return fail(413, 'BAD_INPUT', 'This request is too large.');
  let who: SignIn;
  try {
    who = await d.verify((req.headers.get('authorization') ?? '').replace(/^Bearer /, ''));
    if (!who.email || !who.emailVerified) throw new Error('No verified email');
  } catch { return fail(401, 'NOT_ALLOWED', 'Please sign in again.'); }
  let body: { name?: unknown; input?: unknown };
  try { body = JSON.parse(text) ?? {}; } catch { return fail(400, 'BAD_INPUT', 'This request could not be read.'); }
  const admin = d.adminEmails.includes(who.email.toLowerCase());
  try {
    const result = body.name === 'enter' ? await enter(d, who, admin) : await callApi(context(d, who.uid, admin, who.email), String(body.name), body.input);
    return Response.json({ result }, { headers });
  } catch (e) {
    if (e instanceof AppError) return fail(422, e.code, e.message, e.data);
    console.error('Unexpected error', body.name, e);
    return fail(500, 'UNKNOWN', 'Something went wrong. Please try again.');
  }
}
