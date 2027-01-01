import { beforeEach, describe, expect, it } from 'vitest';
import type { SeatMap } from '@ekagrata/core';
import { handle, type Deps } from '../src/handler';
import { world, World } from './world';
import { MemoryStore } from '@ekagrata/core';
let w: World, claims: Record<string, boolean>, d: Deps;
const SITE = 'https://ekagrata-study-room.web.app';
beforeEach(async () => {
  w = await world(); claims = {};
  d = { store: w.store, notifier: { send: async () => [] }, adminEmails: ['owner@example.com'], origins: [SITE], now: () => w.clock,
    verify: async (t) => { if (!t.startsWith('ok-')) throw new Error('bad'); const id = t.slice(3); return { uid: id, email: `${id}@example.com`, emailVerified: id !== 'unverified', admin: claims[id] ?? false }; },
    setAdmin: async (uid, on) => { claims[uid] = on; } };
});
const call = async (name: string, input: unknown, token = 'ok-bela', o: RequestInit = {}) => {
  const r = await handle(new Request('https://api.example/api', { method: 'POST', headers: { origin: SITE, authorization: `Bearer ${token}`, 'content-type': 'application/json' }, body: JSON.stringify({ name, input }), ...o }), d);
  return { status: r.status, headers: r.headers, body: r.status === 204 ? null : await r.json() };
};
it('runs an operation for a signed-in student', async () => {
  await w.addSeat('002'); const r = await call('claimSeat', { seatId: '002', qrToken: 'qr-002' });
  expect(r.status).toBe(200); expect(r.body.result).toMatchObject({ kind: 'session' }); expect(r.headers.get('access-control-allow-origin')).toBe(SITE);
});
it('answers the browser check only for this website', async () => {
  const check = (origin: string) => handle(new Request('https://api.example/api', { method: 'OPTIONS', headers: { origin } }), d);
  expect((await check(SITE)).headers.get('access-control-allow-origin')).toBe(SITE);
  expect((await check('https://evil.example')).headers.get('access-control-allow-origin')).toBeNull();
});
it('refuses missing, bad and unverified sign-ins', async () => {
  for (const t of ['', 'nope', 'ok-unverified']) expect((await call('buyDayPass', {}, t)).status).toBe(401);
});
it('explains a refusal and hides unexpected errors', async () => {
  expect((await call('claimSeat', { seatId: '001', qrToken: 'qr-001' })).body.error).toMatchObject({ code: 'SEAT_NOT_AVAILABLE' });
  d.store = { run: async () => { throw new Error('secret detail'); } };
  const r = await call('buyDayPass', {}); expect(r.status).toBe(500); expect(JSON.stringify(r.body)).not.toContain('secret');
});
it('refuses broken and oversized requests', async () => {
  expect((await call('x', {}, 'ok-bela', { body: '{' })).status).toBe(400);
  expect((await call('x', 'a'.repeat(30_000))).status).toBe(413);
  expect((await handle(new Request('https://api.example/api'), d)).status).toBe(405);
});
describe('admins', () => {
  it('are decided by the email list, never by an old claim', async () => {
    claims.bela = true; expect((await call('blockSeat', { seatId: '001', blocked: true, reason: 'x' })).body.error.code).toBe('NOT_ALLOWED');
    expect((await call('blockSeat', { seatId: '001', blocked: true, reason: 'x' }, 'ok-owner')).status).toBe(200);
  });
  it('get access when they sign in, and lose it when removed from the list', async () => {
    expect((await call('enter', {}, 'ok-owner')).body.result).toEqual({ admin: true, changed: true }); expect(claims.owner).toBe(true);
    expect((await call('enter', {}, 'ok-owner')).body.result).toEqual({ admin: true, changed: false });
    d.adminEmails = []; expect((await call('enter', {}, 'ok-owner')).body.result).toEqual({ admin: false, changed: true }); expect(claims.owner).toBe(false);
  });
  it('create the 150 seats on the first sign-in, once', async () => {
    d.store = new MemoryStore(); const v = new World(d.store);
    expect((await call('enter', {})).body.result.admin).toBe(false); expect(await v.list('seats')).toHaveLength(0);
    await call('enter', {}, 'ok-owner'); const token = (await v.seat('001')).qrToken; await call('enter', {}, 'ok-owner');
    expect(await v.list('seats')).toHaveLength(150); expect((await v.seat('001')).qrToken).toBe(token);
    expect(Object.keys((await v.doc<SeatMap>('public/map')).seats)).toHaveLength(150);
  });
});
