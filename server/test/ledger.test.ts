import { expect, it } from 'vitest';
import { adjustPoints, buyDayPass, cancelRelease, checkOut, claimSeat, expirePoints, recordPayment, releaseSeat, report, tick, type Student } from '@ekagrata/core';
import { at, scan, world } from './world';

it('every balance equals the sum of its ledger after 200 random operations', async () => {
  const w = await world(); await w.settings({ flexiblePassCap: 5 }); await w.addSeat('002');
  await w.addStudent('dev', { planEndsAt: null });
  let seed = 42;
  const rnd = (n: number) => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const ok = async (p: Promise<unknown>) => { try { return await p; } catch (e: any) { if (e.name !== 'AppError') throw e; return null; } };
  w.clock = at('08:00');
  for (let i = 0; i < 200; i++) {
    w.clock += rnd(4) * 10 * 60_000;
    if (new Date(w.clock + 330 * 60_000).getUTCHours() >= 20) w.clock += 12 * 3_600_000;
    const who = ['asha', 'bela', 'dev'][rnd(3)]!, ctx = w.ctx(who), s = await w.student(who);
    switch (rnd(9)) {
      case 0: await ok(releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: Math.ceil((w.clock + 1) / 1_800_000) * 1_800_000 + rnd(4) * 1_800_000 })); break;
      case 1: case 2: await ok(claimSeat(ctx, scan(rnd(2) ? '001' : '002', 30 * (1 + rnd(4))))); break;
      case 3: if (s.activeSessionId) await ok(checkOut(ctx, { sessionId: s.activeSessionId })); break;
      case 4: await ok(recordPayment(w.admin, { studentId: who, purpose: who === 'asha' ? 'reservedPlan' : 'topUp', topUpRupees: 100, method: 'cash', reason: 'r', requestId: `q${i}` })); break;
      case 5: await ok(adjustPoints(w.admin, { studentId: who, balance: rnd(2) ? 'earned' : 'bought', delta: rnd(200) - 80, reason: 'r' })); break;
      case 6: await ok(buyDayPass(ctx, {})); break;
      case 7: await tick(w.admin); if (!rnd(4)) await expirePoints(w.admin); break;
      case 8: { const r = (await w.list<any>('releases', ['status', '==', 'active']))[0]; if (r) await ok(cancelRelease(w.ctx('asha'), { releaseId: r.id })); }
    }
  }
  for (const s of await w.list<Student>('students')) {
    const l = await w.ledger(s.id), sum = (b: string) => l.filter((e) => e.balance === b).reduce((n, e) => n + e.delta, 0);
    expect({ id: s.id, earned: s.earnedPoints, bought: s.boughtPoints, held: s.heldPoints }).toEqual({ id: s.id, earned: sum('earned'), bought: sum('bought'), held: sum('held') });
    expect(Math.min(s.earnedPoints, s.boughtPoints, s.heldPoints)).toBeGreaterThanOrEqual(0);
    const lots = await w.list<any>('earnedLots', ['studentId', '==', s.id]);
    expect(lots.reduce((n: number, x: any) => n + x.remaining, 0)).toBe(s.earnedPoints);
  }
  expect((await w.list('sessions')).length).toBeGreaterThan(5);
  const days = await w.list<any>('stats'), sum = (k: string) => days.reduce((n, d) => n + (d[k] ?? 0), 0);
  expect(sum('pointsEarned')).toBe((await w.list<any>('pointsLedger', ['reason', '==', 'earn'])).reduce((n, e) => n + e.delta, 0));
  expect(sum('incomeRupees')).toBe((await w.list<any>('payments')).reduce((n, p) => n + p.amountRupees, 0));
  expect(sum('minutesReleased') * 60_000).toBe((await w.list<any>('releases')).reduce((n, r) => n + (r.endedAt ?? r.endsAt) - r.startsAt, 0));
});
it('reports income, reuse and points owed', async () => {
  const w = await world();
  await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('18:00') });
  const c: any = await claimSeat(w.ctx('bela'), scan('001')); w.clock = at('15:30'); await checkOut(w.ctx('bela'), c);
  await recordPayment(w.admin, { studentId: 'bela', purpose: 'topUp', topUpRupees: 200, method: 'upi', reason: 'r', requestId: 'q' });
  const r = await report(w.admin, { from: '2027-01-05', to: '2027-01-05' });
  expect(r).toMatchObject({ incomeRupees: 200, pointsEarned: 15, hoursReleased: 4, hoursReused: 1.5, visits: 1, attendance: [] });
  expect(r.payments).toMatchObject([{ name: 'bela', amountRupees: 200 }]);
  expect((await report(w.admin, { from: '2027-01-05', to: '2027-01-05', attendance: true })).attendance).toMatchObject([{ name: 'bela', seatId: '001', date: '2027-01-05' }]);
  await expect(report(w.ctx('bela'), { from: '2027-01-05', to: '2027-01-05' })).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
});
it('counts only the hours a cancelled seat was really lent', async () => {
  const w = await world();
  const r = await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('18:00') }); w.clock = at('15:00'); await cancelRelease(w.ctx('asha'), r);
  await cancelRelease(w.ctx('asha'), await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: at('16:00'), endsAt: at('18:00') }));
  expect((await w.stats()).minutesReleased).toBe(60);
});
