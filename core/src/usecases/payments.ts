import { activeStudent, audit, count, getStudent, requireAdmin, transact, type Ctx } from '../context';
import { AppError } from '../errors';
import { moveBalance, spendEarned, usableLots } from '../ledger';
import { POINTS_PER_RUPEE, renewalDiscount } from '../points';
import { seatOwnedBy } from '../seats';
import { extendPlan, istDate, openingWindow } from '../time';
import type { EarnedLot, Payment, Purpose, Student } from '../types';

export interface PaymentInput {
  studentId: string; purpose: Purpose; topUpRupees?: number; method: Payment['method']; reason: string;
  /** What the admin was shown and collected. Refused if the real price is different by now. */
  expectedRupees?: number;
  /** Sending the same entry again returns the first result instead of counting it twice. */
  requestId: string;
}
/** Money is collected in person. An admin records it here, and the plan or points start at once. */
export async function recordPayment(ctx: Ctx, i: PaymentInput) {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const { settings } = x, same = await x.u.get<Payment>('payments', i.requestId);
    if (same) return { paymentId: same.id, amountRupees: same.amountRupees, discountPoints: same.discountPoints };
    const s = await getStudent(x, i.studentId);
    let amountRupees: number, discountPoints = 0;
    if (i.purpose === 'topUp') {
      if (s.category !== 'flexible') throw new AppError('WRONG_CATEGORY');
      if (!Number.isInteger(i.topUpRupees) || i.topUpRupees! < settings.minTopUpRupees || i.topUpRupees! > 10_000) throw new AppError('BAD_INPUT');
      amountRupees = i.topUpRupees!;
    } else if (i.purpose === 'flexiblePlan') {
      if (s.category !== 'flexible') throw new AppError('WRONG_CATEGORY');
      if ((s.planEndsAt ?? 0) <= x.now) {
        const holders = await x.u.query<Student>({ collection: 'students', where: [['category', '==', 'flexible'], ['planEndsAt', '>', x.now]], limit: settings.flexiblePassCap + 1 });
        if (holders.length >= settings.flexiblePassCap) throw new AppError('PASSES_SOLD_OUT');
      }
      amountRupees = settings.flexibleFee;
    } else {
      if (s.category !== 'reserved') throw new AppError('WRONG_CATEGORY');
      if (!(await seatOwnedBy(x, s.id))) throw new AppError('NO_SEAT');
      const balance = (await usableLots(x, s.id)).reduce((n, l) => n + l.remaining, 0);
      const d = renewalDiscount(balance, settings.reservedFee, settings.discountCapPercent);
      amountRupees = settings.reservedFee - d.rupees; discountPoints = d.points;
    }
    if (i.expectedRupees !== undefined && i.expectedRupees !== amountRupees) throw new AppError('AMOUNT_CHANGED', { amountRupees });
    if (discountPoints) await spendEarned(x, s, discountPoints, 'discount', i.requestId);
    if (i.purpose === 'topUp') moveBalance(x, s, 'bought', amountRupees * POINTS_PER_RUPEE, 'topUp', i.requestId);
    else s.planEndsAt = extendPlan(x.now, s.planEndsAt);
    x.u.add<Payment>('payments', { id: i.requestId, studentId: s.id, purpose: i.purpose, amountRupees, discountPoints, method: i.method, note: i.reason, paidAt: x.now });
    count(x, x.now, { incomeRupees: amountRupees });
    audit(x, 'recordPayment', i.requestId, i.reason, null, { studentId: s.id, purpose: i.purpose, amountRupees, method: i.method });
    return { paymentId: i.requestId, amountRupees, discountPoints };
  });
}
export function buyDayPass(ctx: Ctx, _i: object): Promise<void> {
  return transact(ctx, async (x) => {
    const s = await activeStudent(x), today = istDate(x.now);
    if (s.category !== 'flexible') throw new AppError('WRONG_CATEGORY');
    if (x.now >= openingWindow(x.now, x.settings).closesAt) throw new AppError('CLOSED_NOW');
    if (s.dayPassDate === today || (s.planEndsAt ?? 0) > x.now) throw new AppError('ALREADY_HAVE_PASS');
    moveBalance(x, s, 'bought', -x.settings.dayPassPoints, 'dayPass', today);
    s.dayPassDate = today;
  });
}
export async function expirePoints(ctx: Ctx): Promise<void> {
  requireAdmin(ctx);
  const old = await transact(ctx, (x) => x.u.query<EarnedLot>({ collection: 'earnedLots', where: [['open', '==', true], ['expiresAt', '<=', x.now]], limit: 500 }));
  for (const o of old) await transact(ctx, async (x) => {
    const lot = await x.u.get<EarnedLot>('earnedLots', o.id);
    if (!lot?.open || lot.expiresAt > x.now) return;
    moveBalance(x, await getStudent(x, lot.studentId), 'earned', -lot.remaining, 'expire', lot.id);
    lot.remaining = 0; lot.open = false;
  });
}
