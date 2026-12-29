import { createHmac } from 'node:crypto';
import { beforeEach, describe, expect, it } from 'vitest';
import { callApi, createOrder } from '@ekagrata/core';
import { handleWebhook } from '../src/webhook';
import { world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); await w.addStudent('dev', { planEndsAt: null }); });

describe('callApi', () => {
  it('ignores a price sent by the browser', async () => {
    await w.settings({ flexiblePassCap: 9 });
    expect(await callApi(w.ctx('dev'), 'createOrder', { purpose: 'flexiblePlan', amountRupees: 1, discountPoints: 9999 })).toMatchObject({ amountRupees: 1000, discountPoints: 0 });
  });
  it.each(['nope', 'constructor', '__proto__', 'confirmPayment', 'sweep'])('refuses the operation %s', async (n) => {
    await expect(callApi(w.ctx('dev'), n, {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('refuses bad input', async () => {
    await expect(callApi(w.ctx('dev'), 'claimSeat', { seatId: '../settings/current', qrToken: 'x' })).rejects.toMatchObject({ code: 'BAD_INPUT' });
    await expect(callApi(w.ctx('dev'), 'claimSeat', null)).rejects.toMatchObject({ code: 'BAD_INPUT' });
  });
});
describe('handleWebhook', () => {
  const secret = 'whsec';
  const event = (receipt: string, amount: number, event = 'order.paid') => Buffer.from(JSON.stringify({ event, payload: { order: { entity: { receipt, amount_paid: amount } }, payment: { entity: { id: 'pay_9' } } } }));
  const sign = (b: Buffer, s = secret) => createHmac('sha256', s).update(b).digest('hex');
  const order = () => createOrder(w.ctx('dev'), { purpose: 'topUp', topUpRupees: 100 });
  it('adds points for a signed payment, once, with no help from the browser', async () => {
    const b = event((await order()).paymentId, 10000);
    expect(await handleWebhook(w.admin, b, sign(b), secret)).toBe(200);
    expect(await handleWebhook(w.admin, b, sign(b), secret)).toBe(200);
    expect((await w.student('dev')).boughtPoints).toBe(1000);
  });
  it('refuses a bad, missing or empty-secret signature', async () => {
    const b = event((await order()).paymentId, 10000);
    expect(await handleWebhook(w.admin, b, sign(b, 'other'), secret)).toBe(400);
    expect(await handleWebhook(w.admin, b, '', secret)).toBe(400);
    expect(await handleWebhook(w.admin, b, sign(b, ''), '')).toBe(400);
    expect((await w.student('dev')).boughtPoints).toBe(0);
  });
  it('accepts and ignores other events and unknown orders', async () => {
    const a = event((await order()).paymentId, 10000, 'payment.failed'), b = event('gone', 1);
    expect(await handleWebhook(w.admin, a, sign(a), secret)).toBe(200);
    expect(await handleWebhook(w.admin, b, sign(b), secret)).toBe(200);
    expect((await w.student('dev')).boughtPoints).toBe(0);
  });
});
