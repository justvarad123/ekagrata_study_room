import { beforeEach, describe, expect, it } from 'vitest';
import { adjustPoints, cancelOrder, checkOut, claimSeat, clearFlag, confirmPayment, createOrder, DAY, istDate, recordCash, releaseSeat, setStudentStatus, sweep, type AuditEntry } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); await w.settings({ flexiblePassCap: 3 }); });
const give = (delta: number) => adjustPoints(w.admin, { studentId: 'asha', balance: 'earned', delta, reason: 'test' });
const order = (who = 'asha') => createOrder(w.ctx(who), { purpose: who === 'asha' ? 'reservedPlan' : 'flexiblePlan' });
const pay = (o: { paymentId: string; amountRupees: number }) => confirmPayment(w.admin, { paymentId: o.paymentId, amountPaise: o.amountRupees * 100, razorpayPaymentId: 'p' });
const flags = () => w.list<AuditEntry>('auditLog', ['flag', '==', true]);
const late = async () => { w.clock += 31 * 60_000; await sweep(w.admin); };

describe('points used twice through old payment windows', () => {
  it('are owed back, and added to the next fee', async () => {
    await give(2800); const a = await order(); await late(); const b = await order();
    expect([a.amountRupees, b.amountRupees]).toEqual([1120, 1120]);
    await pay(a); await pay(b);
    expect(await w.student('asha')).toMatchObject({ earnedPoints: 0, owedPoints: 2800 });
    expect((await flags()).map((f) => f.action)).toEqual(['discountShortfall']);
    const c = await order(); expect(c.amountRupees).toBe(1680); await pay(c);
    expect((await w.student('asha')).owedPoints).toBe(0);
  });
  it('are repaid from new points before the owner can use them', async () => {
    await give(100); const a = await order(); await late(); await give(-100); await pay(a);
    expect((await w.student('asha')).owedPoints).toBe(100);
    await give(130);
    expect(await w.student('asha')).toMatchObject({ earnedPoints: 30, owedPoints: 0 });
    expect((await w.ledger('asha')).reduce((n, e) => n + e.delta, 0)).toBe(30);
  });
});
describe('after an abandoned payment', () => {
  it('cash still gets the discount', async () => {
    await give(2800); await order();
    expect(await recordCash(w.admin, { studentId: 'asha', purpose: 'reservedPlan', reason: 'r', requestId: 'c1' })).toMatchObject({ amountRupees: 1120 });
  });
  it('a new order after 30 minutes still gets the discount', async () => {
    await give(2800); await order(); w.clock += 31 * 60_000;
    expect(await order()).toMatchObject({ amountRupees: 1120, discountPoints: 2800 });
  });
  it('the student can cancel and get the points back', async () => {
    await give(1040); const o = await order();
    await expect(cancelOrder(w.ctx('bela'), o)).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    await cancelOrder(w.ctx('asha'), o);
    expect((await w.student('asha')).earnedPoints).toBe(1040);
  });
});
it('unpaid orders count towards the flexible limit', async () => {
  for (const id of ['d1', 'd2']) await w.addStudent(id, { planEndsAt: null }); // bela and chitra hold plans; the limit is 3
  await order('d1'); await order('d1');
  await expect(order('d2')).rejects.toMatchObject({ code: 'PASSES_SOLD_OUT' });
});
it('flags a late payment that goes over the limit, but honours it', async () => {
  for (const id of ['d1', 'd2']) await w.addStudent(id, { planEndsAt: null });
  const a = await order('d1'); await late(); const b = await order('d2'); await pay(b); await pay(a);
  expect((await w.student('d1')).planEndsAt).not.toBeNull();
  const [f] = await flags(); expect(f?.action).toBe('overPassLimit');
  await clearFlag(w.admin, { auditId: f!.id }); expect(await flags()).toHaveLength(0);
});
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
it('the same cash entry or points change sent twice counts once', async () => {
  const cash = { studentId: 'bela', purpose: 'topUp' as const, topUpRupees: 100, reason: 'r', requestId: 'same' };
  const [a, b] = [await recordCash(w.admin, cash), await recordCash(w.admin, cash)];
  expect(b).toEqual(a); expect((await w.student('bela')).boughtPoints).toBe(1000);
  for (let i = 0; i < 2; i++) await adjustPoints(w.admin, { studentId: 'bela', balance: 'bought', delta: 50, reason: 'r', requestId: 'p1' });
  expect((await w.student('bela')).boughtPoints).toBe(1050);
});
it('a plan covers the whole of its last day', async () => {
  await w.addStudent('bela', { planEndsAt: null }); await recordCash(w.admin, { studentId: 'bela', purpose: 'flexiblePlan', reason: 'r', requestId: 'x' });
  const end = (await w.student('bela')).planEndsAt!; expect(istDate(end)).toBe('2027-02-05'); expect(istDate(end + 1)).toBe('2027-02-06');
});
it('an owner whose seat is closed for repair can use a regular seat', async () => {
  await w.addSeat('009', { ownerId: 'eva', blocked: true }); await w.addStudent('eva', { category: 'reserved', seatId: '009' }); await w.addSeat('002');
  expect(await claimSeat(w.ctx('eva'), scan('002'))).toMatchObject({ endsAt: at('20:00') });
});
void DAY;
