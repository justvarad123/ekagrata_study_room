import { z } from 'zod';
import type { Ctx } from './context';
import { AppError } from './errors';
import * as admin from './usecases/admin';
import * as payments from './usecases/payments';
import * as rel from './usecases/release';
import { report } from './usecases/report';
import * as visit from './usecases/visit';

const id = z.string().min(1).max(128).regex(/^[^/]+$/), reason = z.string().trim().min(1).max(300), time = z.number().int().positive();
const category = z.enum(['reserved', 'flexible']), purpose = z.enum(['reservedPlan', 'flexiblePlan', 'topUp']);
const whole = z.number().int().min(0);
const op = <S extends z.ZodType, R>(schema: S, run: (ctx: Ctx, input: z.output<S>) => Promise<R>) => ({ schema, run });

/** Everything a browser may ask for. Unknown fields are dropped before they reach the rules. */
export const API = {
  saveProfile: op(z.object({ name: z.string().trim().min(2).max(80), category }), admin.saveProfile),
  releaseSeat: op(z.object({ seatId: id, startsAt: z.union([z.literal('now'), time]), endsAt: time }), rel.releaseSeat),
  cancelRelease: op(z.object({ releaseId: id }), rel.cancelRelease),
  claimSeat: op(z.object({ seatId: id, qrToken: z.string().max(200), minutes: z.number().int().positive().max(1440).optional(), preview: z.boolean().optional() }), visit.claimSeat),
  checkOut: op(z.object({ sessionId: id }), visit.checkOut),
  saveFcmToken: op(z.object({ token: z.string().min(1).max(4096) }), visit.saveFcmToken),
  createOrder: op(z.object({ purpose, topUpRupees: z.number().optional() }), payments.createOrder),
  cancelOrder: op(z.object({ paymentId: id }), payments.cancelOrder),
  buyDayPass: op(z.object({}), payments.buyDayPass),
  allocateSeat: op(z.object({ seatId: id, studentId: id.nullable() }), admin.allocateSeat),
  blockSeat: op(z.object({ seatId: id, blocked: z.boolean(), reason }), admin.blockSeat),
  rotateQr: op(z.object({ seatId: id }), admin.rotateQr),
  endSession: op(z.object({ sessionId: id, reason }), visit.endSession),
  setStudentStatus: op(z.object({ studentId: id, status: z.enum(['pending', 'active', 'suspended']), category: category.optional(), reason }), admin.setStudentStatus),
  updateSettings: op(z.object({
    reservedFee: whole, flexibleFee: whole, hourlyPoints: whole, dayPassPoints: whole, earnPointsPerHour: whole, discountCapPercent: whole,
    earnedExpiryDays: whole, minTopUpRupees: whole, flexiblePassCap: whole, openMinute: whole, closeMinute: whole,
  }), admin.updateSettings),
  adjustPoints: op(z.object({ studentId: id, balance: z.enum(['earned', 'bought']), delta: z.number().int(), reason, requestId: id }), admin.adjustPoints),
  recordCash: op(z.object({ studentId: id, purpose, topUpRupees: z.number().optional(), reason, requestId: id }), payments.recordCash),
  clearFlag: op(z.object({ auditId: id }), admin.clearFlag),
  report: op(z.object({ from: time, to: time }), report),
};
export type ApiName = keyof typeof API;
export type ApiInput<K extends ApiName> = z.input<(typeof API)[K]['schema']>;
export type ApiOutput<K extends ApiName> = Awaited<ReturnType<(typeof API)[K]['run']>>;

export async function callApi(ctx: Ctx, name: string, input: unknown): Promise<unknown> {
  if (!Object.hasOwn(API, name)) throw new AppError('NOT_FOUND');
  const entry = API[name as ApiName];
  const parsed = entry.schema.safeParse(input ?? {});
  if (!parsed.success) throw new AppError('BAD_INPUT', { fields: parsed.error.issues.map((e) => e.path.join('.')) });
  return (await (entry.run as (c: Ctx, i: unknown) => Promise<unknown>)(ctx, parsed.data)) ?? null;
}
