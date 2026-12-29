import { activeStudent, audit, getStudent, requireAdmin, transact, type Ctx, type U } from '../context';
import { AppError } from '../errors';
import { moveBalance, returnEarned, spendEarned, usableLots } from '../ledger';
import { POINTS_PER_RUPEE, renewalDiscount } from '../points';
import { seatOwnedBy } from '../seats';
import { extendPlan, istDate, MINUTE, openingWindow } from '../time';
import type { EarnedLot, Payment, Purpose, Student } from '../types';

const ORDER_LIFE = 30 * MINUTE;
interface OrderInput { purpose: Purpose; topUpRupees?: number }

/** Works out the price on the server, holds the discount points and records the payment. */
async function newPayment(x: U, s: Student, i: OrderInput, method: Payment['method'], id = x.ctx.newId()): Promise<Payment> {
  const { settings } = x;
  const p: Payment = { id, studentId: s.id, purpose: i.purpose, amountRupees: 0, discountPoints: 0, owedPoints: 0, lotUse: [], status: 'created', method, orderId: null, razorpayPaymentId: null, createdAt: x.now, paidAt: null };
  if (i.purpose === 'topUp') {
    if (s.category !== 'flexible') throw new AppError('WRONG_CATEGORY');
    if (!Number.isInteger(i.topUpRupees) || i.topUpRupees! < settings.minTopUpRupees || i.topUpRupees! > 10_000) throw new AppError('BAD_INPUT');
    p.amountRupees = i.topUpRupees!;
  } else if (i.purpose === 'flexiblePlan') {
    if (s.category !== 'flexible') throw new AppError('WRONG_CATEGORY');
    if ((s.planEndsAt ?? 0) <= x.now) {
      const holders = await x.u.query<Student>({ collection: 'students', where: [['category', '==', 'flexible'], ['planEndsAt', '>', x.now]], limit: settings.flexiblePassCap + 1 });
      const waiting = await x.u.query<Payment>({ collection: 'payments', where: [['purpose', '==', 'flexiblePlan'], ['status', '==', 'created']] });
      const others = waiting.filter((o) => o.status === 'created' && o.studentId !== s.id && o.createdAt > x.now - ORDER_LIFE);
      if (holders.length + others.length >= settings.flexiblePassCap) throw new AppError('PASSES_SOLD_OUT');
    }
    p.amountRupees = settings.flexibleFee;
  } else {
    if (s.category !== 'reserved') throw new AppError('WRONG_CATEGORY');
    if (!(await seatOwnedBy(x, s.id))) throw new AppError('NO_SEAT');
    const balance = (await usableLots(x, s.id)).reduce((n, l) => n + l.remaining, 0);
    const d = renewalDiscount(balance, settings.reservedFee, settings.discountCapPercent);
    p.owedPoints = s.owedPoints;
    p.amountRupees = settings.reservedFee - d.rupees + Math.ceil(s.owedPoints / POINTS_PER_RUPEE); p.discountPoints = d.points;
    if (d.points) p.lotUse = await spendEarned(x, s, d.points, 'discount', p.id);
  }
  return x.u.add<Payment>('payments', p);
}
async function expire(x: U, p: Payment) {
  p.status = 'expired';
  if (p.discountPoints) await returnEarned(x, await getStudent(x, p.studentId), p);
}
export async function createOrder(ctx: Ctx, i: OrderInput) {
  const p = await transact(ctx, async (x) => {
    const s = await activeStudent(x);
    const open = await x.u.query<Payment>({ collection: 'payments', where: [['studentId', '==', s.id], ['status', '==', 'created']] });
    for (const o of open.filter((o) => o.status === 'created' && o.purpose === i.purpose)) {
      if (o.purpose !== 'topUp' && o.createdAt > x.now - ORDER_LIFE) return { ...o };
      if (o.purpose !== 'topUp') await expire(x, o);
    }
    return { ...(await newPayment(x, s, i, 'razorpay')) };
  });
  let orderId = p.orderId;
  if (!orderId) {
    try { orderId = (await ctx.gateway.createOrder({ amountPaise: p.amountRupees * 100, receipt: p.id })).id; }
    catch {
      await transact(ctx, async (x) => { const f = await x.u.get<Payment>('payments', p.id); if (f?.status === 'created' && !f.orderId) await expire(x, f); });
      throw new AppError('PAYMENT_FAILED');
    }
    const made = orderId;
    orderId = await transact(ctx, async (x) => { const f = (await x.u.get<Payment>('payments', p.id))!; return (f.orderId ??= made); });
  }
  return { paymentId: p.id, orderId, amountRupees: p.amountRupees, discountPoints: p.discountPoints };
}
/** The student gave up on a payment. Held points go back at once. */
export function cancelOrder(ctx: Ctx, i: { paymentId: string }): Promise<void> {
  return transact(ctx, async (x) => {
    const p = await x.u.get<Payment>('payments', i.paymentId);
    if (!p || p.studentId !== ctx.actorId) throw new AppError('NOT_ALLOWED');
    if (p.status === 'created') await expire(x, p);
  });
}
async function activate(x: U, p: Payment, razorpayPaymentId: string | null) {
  const s = await getStudent(x, p.studentId);
  if (p.status === 'expired' && p.discountPoints) {
    // Paid after the held points went back: take what is left and record the rest.
    const left = (await usableLots(x, s.id)).reduce((n, l) => n + l.remaining, 0), take = Math.min(left, p.discountPoints);
    if (take) p.lotUse = await spendEarned(x, s, take, 'discount', p.id);
    if (take < p.discountPoints) audit(x, 'discountShortfall', p.id, 'Paid after the order expired', null, { studentId: s.id, points: p.discountPoints - take }, { flag: true });
    s.owedPoints += p.discountPoints - take;
  }
  if (p.purpose === 'flexiblePlan' && p.status === 'expired' && (s.planEndsAt ?? 0) <= x.now) {
    const holders = await x.u.query<Student>({ collection: 'students', where: [['category', '==', 'flexible'], ['planEndsAt', '>', x.now]] });
    if (holders.length >= x.settings.flexiblePassCap) audit(x, 'overPassLimit', p.id, 'Paid after the order expired', null, { studentId: s.id }, { flag: true });
  }
  s.owedPoints = Math.max(0, s.owedPoints - p.owedPoints);
  p.status = 'paid'; p.paidAt = x.now; p.razorpayPaymentId = razorpayPaymentId;
  if (p.purpose === 'topUp') moveBalance(x, s, 'bought', p.amountRupees * POINTS_PER_RUPEE, 'topUp', p.id);
  else s.planEndsAt = extendPlan(x.now, s.planEndsAt);
}
/** Called only for a payment Razorpay has confirmed. Safe to call again for the same payment. */
export async function confirmPayment(ctx: Ctx, i: { paymentId: string; amountPaise: number; razorpayPaymentId: string }): Promise<void> {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const p = await x.u.get<Payment>('payments', i.paymentId);
    if (!p || p.status === 'paid') return;
    if (p.amountRupees * 100 !== i.amountPaise) { audit(x, 'amountMismatch', p.id, '', { expected: p.amountRupees * 100 }, { studentId: p.studentId, got: i.amountPaise }, { flag: true }); return; }
    await activate(x, p, i.razorpayPaymentId);
  });
}
export async function recordCash(ctx: Ctx, i: OrderInput & { studentId: string; reason: string; requestId: string }) {
  requireAdmin(ctx);
  return transact(ctx, async (x) => {
    const same = await x.u.get<Payment>('payments', i.requestId);
    if (same) return { paymentId: same.id, amountRupees: same.amountRupees, discountPoints: same.discountPoints };
    const s = await getStudent(x, i.studentId);
    // An abandoned online payment may be holding the student's points.
    const open = await x.u.query<Payment>({ collection: 'payments', where: [['studentId', '==', s.id], ['status', '==', 'created']] });
    for (const o of open) if (o.purpose === i.purpose && o.purpose !== 'topUp') await expire(x, o);
    const p = await newPayment(x, s, i, 'cash', i.requestId);
    await activate(x, p, null);
    audit(x, 'recordCash', p.id, i.reason, null, { studentId: i.studentId, purpose: i.purpose, amountRupees: p.amountRupees });
    return { paymentId: p.id, amountRupees: p.amountRupees, discountPoints: p.discountPoints };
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
export async function expireOrders(ctx: Ctx): Promise<void> {
  requireAdmin(ctx);
  const old = await transact(ctx, (x) => x.u.query<Payment>({ collection: 'payments', where: [['status', '==', 'created'], ['createdAt', '<=', x.now - ORDER_LIFE]], limit: 200 }));
  for (const o of old) await transact(ctx, async (x) => { const p = await x.u.get<Payment>('payments', o.id); if (p?.status === 'created') await expire(x, p); });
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
