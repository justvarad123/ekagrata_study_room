import { beforeEach, describe, expect, it } from 'vitest';
import { adjustPoints, checkOut, claimSeat, istDate, recordPayment, releaseSeat, setStudentStatus } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); await w.settings({ flexiblePassCap: 3 }); });

it('never shows one student the ID of another', async () => {
  await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('16:00') });
  const c: any = await claimSeat(w.ctx('bela'), scan('001')); w.clock = at('15:00'); await checkOut(w.ctx('bela'), c);
  expect(JSON.stringify(await w.ledger('asha'))).not.toContain('bela');
});
it('a seat cannot be lent past the end of the plan', async () => {
  await w.addStudent('asha', { category: 'reserved', planEndsAt: at('15:00') });
  await expect(releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('16:00') })).rejects.toMatchObject({ code: 'PLAN_ENDS_FIRST' });
});
it('suspending an owner cancels lent times nobody has taken', async () => {
  const r = await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: at('16:00'), endsAt: at('17:00') });
  await setStudentStatus(w.admin, { studentId: 'asha', status: 'suspended', reason: 'x' });
  expect((await w.release(r.releaseId)).status).toBe('cancelled');
});
it('the same points change sent twice counts once', async () => {
  for (let i = 0; i < 2; i++) await adjustPoints(w.admin, { studentId: 'bela', balance: 'bought', delta: 50, reason: 'r', requestId: 'p1' });
  expect((await w.student('bela')).boughtPoints).toBe(50);
});
it('a plan covers the whole of its last day', async () => {
  await w.addStudent('bela', { planEndsAt: null }); await recordPayment(w.admin, { studentId: 'bela', purpose: 'flexiblePlan', method: 'cash', reason: 'r', requestId: 'x' });
  const end = (await w.student('bela')).planEndsAt!; expect(istDate(end)).toBe('2027-02-05'); expect(istDate(end + 1)).toBe('2027-02-06');
});
it('an owner whose seat is closed for repair can use a regular seat', async () => {
  await w.addSeat('009', { ownerId: 'eva', blocked: true }); await w.addStudent('eva', { category: 'reserved', seatId: '009' }); await w.addSeat('002');
  expect(await claimSeat(w.ctx('eva'), scan('002'))).toMatchObject({ endsAt: at('20:00') });
});
