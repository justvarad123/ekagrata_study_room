import { requireAdmin, transact, type Ctx } from '../context';
import { HOUR, istDate } from '../time';
import type { Attendance, EarnedLot, LedgerEntry, Payment, Release, Session, Student } from '../types';

export async function report(ctx: Ctx, i: { from: number; to: number }) {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const within = (field: string): [string, '>=' | '<=', number][] => [[field, '>=', i.from], [field, '<=', i.to]];
    const payments = await x.u.query<Payment>({ collection: 'payments', where: [['status', '==', 'paid'], ...within('paidAt')] });
    const earned = await x.u.query<LedgerEntry>({ collection: 'pointsLedger', where: [['reason', '==', 'earn'], ...within('at')] });
    const lots = await x.u.query<EarnedLot>({ collection: 'earnedLots', where: [['open', '==', true]] });
    const releases = await x.u.query<Release>({ collection: 'releases', where: within('startsAt') });
    const sessions = await x.u.query<Session>({ collection: 'sessions', where: within('startsAt') });
    const seen = await x.u.query<Attendance>({ collection: 'attendance', where: [['date', '>=', istDate(i.from)], ['date', '<=', istDate(i.to)]] });
    const students = await x.u.query<Student>({ collection: 'students' });
    const names = new Map(students.map((s) => [s.id, s.name]));
    const hours = (list: { startsAt: number; endsAt: number; endedAt: number | null }[], cap = Infinity) =>
      Math.round((list.reduce((n, r) => n + Math.max(0, (r.endedAt ?? Math.min(r.endsAt, cap)) - r.startsAt), 0) / HOUR) * 100) / 100;
    return {
      incomeRupees: payments.reduce((n, p) => n + p.amountRupees, 0),
      pointsEarned: earned.reduce((n, e) => n + e.delta, 0),
      pointsOwed: lots.filter((l) => l.expiresAt > x.now).reduce((n, l) => n + l.remaining, 0),
      hoursReleased: hours(releases),
      hoursReused: hours(sessions.filter((s) => s.releaseId), x.now),
      attendance: seen.sort((a, b) => a.firstAt - b.firstAt).map((a) => ({ date: a.date, name: names.get(a.studentId) ?? '', seatId: a.seatId, firstAt: a.firstAt })),
      payments: payments.sort((a, b) => a.paidAt! - b.paidAt!).map((p) => ({ paidAt: p.paidAt!, name: names.get(p.studentId) ?? '', purpose: p.purpose, amountRupees: p.amountRupees, discountPoints: p.discountPoints, method: p.method })),
    };
  }, false, true);
}
export type Report = Awaited<ReturnType<typeof report>>;
