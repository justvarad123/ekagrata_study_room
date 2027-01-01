import { beforeEach, describe, expect, it } from 'vitest';
import { allocateSeat, blockSeat, claimSeat, DEFAULT_SETTINGS, releaseSeat, rotateQr, saveProfile, setStudentStatus, updateSettings, type AuditEntry, type Settings } from '@ekagrata/core';
import { at, scan, world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); });
const audits = () => w.list<AuditEntry>('auditLog');

describe('saveProfile', () => {
  it('starts a new student as pending with nothing in their balances', async () => {
    await saveProfile(w.ctx('new'), { name: ' Dev ', phone: '9812345678', category: 'flexible' });
    expect(await w.student('new')).toMatchObject({ name: 'Dev', status: 'pending', phone: '+919812345678', email: 'new@example.com', earnedPoints: 0, boughtPoints: 0, planEndsAt: null });
  });
  it('changes only the name afterwards', async () => {
    await w.addStudent('dev', { boughtPoints: 500, category: 'reserved' });
    await saveProfile(w.ctx('dev'), { name: 'Dev K', phone: '9812345678', category: 'flexible' });
    expect(await w.student('dev')).toMatchObject({ name: 'Dev K', status: 'active', boughtPoints: 500, category: 'reserved' });
  });
});
describe('seats', () => {
  it('refuses anyone who is not an admin', async () => {
    for (const run of [
      allocateSeat(w.ctx('bela'), { seatId: '001', studentId: null }),
      blockSeat(w.ctx('bela'), { seatId: '001', blocked: true, reason: 'x' }),
      rotateQr(w.ctx('bela'), { seatId: '001' }),
      setStudentStatus(w.ctx('bela'), { studentId: 'bela', status: 'active', reason: 'x' }),
      updateSettings(w.ctx('bela'), DEFAULT_SETTINGS),
    ]) await expect(run).rejects.toMatchObject({ code: 'NOT_ALLOWED' });
    expect(await audits()).toHaveLength(0);
  });
  it('gives a seat to a reserved student and shows it as reserved', async () => {
    await w.addSeat('002'); await w.addStudent('dev', { category: 'reserved' });
    await allocateSeat(w.admin, { seatId: '002', studentId: 'dev' });
    expect((await w.seat('002')).ownerId).toBe('dev');
    expect(await w.pub('002')).toMatchObject({ reserved: true });
    expect((await w.student('dev')).seatId).toBe('002');
    await allocateSeat(w.admin, { seatId: '002', studentId: null });
    expect((await w.student('dev')).seatId).toBeNull();
    expect(await audits()).toHaveLength(2);
  });
  it('never shows the owner or QR token publicly', async () => {
    await allocateSeat(w.admin, { seatId: '001', studentId: null });
    expect(JSON.stringify(await w.doc('public/map'))).not.toMatch(/asha|qr-/);
  });
  it('gives a student one seat at most, and only to reserved students', async () => {
    await w.addSeat('002');
    await expect(allocateSeat(w.admin, { seatId: '002', studentId: 'asha' })).rejects.toMatchObject({ code: 'ALREADY_HAS_SEAT' });
    await expect(allocateSeat(w.admin, { seatId: '002', studentId: 'bela' })).rejects.toMatchObject({ code: 'WRONG_CATEGORY' });
  });
  it('will not block or reallocate a seat in use', async () => {
    await w.addSeat('002'); await w.addStudent('dev', { category: 'reserved' }); await claimSeat(w.ctx('bela'), scan('002'));
    await expect(blockSeat(w.admin, { seatId: '002', blocked: true, reason: 'chair' })).rejects.toMatchObject({ code: 'SEAT_TAKEN' });
    await expect(allocateSeat(w.admin, { seatId: '002', studentId: 'dev' })).rejects.toMatchObject({ code: 'SEAT_TAKEN' });
  });
  it('cancels the old owner\'s releases when a seat changes hands', async () => {
    const { releaseId } = await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: at('17:00'), endsAt: at('18:00') });
    await allocateSeat(w.admin, { seatId: '001', studentId: null });
    expect((await w.release(releaseId)).status).toBe('cancelled');
    expect(await w.pub('001')).toMatchObject({ reserved: false, releaseEndsAt: null });
  });
  it('makes the old QR code stop working', async () => {
    await w.addSeat('002'); await rotateQr(w.admin, { seatId: '002' });
    await expect(claimSeat(w.ctx('bela'), scan('002'))).rejects.toMatchObject({ code: 'BAD_QR' });
  });
});
describe('students and settings', () => {
  it('ends the visit of a suspended student', async () => {
    await w.addSeat('002'); await claimSeat(w.ctx('bela'), scan('002'));
    await setStudentStatus(w.admin, { studentId: 'bela', status: 'suspended', reason: 'noise' });
    expect(await w.student('bela')).toMatchObject({ status: 'suspended', activeSessionId: null });
    expect((await w.seat('002')).occupiedUntil).toBe(0);
  });
  it('will not make a seat owner flexible', async () => {
    await expect(setStudentStatus(w.admin, { studentId: 'asha', status: 'active', category: 'flexible', reason: 'x' })).rejects.toMatchObject({ code: 'ALREADY_HAS_SEAT' });
  });
  it('refuses prices that could lose money and keeps the old ones', async () => {
    await expect(updateSettings(w.admin, { ...DEFAULT_SETTINGS, hourlyPoints: 10 })).rejects.toMatchObject({ code: 'UNSAFE_SETTINGS' });
    expect((await w.doc<Settings>('settings/current')).hourlyPoints).toBe(50);
    await updateSettings(w.admin, { ...DEFAULT_SETTINGS, flexiblePassCap: 30 });
    expect((await w.doc<Settings>('settings/current')).flexiblePassCap).toBe(30);
  });
});
