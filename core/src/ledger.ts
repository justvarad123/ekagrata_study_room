import type { U } from './context';
import { AppError } from './errors';
import { DAY } from './time';
import type { EarnedLot, LedgerEntry, LedgerReason, Student } from './types';

const FIELD = { earned: 'earnedPoints', bought: 'boughtPoints', held: 'heldPoints' } as const;

/** Students read their own ledger, so it never names another person. The audit log records which admin acted. */
const actor = (x: U, s: Student) => (x.ctx.actorId === s.id ? s.id : x.ctx.isAdmin && x.ctx.actorId !== 'system' ? 'admin' : 'system');

/** The only way a balance changes: the balance and its ledger entry are always written together. */
export function moveBalance(x: U, s: Student, balance: keyof typeof FIELD, delta: number, reason: LedgerReason, refId: string) {
  if (delta === 0) return;
  if (s[FIELD[balance]] + delta < 0) throw new AppError('NOT_ENOUGH_POINTS');
  s[FIELD[balance]] += delta;
  x.u.add<LedgerEntry>('pointsLedger', { id: x.ctx.newId(), studentId: s.id, balance, delta, reason, refId, at: x.now, by: actor(x, s) });
}
export function earn(x: U, s: Student, points: number, from: number, reason: LedgerReason, refId: string) {
  if (points <= 0) return;
  moveBalance(x, s, 'earned', points, reason, refId);
  x.u.add<EarnedLot>('earnedLots', { id: x.ctx.newId(), studentId: s.id, remaining: points, expiresAt: from + x.settings.earnedExpiryDays * DAY, open: true });
}
export async function usableLots(x: U, studentId: string): Promise<EarnedLot[]> {
  await x.u.query<EarnedLot>({ collection: 'earnedLots', where: [['studentId', '==', studentId], ['open', '==', true]] });
  // Includes lots added earlier in this transaction, which the query cannot see.
  return x.u.cached<EarnedLot>('earnedLots').filter((l) => l.studentId === studentId && l.open && l.expiresAt > x.now).sort((a, b) => a.expiresAt - b.expiresAt);
}
/** Spends the points that expire soonest. */
export async function spendEarned(x: U, s: Student, points: number, reason: LedgerReason, refId: string) {
  let left = points;
  for (const lot of await usableLots(x, s.id)) {
    const take = Math.min(left, lot.remaining);
    if (!take) break;
    lot.remaining -= take; lot.open = lot.remaining > 0; left -= take;
  }
  if (left) throw new AppError('NOT_ENOUGH_POINTS');
  moveBalance(x, s, 'earned', -points, reason, refId);
}
