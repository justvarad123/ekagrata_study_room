import { beforeEach, describe, expect, it } from 'vitest';
import { adjustPoints, buyDayPass, DAY, expirePoints, istDate, recordPayment, type ApiInput, type Payment } from '@ekagrata/core';
import { at, world, type World } from './world';
let w: World, n = 0;
beforeEach(async () => { w = await world(); await w.settings({ flexiblePassCap: 5 }); await w.addStudent('asha', { category: 'reserved', planEndsAt: at('20:00') }); });
const give = (id: string, delta: number) => adjustPoints(w.admin, { studentId: id, balance: 'earned', delta, reason: 'test' });
type In = ApiInput<'recordPayment'>;
const pay = (studentId: string, purpose: In['purpose'], o: Partial<In> = {}) => recordPayment(w.admin, { studentId, purpose, method: 'cash', reason: 'receipt', requestId: `r${++n}`, ...o });

describe('recording a fee', () => {
  it('takes earned points off a reserved month', async () => {
    await give('asha', 1040);
    const p = await pay('asha', 'reservedPlan', { method: 'upi', expectedRupees: 1296 });
    expect(p).toMatchObject({ amountRupees: 1296, discountPoints: 1040 });
    expect(await w.doc<Payment>(`payments/${p.paymentId}`)).toMatchObject({ method: 'upi', amountRupees: 1296, paidAt: at('14:00') });
    expect((await w.student('asha')).earnedPoints).toBe(0);
    expect(istDate((await w.student('asha')).planEndsAt!)).toBe('2027-02-05');
    expect(await w.list('auditLog', ['action', '==', 'recordPayment'])).toHaveLength(1);
  });
  it('takes off 20% at most', async () => { await give('asha', 9999); expect(await pay('asha', 'reservedPlan')).toMatchObject({ amountRupees: 1120, discountPoints: 2800 }); });
  it('uses the same points for one month only', async () => {
    await give('asha', 2800);
    expect((await Promise.all([pay('asha', 'reservedPlan'), pay('asha', 'reservedPlan')])).map((p) => p.amountRupees).sort()).toEqual([1120, 1400]);
  });
  it('is refused if the amount is not what the admin was shown', async () => {
    await give('asha', 100);
    await expect(pay('asha', 'reservedPlan', { expectedRupees: 1400 })).rejects.toMatchObject({ code: 'AMOUNT_CHANGED', data: { amountRupees: 1390 } });
    expect((await w.student('asha')).earnedPoints).toBe(100);
  });
  it('is for admins only', async () => {
    await expect(recordPayment(w.ctx('asha'), { studentId: 'asha', purpose: 'reservedPlan', method: 'cash', reason: 'x', requestId: 'x' })).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
  });
  it('needs a reserved seat and the right type of student', async () => {
    await w.addStudent('dev', { category: 'reserved' });
    await expect(pay('dev', 'reservedPlan')).rejects.toMatchObject({ code: 'NO_SEAT' });
    await expect(pay('bela', 'reservedPlan')).rejects.toMatchObject({ code: 'WRONG_CATEGORY' });
    await expect(pay('asha', 'flexiblePlan')).rejects.toMatchObject({ code: 'WRONG_CATEGORY' });
  });
  it('counts the same entry once', async () => {
    const [a, b] = [await pay('bela', 'topUp', { topUpRupees: 100, requestId: 'same' }), await pay('bela', 'topUp', { topUpRupees: 100, requestId: 'same' })];
    expect(b).toEqual(a); expect((await w.student('bela')).boughtPoints).toBe(1000);
  });
  it.each([99, 100.5, -5, undefined])('refuses points for ₹%s', async (r) => { await expect(pay('bela', 'topUp', { topUpRupees: r })).rejects.toMatchObject({ code: 'BAD_INPUT' }); });
});
describe('flexible plans', () => {
  it('stop at the limit, except for renewals', async () => {
    await w.settings({ flexiblePassCap: 2 }); // bela and chitra already have plans
    await w.addStudent('dev', { planEndsAt: null });
    await expect(pay('dev', 'flexiblePlan')).rejects.toMatchObject({ code: 'PASSES_SOLD_OUT' });
    expect(await pay('bela', 'flexiblePlan')).toMatchObject({ amountRupees: 1000, discountPoints: 0 });
  });
  it('sell a day pass once a day for 400 points', async () => {
    const dev = await w.addStudent('dev', { planEndsAt: null, boughtPoints: 900 });
    await buyDayPass(dev, {});
    expect(await w.student('dev')).toMatchObject({ boughtPoints: 500, dayPassDate: '2027-01-05' });
    await expect(buyDayPass(dev, {})).rejects.toMatchObject({ code: 'ALREADY_HAVE_PASS' });
    await expect(buyDayPass(await w.addStudent('eva', { planEndsAt: null, boughtPoints: 399 }), {})).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
  });
});
describe('points', () => {
  it('spends the oldest first and expires the rest after 60 days', async () => {
    await give('asha', 30); w.clock += 10 * DAY; await give('asha', 50); await give('asha', -40);
    expect(await w.list<any>('earnedLots', ['open', '==', true])).toMatchObject([{ remaining: 40 }]);
    w.clock += 60 * DAY; await expirePoints(w.admin); await expirePoints(w.admin);
    expect((await w.student('asha')).earnedPoints).toBe(0);
    expect((await w.ledger('asha')).filter((e) => e.reason === 'expire')).toHaveLength(1);
  });
  it('does not let expired points reduce a fee before the daily clean-up', async () => {
    await give('asha', 1000); w.clock += 60 * DAY; expect(await pay('asha', 'reservedPlan')).toMatchObject({ discountPoints: 0 });
  });
  it('cannot go below zero', async () => {
    await expect(give('asha', -1)).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
    await expect(adjustPoints(w.admin, { studentId: 'bela', balance: 'bought', delta: -1, reason: 'x' })).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
  });
});
