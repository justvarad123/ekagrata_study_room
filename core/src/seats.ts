import { count, type U } from './context';
import { AppError } from './errors';
import { earn, moveBalance } from './ledger';
import { earnedPoints, hourlyCharge } from './points';
import { MINUTE } from './time';
import type { PublicSeat, Release, Seat, Session, Student } from './types';

export async function getSeat(x: U, id: string): Promise<Seat> {
  const s = await x.u.get<Seat>('seats', id);
  if (!s) throw new AppError('NOT_FOUND');
  return s;
}
/** Current and coming releases, soonest first. */
export async function releasesOf(x: U, seatId: string): Promise<Release[]> {
  const all = await x.u.query<Release>({ collection: 'releases', where: [['seatId', '==', seatId], ['status', '==', 'active']] });
  return all.filter((r) => r.status === 'active' && r.endsAt > x.now).sort((a, b) => a.startsAt - b.startsAt);
}
export const currentRelease = (releases: Release[], now: number) => releases.find((r) => r.startsAt <= now && r.endsAt > now) ?? null;
export async function seatOwnedBy(x: U, studentId: string): Promise<Seat | null> {
  return (await x.u.query<Seat>({ collection: 'seats', where: [['ownerId', '==', studentId]], limit: 1 }))[0] ?? null;
}
/** The only writer of what students can see about a seat. Also marks the seat as changed, so rivals retry. */
export function publish(x: U, seat: Seat, releases: Release[]) {
  const next = releases.filter((r) => r.status === 'active' && r.endsAt > x.now).sort((a, b) => a.startsAt - b.startsAt)[0];
  seat.updatedAt = x.now;
  const shown: PublicSeat = {
    id: seat.id, section: seat.section, reserved: seat.ownerId !== null, blocked: seat.blocked, busyUntil: seat.occupiedUntil,
    releaseStartsAt: next?.startsAt ?? null, releaseEndsAt: next?.endsAt ?? null,
  };
  x.u.merge('public/map', { seats: { [seat.id]: shown } });
}
/** Ends a release before its time. Hours already lent still count; the rest do not. */
export function cancel(x: U, r: Release) {
  r.status = 'cancelled'; r.endedAt = Math.max(x.now, r.startsAt);
  count(x, r.startsAt, { minutesReleased: (r.endedAt - r.endsAt) / MINUTE });
}
/** Ends a visit: pays the owner, charges the student and frees the seat. Safe to call again. */
export async function settle(x: U, session: Session, endedAt: number, status: 'closed' | 'overstayed') {
  if (session.status !== 'active') return;
  const end = Math.min(endedAt, session.endsAt);
  const student = await x.u.get<Student>('students', session.studentId);
  const seat = await getSeat(x, session.seatId);
  const release = session.releaseId ? await x.u.get<Release>('releases', session.releaseId) : null;
  const owner = release ? await x.u.get<Student>('students', release.ownerId) : null;
  session.status = status; session.endedAt = end;
  if (owner) {
    session.earnedPoints = earnedPoints(session.startsAt, end, session.earnRate);
    earn(x, owner, session.earnedPoints, end, 'earn', session.id);
    count(x, x.now, { pointsEarned: session.earnedPoints, minutesReused: Math.floor((end - session.startsAt) / MINUTE) });
  }
  if (student) {
    if (session.heldPoints) {
      const charge = Math.min(session.heldPoints, hourlyCharge(session.startsAt, end, session.hourlyPoints));
      const back = session.heldPoints - charge;
      session.chargedPoints = charge;
      moveBalance(x, student, 'held', -charge, 'charge', session.id);
      moveBalance(x, student, 'held', -back, 'refund', session.id);
      moveBalance(x, student, 'bought', back, 'refund', session.id);
    }
    if (student.activeSessionId === session.id) student.activeSessionId = null;
  }
  if (seat.sessionId === session.id) { seat.sessionId = null; seat.occupiedUntil = 0; }
  publish(x, seat, await releasesOf(x, seat.id));
}
/** Closes a visit whose time has passed but whose closing job has not run yet. */
export async function settleIfOver(x: U, sessionId: string | null) {
  const s = sessionId ? await x.u.get<Session>('sessions', sessionId) : null;
  if (s && s.status === 'active' && s.endsAt <= x.now) await settle(x, s, s.endsAt, 'overstayed');
}
