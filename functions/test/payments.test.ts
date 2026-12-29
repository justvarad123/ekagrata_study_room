import { beforeEach, describe, expect, it } from 'vitest';
import { adjustPoints, buyDayPass, confirmPayment, createOrder, DAY, expirePoints, istDate, recordCash, sweep } from '@ekagrata/core';
import { at, FAR, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); await w.settings({ flexiblePassCap: 5 }); await w.addStudent('asha', { category: 'reserved', planEndsAt: at('20:00') }); });
const give = (id: string, delta: number) => adjustPoints(w.admin, { studentId: id, balance: 'earned', delta, reason: 'test' });
const paid = (paymentId: string, amountPaise: number) => confirmPayment(w.admin, { paymentId, amountPaise, razorpayPaymentId: 'pay_1' });

describe('renewing a reserved seat', () => {
  it('takes earned points off the fee', async () => {
    await give('asha', 1040);
    const o = await createOrder(w.ctx('asha'), { purpose: 'reservedPlan' });
    expect(o).toMatchObject({ amountRupees: 1296, discountPoints: 1040, orderId: 'order_1' });
    expect(w.orders[0]?.amountPaise).toBe(129600);
    expect((await w.student('asha')).earnedPoints).toBe(0);
    await paid(o.paymentId, 129600);
    expect(istDate((await w.student('asha')).planEndsAt!)).toBe('2027-02-05');
  });
  it('reuses an open order, so points cannot be used twice', async () => {
    await give('asha', 1040);
    const [a, b] = await Promise.all([createOrder(w.ctx('asha'), { purpose: 'reservedPlan' }), createOrder(w.ctx('asha'), { purpose: 'reservedPlan' }).catch(() => null)]);
    const again = await createOrder(w.ctx('asha'), { purpose: 'reservedPlan' });
    expect(again.paymentId).toBe(a.paymentId);
    if (b) expect(b.paymentId).toBe(a.paymentId);
    expect((await w.student('asha')).earnedPoints).toBe(0);
  });
  it('gives points back when an order is not paid within 30 minutes', async () => {
    await give('asha', 1040); const expiry = (await w.list<any>('earnedLots'))[0].expiresAt;
    const o = await createOrder(w.ctx('asha'), { purpose: 'reservedPlan' });
    w.clock += 31 * 60_000; await sweep(w.admin);
    expect((await w.payment(o.paymentId)).status).toBe('expired');
    expect((await w.student('asha')).earnedPoints).toBe(1040);
    expect(await w.list('earnedLots')).toMatchObject([{ remaining: 1040, expiresAt: expiry }]);
  });
  it('still activates a payment that arrives after that', async () => {
    await give('asha', 1040);
    const o = await createOrder(w.ctx('asha'), { purpose: 'reservedPlan' });
    w.clock += 31 * 60_000; await sweep(w.admin); await give('asha', -540);
    await paid(o.paymentId, 129600);
    expect(await w.student('asha')).toMatchObject({ earnedPoints: 0 });
    expect((await w.payment(o.paymentId)).status).toBe('paid');
    expect((await w.list<any>('auditLog')).some((a) => a.action === 'discountShortfall' && a.after.points === 540)).toBe(true);
  });
  it('gives points back at once if the payment company is down', async () => {
    await give('asha', 1040); w.gatewayFails = true;
    await expect(createOrder(w.ctx('asha'), { purpose: 'reservedPlan' })).rejects.toMatchObject({ code: 'PAYMENT_FAILED' });
    expect((await w.student('asha')).earnedPoints).toBe(1040);
  });
  it('needs a reserved seat', async () => {
    await w.addStudent('dev', { category: 'reserved' });
    await expect(createOrder(w.ctx('dev'), { purpose: 'reservedPlan' })).rejects.toMatchObject({ code: 'NO_SEAT' });
    await expect(createOrder(w.ctx('bela'), { purpose: 'reservedPlan' })).rejects.toMatchObject({ code: 'WRONG_CATEGORY' });
  });
});
describe('confirming a payment', () => {
  it('counts the same payment once', async () => {
    await w.addStudent('dev', { planEndsAt: null });
    const o = await createOrder(w.ctx('dev'), { purpose: 'topUp', topUpRupees: 100 });
    await Promise.all([paid(o.paymentId, 10000), paid(o.paymentId, 10000), paid(o.paymentId, 10000)]);
    expect((await w.student('dev')).boughtPoints).toBe(1000);
  });
  it('ignores a wrong amount and records it', async () => {
    const o = await createOrder(w.ctx('bela'), { purpose: 'topUp', topUpRupees: 100 });
    await paid(o.paymentId, 100);
    expect((await w.student('bela')).boughtPoints).toBe(0);
    expect(await w.list('auditLog')).toMatchObject([{ action: 'amountMismatch' }]);
  });
  it.each([99, 100.5, -5, undefined])('refuses a top-up of %s', async (r) => {
    await expect(createOrder(w.ctx('bela'), { purpose: 'topUp', topUpRupees: r })).rejects.toMatchObject({ code: 'BAD_INPUT' });
  });
});
describe('flexible plans', () => {
  it('stop at the limit, except for renewals', async () => {
    await w.settings({ flexiblePassCap: 2 }); // bela and chitra already have plans
    const dev = await w.addStudent('dev', { planEndsAt: null });
    await expect(createOrder(dev, { purpose: 'flexiblePlan' })).rejects.toMatchObject({ code: 'PASSES_SOLD_OUT' });
    expect(await createOrder(w.ctx('bela'), { purpose: 'flexiblePlan' })).toMatchObject({ amountRupees: 1000, discountPoints: 0 });
  });
  it('sell a day pass once a day for 400 points', async () => {
    const dev = await w.addStudent('dev', { planEndsAt: null, boughtPoints: 900 });
    await buyDayPass(dev, {});
    expect(await w.student('dev')).toMatchObject({ boughtPoints: 500, dayPassDate: '2027-01-05' });
    await expect(buyDayPass(dev, {})).rejects.toMatchObject({ code: 'ALREADY_HAVE_PASS' });
    await expect(buyDayPass(await w.addStudent('eva', { planEndsAt: null, boughtPoints: 399 }), {})).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
  });
  it('can be paid in cash through an admin', async () => {
    await give('asha', 100);
    await expect(recordCash(w.ctx('asha'), { studentId: 'asha', purpose: 'reservedPlan', reason: 'x', requestId: 'a' })).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    expect(await recordCash(w.admin, { studentId: 'asha', purpose: 'reservedPlan', reason: 'receipt 12', requestId: 'b' })).toMatchObject({ amountRupees: 1390 });
    expect(istDate((await w.student('asha')).planEndsAt!)).toBe('2027-02-05');
  });
});
describe('points', () => {
  it('spends the oldest first and expires the rest after 60 days', async () => {
    await give('asha', 30); w.clock += 10 * DAY; await give('asha', 50);
    await give('asha', -40);
    expect((await w.list<any>('earnedLots', ['open', '==', true]))).toMatchObject([{ remaining: 40 }]);
    w.clock += 60 * DAY; await expirePoints(w.admin); await expirePoints(w.admin);
    expect((await w.student('asha')).earnedPoints).toBe(0);
    expect((await w.ledger('asha')).filter((e) => e.reason === 'expire')).toHaveLength(1);
  });
  it('does not let expired points reduce a fee before the daily clean-up', async () => {
    await give('asha', 1000); w.clock += 60 * DAY;
    expect(await createOrder(w.ctx('asha'), { purpose: 'reservedPlan' })).toMatchObject({ discountPoints: 0 });
  });
  it('cannot go below zero', async () => {
    await expect(give('asha', -1)).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
    await expect(adjustPoints(w.admin, { studentId: 'bela', balance: 'bought', delta: -1, reason: 'x' })).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
  });
});
void FAR;
