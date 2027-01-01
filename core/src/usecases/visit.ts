import { activeStudent, audit, count, requireAdmin, transact, type Ctx, type U } from '../context';
import { AppError } from '../errors';
import { moveBalance } from '../ledger';
import { hourlyCharge } from '../points';
import { cancel, currentRelease, getSeat, publish, releasesOf, seatOwnedBy, settle, settleIfOver } from '../seats';
import { expirePoints } from './payments';
import { formatTime, istDate, MINUTE, openingWindow } from '../time';
import type { Admin, Attendance, PlanUsed, Release, Seat, Session, Student } from '../types';

export type ClaimResult =
  | { kind: 'attendance' }
  | { kind: 'session'; sessionId: string; endsAt: number; heldPoints: number; planUsed: PlanUsed };

async function attend(x: U, studentId: string, seatId: string) {
  const date = istDate(x.now), id = `${date}_${studentId}`;
  if (await x.u.get<Attendance>('attendance', id)) return;
  x.u.add<Attendance>('attendance', { id, date, studentId, seatId, firstAt: x.now });
  count(x, x.now, { visits: 1 });
}
/** How long this student may use this seat, and on whose release. Throws if they may not. */
async function permission(x: U, student: Student, seat: Seat, releases: Release[]) {
  const { closesAt } = openingWindow(x.now, x.settings);
  const release = currentRelease(releases, x.now);
  if (student.category === 'reserved') {
    // Back early while someone uses their seat, or it is closed for repair: they may borrow an unallocated one.
    const own = await seatOwnedBy(x, student.id);
    if (seat.ownerId) throw new AppError('SEAT_NOT_AVAILABLE');
    if (own?.blocked) return { limit: closesAt, release: null };
    if (!own || own.occupiedUntil <= x.now) throw new AppError('WRONG_CATEGORY');
    return { limit: Math.min(own.occupiedUntil, closesAt), release: null };
  }
  if (!seat.ownerId) return { limit: closesAt, release: null };
  if (!release) throw new AppError('SEAT_NOT_AVAILABLE');
  const free = await x.u.query<Seat>({ collection: 'seats', where: [['ownerId', '==', null], ['blocked', '==', false], ['occupiedUntil', '<=', x.now]], limit: 1 });
  if (free.length) throw new AppError('OPEN_SEATS_FIRST', { seatId: free[0]!.id });
  return { limit: Math.min(release.endsAt, closesAt), release };
}
export function claimSeat(ctx: Ctx, i: { seatId: string; qrToken: string; minutes?: number; preview?: boolean }): Promise<ClaimResult> {
  return transact(ctx, async (x): Promise<ClaimResult> => {
    const student = await activeStudent(x);
    const seat = await getSeat(x, i.seatId);
    if (seat.qrToken !== i.qrToken) throw new AppError('BAD_QR');
    if (seat.blocked) throw new AppError('SEAT_BLOCKED');
    const { opensAt, closesAt } = openingWindow(x.now, x.settings);
    if (x.now < opensAt || x.now >= closesAt) throw new AppError('CLOSED_NOW');
    await settleIfOver(x, seat.sessionId);
    await settleIfOver(x, student.activeSessionId);
    if (seat.occupiedUntil > x.now) throw new AppError('SEAT_TAKEN', { endsAt: seat.occupiedUntil });
    const releases = await releasesOf(x, seat.id);
    const hasPlan = (student.planEndsAt ?? 0) > x.now;

    if (seat.ownerId === student.id) {
      if (!hasPlan) throw new AppError('NO_PLAN');
      const elsewhere = student.activeSessionId ? await x.u.get<Session>('sessions', student.activeSessionId) : null;
      if (elsewhere) await settle(x, elsewhere, x.now, 'closed');
      const r = currentRelease(releases, x.now);
      if (r) { cancel(x, r); publish(x, seat, releases); }
      await attend(x, student.id, seat.id);
      return { kind: 'attendance' };
    }
    if (student.activeSessionId) throw new AppError('ALREADY_SEATED');
    const { limit, release } = await permission(x, student, seat, releases);

    let planUsed: PlanUsed = 'monthly', endsAt = limit, heldPoints = 0;
    if (!hasPlan) {
      if (student.category === 'reserved') throw new AppError('NO_PLAN');
      if (student.dayPassDate === istDate(x.now)) planUsed = 'dayPass';
      else {
        if (student.boughtPoints === 0) throw new AppError('NO_PLAN');
        if (!i.minutes || i.minutes % 30 || i.minutes < 30) throw new AppError('BAD_TIME');
        planUsed = 'hourly';
        endsAt = Math.min(x.now + i.minutes * MINUTE, limit);
        heldPoints = hourlyCharge(x.now, endsAt, x.settings.hourlyPoints);
      }
    }
    const session = x.u.add<Session>('sessions', {
      id: ctx.newId(), seatId: seat.id, studentId: student.id, releaseId: release?.id ?? null, planUsed, startsAt: x.now, endsAt, endedAt: null,
      hourlyPoints: x.settings.hourlyPoints, earnRate: x.settings.earnPointsPerHour, reminded: null, heldPoints, chargedPoints: 0, earnedPoints: 0, status: 'active',
    });
    if (heldPoints) {
      moveBalance(x, student, 'bought', -heldPoints, 'hold', session.id);
      moveBalance(x, student, 'held', heldPoints, 'hold', session.id);
    }
    student.activeSessionId = session.id;
    seat.sessionId = session.id; seat.occupiedUntil = endsAt;
    publish(x, seat, releases);
    await attend(x, student.id, seat.id);
    return { kind: 'session', sessionId: session.id, endsAt, heldPoints, planUsed };
  }, i.preview);
}
export function checkOut(ctx: Ctx, i: { sessionId: string }): Promise<void> {
  return transact(ctx, async (x) => {
    const s = await x.u.get<Session>('sessions', i.sessionId);
    if (!s) throw new AppError('NOT_FOUND');
    if (s.studentId !== ctx.actorId) throw new AppError('NOT_ALLOWED');
    if (s.status === 'overstayed') s.status = 'closed';
    else await settle(x, s, x.now, 'closed');
  });
}
export async function endSession(ctx: Ctx, i: { sessionId: string; reason: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const s = await x.u.get<Session>('sessions', i.sessionId);
    if (!s) throw new AppError('NOT_FOUND');
    if (s.status === 'closed') return;
    audit(x, 'endSession', s.id, i.reason, { status: s.status }, { seatId: s.seatId });
    if (s.status === 'overstayed') s.status = 'closed';
    else await settle(x, s, x.now, 'closed');
  });
}
/** Runs after a visit's end time. The seat is already free by then; this tidies up and tells people. */
export async function closeSession(ctx: Ctx, i: { sessionId: string }): Promise<void> {
  requireAdmin(ctx);
  const over = await transact(ctx, async (x) => {
    const s = await x.u.get<Session>('sessions', i.sessionId);
    if (!s || s.status !== 'active' || s.endsAt > x.now) return null;
    await settle(x, s, s.endsAt, 'overstayed');
    const student = await x.u.get<Student>('students', s.studentId);
    const admins = await x.u.query<Admin>({ collection: 'admins' });
    return { seatId: s.seatId, student: { id: s.studentId, tokens: student?.fcmTokens ?? [] }, admins: admins.flatMap((a) => a.fcmTokens) };
  });
  if (!over) return;
  await push(ctx, over.student.id, over.student.tokens, `Your time on seat ${over.seatId} is over`, `Please leave seat ${over.seatId} and check out.`);
  if (over.admins.length) await ctx.notifier.send(over.admins, 'Seat not checked out', `Nobody checked out of seat ${over.seatId} at the return time.`);
}
/** Sends a reminder once when about 15 minutes are left, and once when about 5 are. */
async function remind(ctx: Ctx, sessionId: string): Promise<void> {
  const due = await transact(ctx, async (x) => {
    const s = await x.u.get<Session>('sessions', sessionId);
    if (!s || s.status !== 'active' || s.endsAt <= x.now) return null;
    const left = Math.ceil((s.endsAt - x.now) / MINUTE), step = left <= 5 ? 5 : 15;
    if (left > 15 || (s.reminded !== null && s.reminded <= step)) return null;
    s.reminded = step;
    return { ...s, left, tokens: (await x.u.get<Student>('students', s.studentId))?.fcmTokens ?? [] };
  });
  if (due) await push(ctx, due.studentId, due.tokens, `${due.left} minutes left`, `Seat ${due.seatId} is due back in ${due.left} ${due.left === 1 ? 'minute' : 'minutes'}, at ${formatTime(due.endsAt)}.`);
}
async function push(ctx: Ctx, studentId: string, tokens: string[], title: string, body: string) {
  if (!tokens.length) return;
  const dead = await ctx.notifier.send(tokens, title, body);
  if (dead.length) await transact(ctx, async (x) => {
    const s = await x.u.get<Student>('students', studentId);
    if (s) s.fcmTokens = s.fcmTokens.filter((t) => !dead.includes(t));
  });
}
export function saveFcmToken(ctx: Ctx, i: { token: string }): Promise<void> {
  return transact(ctx, async (x) => {
    if (ctx.isAdmin) {
      const a = (await x.u.get<Admin>('admins', ctx.actorId)) ?? x.u.add<Admin>('admins', { id: ctx.actorId, fcmTokens: [] });
      a.fcmTokens = [...new Set([...a.fcmTokens, i.token])].slice(-5);
    }
    const s = await x.u.get<Student>('students', ctx.actorId);
    if (!s && ctx.isAdmin) return;
    if (!s) throw new AppError('NOT_ALLOWED');
    s.fcmTokens = [...new Set([...s.fcmTokens, i.token])].slice(-5);
  });
}
/** Runs every few minutes: closes visits whose time is over, ends releases, reminds students and expires points. */
export async function tick(ctx: Ctx): Promise<void> {
  requireAdmin(ctx);
  const visits = await transact(ctx, (x) => x.u.query<Session>({ collection: 'sessions', where: [['status', '==', 'active'], ['endsAt', '<=', x.now + 15 * MINUTE]], limit: 200 }));
  for (const s of visits) await (s.endsAt <= ctx.now() ? closeSession(ctx, { sessionId: s.id }) : remind(ctx, s.id));
  const done = await transact(ctx, (x) => x.u.query<Release>({ collection: 'releases', where: [['status', '==', 'active'], ['endsAt', '<=', x.now]], limit: 200 }));
  for (const d of done) await transact(ctx, async (x) => {
    const r = await x.u.get<Release>('releases', d.id);
    if (!r || r.status !== 'active') return;
    const seat = await getSeat(x, r.seatId), rest = await releasesOf(x, r.seatId);
    r.status = 'ended'; r.endedAt = r.endsAt;
    publish(x, seat, rest);
  });
  await expirePoints(ctx);
}
