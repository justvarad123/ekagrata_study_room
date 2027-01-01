import { beforeEach, describe, expect, it } from 'vitest';
import { claimSeat, releaseSeat, type Attendance } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); });
const release = (to = at('16:00')) => releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: to });
const hourly = (id: string, points: number) => w.addStudent(id, { planEndsAt: null, boughtPoints: points });

describe('who can sit where', () => {
  it('seats a flexible student until the return time', async () => {
    await release();
    expect(await claimSeat(w.ctx('bela'), scan('001'))).toMatchObject({ kind: 'session', planUsed: 'monthly', endsAt: at('16:00'), heldPoints: 0 });
    expect((await w.seat('001')).occupiedUntil).toBe(at('16:00'));
  });
  it('seats a student at an unallocated seat until closing', async () => {
    await w.addSeat('002');
    expect(await claimSeat(w.ctx('bela'), scan('002'))).toMatchObject({ endsAt: at('20:00') });
  });
  it('refuses a reserved seat that was not released', async () => {
    await expect(claimSeat(w.ctx('bela'), scan('001'))).rejects.toMatchObject({ code: 'SEAT_NOT_AVAILABLE' });
  });
  it('refuses a release that has not started', async () => {
    await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: at('15:00'), endsAt: at('16:00') });
    await expect(claimSeat(w.ctx('bela'), scan('001'))).rejects.toMatchObject({ code: 'SEAT_NOT_AVAILABLE' });
  });
  it('fills unallocated seats before released ones', async () => {
    await w.addSeat('002'); await release();
    await expect(claimSeat(w.ctx('bela'), scan('001'))).rejects.toMatchObject({ code: 'OPEN_SEATS_FIRST' });
    await claimSeat(w.ctx('bela'), scan('002'));
    await claimSeat(w.ctx('chitra'), scan('001'));
  });
  it('ignores blocked seats when deciding that', async () => {
    await w.addSeat('002', { blocked: true }); await release();
    await claimSeat(w.ctx('bela'), scan('001'));
  });
  it.each([
    ['a wrong QR code', 'BAD_QR', async () => claimSeat(w.ctx('bela'), { seatId: '001', qrToken: 'nope' })],
    ['a blocked seat', 'SEAT_BLOCKED', async () => { await w.addSeat('003', { blocked: true }); return claimSeat(w.ctx('bela'), scan('003')); }],
    ['a suspended student', 'SUSPENDED', async () => claimSeat(await w.addStudent('bela', { status: 'suspended' }), scan('001'))],
    ['a student awaiting approval', 'NOT_APPROVED', async () => claimSeat(await w.addStudent('bela', { status: 'pending' }), scan('001'))],
    ['a claim after closing', 'CLOSED_NOW', async () => { w.clock = at('20:00'); return claimSeat(w.ctx('bela'), scan('001')); }],
    ['a claim before opening', 'CLOSED_NOW', async () => { w.clock = at('07:59'); return claimSeat(w.ctx('bela'), scan('001')); }],
  ])('refuses %s', async (_n, code, run) => { await expect(run()).rejects.toMatchObject({ code }); });
  it('allows one seat at a time', async () => {
    await w.addSeat('002'); await w.addSeat('003');
    await claimSeat(w.ctx('bela'), scan('002'));
    await expect(claimSeat(w.ctx('bela'), scan('003'))).rejects.toMatchObject({ code: 'ALREADY_SEATED' });
  });
});
describe('racing for a seat', () => {
  it('gives a seat to exactly one of 50 simultaneous scans', async () => {
    await release();
    const ids = Array.from({ length: 50 }, (_, i) => `s${i}`);
    await Promise.all(ids.map((id) => w.addStudent(id)));
    const r = await Promise.allSettled(ids.map((id) => claimSeat(w.ctx(id), scan('001'))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
    for (const x of r) if (x.status === 'rejected') expect(['SEAT_TAKEN', 'BUSY']).toContain(x.reason.code);
    expect(await w.list('sessions')).toHaveLength(1);
  });
  it('gives a student one seat when they scan two at once', async () => {
    await w.addSeat('002'); await w.addSeat('003');
    const r = await Promise.allSettled(['002', '003'].map((s) => claimSeat(w.ctx('bela'), scan(s))));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(1);
  });
  it('frees a seat at its end time with no background job', async () => {
    await release(); const first = await claimSeat(w.ctx('bela'), scan('001'));
    w.clock = at('16:00');
    await release(at('18:00'));
    expect(await claimSeat(w.ctx('chitra'), scan('001'))).toMatchObject({ endsAt: at('18:00') });
    expect(await w.session(first.kind === 'session' ? first.sessionId : '')).toMatchObject({ status: 'overstayed', earnedPoints: 20 });
    expect((await w.student('asha')).earnedPoints).toBe(20);
  });
  it('lets a student whose time ran out take another seat', async () => {
    await release(); await claimSeat(w.ctx('bela'), scan('001'));
    w.clock = at('16:30'); await w.addSeat('002');
    await claimSeat(w.ctx('bela'), scan('002'));
  });
});
describe('hourly students', () => {
  it('holds points for the chosen time', async () => {
    const c = await hourly('dev', 100); await release();
    expect(await claimSeat(c, scan('001', 60))).toMatchObject({ planUsed: 'hourly', endsAt: at('15:00'), heldPoints: 50 });
    expect(await w.student('dev')).toMatchObject({ boughtPoints: 50, heldPoints: 50 });
  });
  it('allows a claim with 20 minutes left, for one block', async () => {
    const c = await hourly('dev', 100); await release(); w.clock = at('15:40');
    expect(await claimSeat(c, scan('001', 30))).toMatchObject({ endsAt: at('16:00'), heldPoints: 25 });
  });
  it('never runs past the return time', async () => {
    const c = await hourly('dev', 500); await release();
    expect(await claimSeat(c, scan('001', 300))).toMatchObject({ endsAt: at('16:00'), heldPoints: 100 });
  });
  it('needs enough points and a valid time', async () => {
    const c = await hourly('dev', 49); await release();
    await expect(claimSeat(c, scan('001', 60))).rejects.toMatchObject({ code: 'NOT_ENOUGH_POINTS' });
    await expect(claimSeat(c, scan('001', 20))).rejects.toMatchObject({ code: 'BAD_TIME' });
    await expect(claimSeat(c, scan('001'))).rejects.toMatchObject({ code: 'BAD_TIME' });
    await expect(claimSeat(await hourly('eva', 0), scan('001', 30))).rejects.toMatchObject({ code: 'NO_PLAN' });
    expect((await w.seat('001')).occupiedUntil).toBe(0);
  });
  it('uses today\'s day pass, but not yesterday\'s', async () => {
    await release();
    const old = await w.addStudent('old', { planEndsAt: null, dayPassDate: '2027-01-04' });
    await expect(claimSeat(old, scan('001'))).rejects.toMatchObject({ code: 'NO_PLAN' });
    const today = await w.addStudent('today', { planEndsAt: null, dayPassDate: '2027-01-05' });
    expect(await claimSeat(today, scan('001'))).toMatchObject({ planUsed: 'dayPass', heldPoints: 0 });
  });
  it('previews the cost without changing anything', async () => {
    const c = await hourly('dev', 100); await release();
    expect(await claimSeat(c, { ...scan('001', 60), preview: true })).toMatchObject({ heldPoints: 50, endsAt: at('15:00') });
    expect(await w.student('dev')).toMatchObject({ boughtPoints: 100, activeSessionId: null });
    expect(await w.list('sessions')).toHaveLength(0);
  });
});
describe('owners', () => {
  it('marks attendance when they scan their own seat', async () => {
    expect(await claimSeat(w.ctx('asha'), scan('001'))).toEqual({ kind: 'attendance' });
    w.clock = at('17:00'); await claimSeat(w.ctx('asha'), scan('001'));
    expect(await w.list<Attendance>('attendance')).toMatchObject([{ studentId: 'asha', date: '2027-01-05', firstAt: at('14:00') }]);
  });
  it('ends an unclaimed release when they return early', async () => {
    const { releaseId } = await release(); w.clock = at('15:00');
    await claimSeat(w.ctx('asha'), scan('001'));
    expect(await w.release(releaseId)).toMatchObject({ status: 'cancelled', endedAt: at('15:00') });
    await expect(claimSeat(w.ctx('bela'), scan('001'))).rejects.toMatchObject({ code: 'SEAT_NOT_AVAILABLE' });
  });
  it('are refused while someone is seated, and told when it ends', async () => {
    await release(); await claimSeat(w.ctx('bela'), scan('001'));
    await expect(claimSeat(w.ctx('asha'), scan('001'))).rejects.toMatchObject({ code: 'SEAT_TAKEN', data: { endsAt: at('16:00') } });
    expect((await w.student('bela')).activeSessionId).not.toBeNull();
  });
  it('can use an unallocated seat until their own is free, and no other seat', async () => {
    await w.addStudent('dev', { category: 'reserved' }); await w.addSeat('004', { ownerId: 'dev' });
    await release(); await claimSeat(w.ctx('bela'), scan('001'));
    await releaseSeat(w.ctx('dev'), { seatId: '004', startsAt: 'now', endsAt: at('18:00') });
    await expect(claimSeat(w.ctx('asha'), scan('004'))).rejects.toMatchObject({ code: 'SEAT_NOT_AVAILABLE' });
    await w.addSeat('002');
    expect(await claimSeat(w.ctx('asha'), scan('002'))).toMatchObject({ endsAt: at('16:00') });
    await w.addSeat('003');
    await expect(claimSeat(w.ctx('dev'), scan('003'))).rejects.toMatchObject({ code: 'WRONG_CATEGORY' });
  });
});
