import { audit, getStudent, requireAdmin, transact, type Ctx } from '../context';
import { AppError } from '../errors';
import { earn, moveBalance, spendEarned } from '../ledger';
import { settingsErrors } from '../points';
import { getSeat, publish, releasesOf, seatOwnedBy, settle, settleIfOver } from '../seats';
import type { AuditEntry, Category, Session, Settings, Student, StudentStatus } from '../types';

export function saveProfile(ctx: Ctx, i: { name: string; category: Category }): Promise<void> {
  return transact(ctx, async (x) => {
    const old = await x.u.get<Student>('students', ctx.actorId);
    if (old) { old.name = i.name.trim(); return; }
    x.u.add<Student>('students', {
      id: ctx.actorId, name: i.name.trim(), phone: ctx.phone, category: i.category, status: 'pending', seatId: null, planEndsAt: null, dayPassDate: null,
      earnedPoints: 0, boughtPoints: 0, heldPoints: 0, owedPoints: 0, activeSessionId: null, fcmTokens: [], createdAt: x.now,
    });
  });
}
export async function allocateSeat(ctx: Ctx, i: { seatId: string; studentId: string | null }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const seat = await getSeat(x, i.seatId);
    if (seat.ownerId === i.studentId) return;
    await settleIfOver(x, seat.sessionId);
    if (seat.occupiedUntil > x.now) throw new AppError('SEAT_TAKEN', { endsAt: seat.occupiedUntil });
    if (i.studentId) {
      const owner = await getStudent(x, i.studentId);
      if (owner.category !== 'reserved') throw new AppError('WRONG_CATEGORY');
      if (await seatOwnedBy(x, i.studentId)) throw new AppError('ALREADY_HAS_SEAT');
      owner.seatId = seat.id;
    }
    const before = seat.ownerId ? await x.u.get<Student>('students', seat.ownerId) : null;
    if (before) before.seatId = null;
    const releases = await releasesOf(x, seat.id);
    for (const r of releases) { r.status = 'cancelled'; r.endedAt = Math.max(x.now, r.startsAt); }
    audit(x, 'allocateSeat', seat.id, '', { ownerId: seat.ownerId }, { ownerId: i.studentId });
    seat.ownerId = i.studentId;
    publish(x, seat, releases);
  });
}
export async function blockSeat(ctx: Ctx, i: { seatId: string; blocked: boolean; reason: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const seat = await getSeat(x, i.seatId);
    await settleIfOver(x, seat.sessionId);
    if (i.blocked && seat.occupiedUntil > x.now) throw new AppError('SEAT_TAKEN', { endsAt: seat.occupiedUntil });
    audit(x, 'blockSeat', seat.id, i.reason, { blocked: seat.blocked }, { blocked: i.blocked });
    seat.blocked = i.blocked;
    publish(x, seat, await releasesOf(x, seat.id));
  });
}
export async function rotateQr(ctx: Ctx, i: { seatId: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const seat = await getSeat(x, i.seatId);
    seat.qrToken = ctx.newId().replaceAll('-', '');
    audit(x, 'rotateQr', seat.id, '', null, null);
  });
}
export async function setStudentStatus(ctx: Ctx, i: { studentId: string; status: StudentStatus; category?: Category; reason: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const s = await getStudent(x, i.studentId);
    const category = i.category ?? s.category;
    if (category === 'flexible' && (await seatOwnedBy(x, s.id))) throw new AppError('ALREADY_HAS_SEAT');
    audit(x, 'setStudentStatus', s.id, i.reason, { status: s.status, category: s.category }, { status: i.status, category });
    if (i.status !== 'active' && s.activeSessionId) {
      const visit = await x.u.get<Session>('sessions', s.activeSessionId);
      if (visit) await settle(x, visit, x.now, 'closed');
    }
    const seat = i.status !== 'active' ? await seatOwnedBy(x, s.id) : null;
    if (seat) {
      const releases = await releasesOf(x, seat.id), visit = seat.sessionId ? await x.u.get<Session>('sessions', seat.sessionId) : null;
      for (const r of releases) if (r.id !== visit?.releaseId) { r.status = 'cancelled'; r.endedAt = Math.max(x.now, r.startsAt); }
      publish(x, seat, releases);
    }
    s.status = i.status; s.category = category;
  });
}
export async function updateSettings(ctx: Ctx, next: Settings): Promise<void> {
  requireAdmin(ctx);
  const errors = settingsErrors(next);
  if (errors.length) throw new AppError('UNSAFE_SETTINGS', { errors });
  return transact(ctx, async (x) => {
    audit(x, 'updateSettings', 'current', '', { ...x.settings }, next);
    Object.assign(x.settings, next);
  });
}
export async function adjustPoints(ctx: Ctx, i: { studentId: string; balance: 'earned' | 'bought'; delta: number; reason: string; requestId?: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    if (i.requestId && (await x.u.get<AuditEntry>('auditLog', i.requestId))) return;
    const s = await getStudent(x, i.studentId);
    if (i.balance === 'bought') moveBalance(x, s, 'bought', i.delta, 'adjust', s.id);
    else if (i.delta > 0) earn(x, s, i.delta, x.now, 'adjust', s.id);
    else if (i.delta < 0) await spendEarned(x, s, -i.delta, 'adjust', s.id);
    audit(x, 'adjustPoints', s.id, i.reason, null, { balance: i.balance, delta: i.delta }, { id: i.requestId });
  });
}
/** Marks something the server asked an admin to look at as dealt with. */
export async function clearFlag(ctx: Ctx, i: { auditId: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const a = await x.u.get<AuditEntry>('auditLog', i.auditId);
    if (a) a.flag = false;
  });
}
