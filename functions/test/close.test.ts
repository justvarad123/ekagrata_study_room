import { beforeEach, describe, expect, it } from 'vitest';
import { checkOut, claimSeat, closeSession, DAY, endSession, releaseSeat, remind, saveFcmToken, sweep, type EarnedLot } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World, releaseId: string;
beforeEach(async () => { w = await world(); releaseId = (await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('16:00') })).releaseId; });
const sit = async (who = 'bela', minutes?: number, seat = '001') => {
  const c = await claimSeat(w.ctx(who), scan(seat, minutes));
  if (c.kind !== 'session') throw new Error('expected a session');
  return { sessionId: c.sessionId };
};
describe('checking out', () => {
  it('pays the owner for the time used and frees the seat until the return time', async () => {
    const s = await sit(); w.clock = at('15:00'); await checkOut(w.ctx('bela'), s);
    expect((await w.student('asha')).earnedPoints).toBe(10);
    expect(await w.list<EarnedLot>('earnedLots')).toMatchObject([{ studentId: 'asha', remaining: 10, expiresAt: at('15:00') + 60 * DAY }]);
    expect(await claimSeat(w.ctx('chitra'), scan('001'))).toMatchObject({ endsAt: at('16:00') });
  });
  it('charges started half hours and refunds the rest', async () => {
    await w.addStudent('dev', { planEndsAt: null, boughtPoints: 100 });
    const s = await sit('dev', 120); w.clock = at('15:01'); await checkOut(w.ctx('dev'), s);
    expect(await w.student('dev')).toMatchObject({ boughtPoints: 25, heldPoints: 0 });
    expect((await w.session(s.sessionId)).chargedPoints).toBe(75);
  });
  it('earns nobody anything on an unallocated seat', async () => {
    await w.addSeat('002'); const s = await sit('bela', undefined, '002'); w.clock = at('17:00'); await checkOut(w.ctx('bela'), s);
    expect(await w.list('earnedLots')).toHaveLength(0);
  });
  it('is refused for someone else\'s visit', async () => {
    const s = await sit(); await expect(checkOut(w.ctx('chitra'), s)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });
  it('settles once when tapped twice or racing with the closing job', async () => {
    await w.addStudent('dev', { planEndsAt: null, boughtPoints: 100 });
    const s = await sit('dev', 120); w.clock = at('16:00');
    await Promise.all([checkOut(w.ctx('dev'), s), checkOut(w.ctx('dev'), s), closeSession(w.admin, s), closeSession(w.admin, s)]);
    expect((await w.student('asha')).earnedPoints).toBe(20);
    expect((await w.ledger('asha')).filter((e) => e.reason === 'earn')).toHaveLength(1);
    expect((await w.ledger('dev')).map((e) => e.reason).sort()).toEqual(['charge', 'hold', 'hold']);
  });
});
describe('when time runs out', () => {
  it('returns the seat, stops earning and alerts the admin', async () => {
    await w.put('admins/admin', { id: 'admin', fcmTokens: ['adm'] });
    const s = await sit(); w.clock = at('16:07'); await closeSession(w.admin, s);
    expect(await w.session(s.sessionId)).toMatchObject({ status: 'overstayed', endedAt: at('16:00'), earnedPoints: 20 });
    expect(await w.seat('001')).toMatchObject({ sessionId: null, occupiedUntil: 0 });
    expect(w.sent.some((m) => m.tokens.includes('adm') && m.body.includes('001'))).toBe(true);
    await checkOut(w.ctx('bela'), s);
    expect((await w.session(s.sessionId)).status).toBe('closed');
    expect((await w.student('asha')).earnedPoints).toBe(20);
  });
  it('does nothing before the end', async () => {
    const s = await sit(); w.clock = at('15:59'); await closeSession(w.admin, s);
    expect((await w.session(s.sessionId)).status).toBe('active');
  });
  it('is caught by the sweep if the job never ran', async () => {
    const s = await sit(); w.clock = at('16:04'); await sweep(w.admin);
    expect((await w.session(s.sessionId)).status).toBe('overstayed');
    expect((await w.release(releaseId)).status).toBe('ended');
  });
  it('lets an admin end a visit, with a reason on record', async () => {
    const s = await sit(); w.clock = at('15:00');
    await expect(endSession(w.ctx('asha'), { ...s, reason: 'x' })).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await endSession(w.admin, { ...s, reason: 'false claim' });
    expect((await w.session(s.sessionId)).status).toBe('closed');
    expect(await w.list('auditLog')).toMatchObject([{ action: 'endSession', reason: 'false claim' }]);
  });
});
describe('reminders', () => {
  it('are scheduled 15 and 5 minutes before the end, skipping past times', async () => {
    const s = await sit();
    expect(w.jobs.map((j) => j.at)).toEqual([at('15:45'), at('15:55'), at('16:00')]);
    await checkOut(w.ctx('bela'), s); w.jobs = []; w.clock = at('15:50');
    await sit('chitra');
    expect(w.jobs.map((j) => j.at)).toEqual([at('15:55'), at('16:00')]);
  });
  it('go to the seated student and drop dead phones', async () => {
    await saveFcmToken(w.ctx('bela'), { token: 'good' }); await saveFcmToken(w.ctx('bela'), { token: 'dead' }); w.deadTokens = ['dead'];
    const s = await sit(); w.clock = at('15:45'); await remind(w.admin, { ...s, minutesLeft: 15 });
    expect(w.sent[0]?.body).toBe('Seat 001 is due back in 15 minutes, at 4:00 PM.');
    expect((await w.student('bela')).fcmTokens).toEqual(['good']);
  });
  it('are not sent after checkout', async () => {
    await saveFcmToken(w.ctx('bela'), { token: 'good' });
    const s = await sit(); await checkOut(w.ctx('bela'), s); await remind(w.admin, { ...s, minutesLeft: 15 });
    expect(w.sent).toHaveLength(0);
  });
});
