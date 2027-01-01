import { requireAdmin, transact, type Ctx } from '../context';
import { DAY } from '../time';
import type { Attendance, DayStats, Payment, Student } from '../types';

/** `from` and `to` are Indian calendar days. Attendance lists every visit, so ask for it only when exporting. */
export async function report(ctx: Ctx, i: { from: string; to: string; attendance?: boolean }) {
  requireAdmin(ctx);
  const start = Date.parse(`${i.from}T00:00:00+05:30`), end = Date.parse(`${i.to}T00:00:00+05:30`) + DAY - 1;
  return transact(ctx, async (x) => {
    const days: [string, '>=' | '<=', string][] = [['date', '>=', i.from], ['date', '<=', i.to]];
    const stats = await x.u.query<DayStats>({ collection: 'stats', where: days });
    const payments = await x.u.query<Payment>({ collection: 'payments', where: [['paidAt', '>=', start], ['paidAt', '<=', end]] });
    const seen = i.attendance ? await x.u.query<Attendance>({ collection: 'attendance', where: days }) : [];
    const names = new Map((await x.u.query<Student>({ collection: 'students' })).map((s) => [s.id, s.name]));
    const sum = (k: Exclude<keyof DayStats, 'id' | 'date'>) => stats.reduce((n, d) => n + (d[k] ?? 0), 0), hours = (m: number) => Math.round((m / 60) * 10) / 10;
    return {
      incomeRupees: sum('incomeRupees'), pointsEarned: sum('pointsEarned'), hoursReleased: hours(sum('minutesReleased')), hoursReused: hours(sum('minutesReused')), visits: sum('visits'),
      attendance: seen.sort((a, b) => a.firstAt - b.firstAt).map((a) => ({ date: a.date, name: names.get(a.studentId) ?? '', seatId: a.seatId, firstAt: a.firstAt })),
      payments: payments.sort((a, b) => a.paidAt - b.paidAt).map((p) => ({ paidAt: p.paidAt, name: names.get(p.studentId) ?? '', purpose: p.purpose, amountRupees: p.amountRupees, discountPoints: p.discountPoints, method: p.method })),
    };
  }, false, true);
}
export type Report = Awaited<ReturnType<typeof report>>;
