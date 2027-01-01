import { beforeEach, describe, expect, it } from 'vitest';
import { callApi } from '@ekagrata/core';
import { world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); await w.addStudent('dev', { planEndsAt: null }); });

describe('callApi', () => {
  it('ignores a price sent by the browser', async () => {
    await w.settings({ flexiblePassCap: 9 });
    expect(await callApi(w.admin, 'recordPayment', { studentId: 'dev', purpose: 'flexiblePlan', method: 'cash', reason: 'r', requestId: 'q', amountRupees: 1, discountPoints: 9999 })).toMatchObject({ amountRupees: 1000, discountPoints: 0 });
  });
  it.each(['nope', 'constructor', '__proto__', 'expirePoints', 'sweep'])('refuses the operation %s', async (n) => {
    await expect(callApi(w.ctx('dev'), n, {})).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });
  it('refuses bad input', async () => {
    await expect(callApi(w.ctx('dev'), 'claimSeat', { seatId: '../settings/current', qrToken: 'x' })).rejects.toMatchObject({ code: 'BAD_INPUT' });
    await expect(callApi(w.ctx('dev'), 'claimSeat', null)).rejects.toMatchObject({ code: 'BAD_INPUT' });
  });
});
