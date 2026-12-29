import { beforeEach, expect, it } from 'vitest';
import { cancelRelease, claimSeat, DAY, releaseSeat, type PublicSeat } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); });
const release = (from: number | 'now', to: number, who = w.ctx('asha')) => releaseSeat(who, { seatId: '001', startsAt: from, endsAt: to });

it('lets the owner release from now until later today', async () => {
  const { releaseId } = await release('now', at('16:00'));
  expect(await w.release(releaseId)).toMatchObject({ ownerId: 'asha', startsAt: at('14:00'), endsAt: at('16:00'), status: 'active' });
  expect(await w.doc<PublicSeat>('publicSeats/001')).toMatchObject({ releaseStartsAt: at('14:00'), releaseEndsAt: at('16:00') });
});
it('lets an admin release for the owner, and nobody else', async () => {
  await release('now', at('16:00'), w.admin);
  await expect(release(at('17:00'), at('18:00'), w.ctx('bela'))).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});
it.each([
  ['an end off the half hour', 'now', at('16:10')],
  ['a start off the half hour', at('15:10'), at('16:00')],
  ['an end in the past', 'now', at('13:00')],
  ['a start in the past', at('13:00'), at('16:00')],
  ['time after closing', 'now', at('20:30')],
  ['two days', at('19:00'), at('10:00', '2027-01-06')],
  ['more than 7 days ahead', at('15:00') + 7 * DAY, at('16:00') + 7 * DAY],
] as const)('refuses %s', async (_n, from, to) => { await expect(release(from, to)).rejects.toMatchObject({ code: 'BAD_TIME' }); });
it('refuses overlaps but allows back-to-back releases', async () => {
  await release(at('15:00'), at('16:00'));
  await expect(release(at('15:30'), at('17:00'))).rejects.toMatchObject({ code: 'OVERLAP' });
  await release(at('16:00'), at('17:00'));
});
it('accepts only one of two simultaneous overlapping releases', async () => {
  const r = await Promise.allSettled([release(at('15:00'), at('16:00')), release(at('15:30'), at('16:30'))]);
  expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
});
it('needs an active plan', async () => {
  await w.addStudent('asha', { category: 'reserved', planEndsAt: at('10:00') });
  await expect(release('now', at('16:00'))).rejects.toMatchObject({ code: 'NO_PLAN' });
});
it('can be cancelled until someone claims it, then only by an admin', async () => {
  const a = await release('now', at('15:00'));
  await cancelRelease(w.ctx('asha'), a);
  expect((await w.release(a.releaseId)).status).toBe('cancelled');
  expect((await w.doc<PublicSeat>('publicSeats/001')).releaseEndsAt).toBeNull();

  const b = await release('now', at('16:00'));
  const c = await claimSeat(w.ctx('bela'), scan('001'));
  await expect(cancelRelease(w.ctx('asha'), b)).rejects.toMatchObject({ code: 'RELEASE_CLAIMED' });
  await expect(cancelRelease(w.ctx('bela'), b)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  w.clock = at('15:00');
  await cancelRelease(w.admin, b);
  expect(await w.session(c.kind === 'session' ? c.sessionId : '')).toMatchObject({ status: 'closed', earnedPoints: 10 });
  expect((await w.seat('001')).occupiedUntil).toBe(0);
});
