import { AppError } from './errors';
import { UnitOfWork, type Store } from './store';
import type { AuditEntry, Settings, Student } from './types';

export type Job = { kind: 'remind'; sessionId: string; minutesLeft: number } | { kind: 'close'; sessionId: string };
export interface Ctx {
  store: Store; now(): number; newId(): string;
  actorId: string; isAdmin: boolean; phone: string;
  scheduler: { at(time: number, job: Job): Promise<void> };
  /** Returns the tokens that no longer work. */
  notifier: { send(tokens: string[], title: string, body: string): Promise<string[]> };
  gateway: { createOrder(o: { amountPaise: number; receipt: string }): Promise<{ id: string }> };
}
export interface U { u: UnitOfWork; ctx: Ctx; now: number; settings: Settings }

/** Runs one all-or-nothing change. With `dryRun`, nothing is saved. */
export function transact<T>(ctx: Ctx, fn: (x: U) => Promise<T>, dryRun = false, readOnly = false): Promise<T> {
  return ctx.store.run(async (tx) => {
    const u = new UnitOfWork(tx);
    const settings = await u.get<Settings & { id: string }>('settings', 'current');
    if (!settings) throw new Error('settings/current is missing. Run the seed script.');
    const result = await fn({ u, ctx, now: ctx.now(), settings });
    if (!dryRun && !readOnly) u.flush();
    return result;
  }, { readOnly });
}
export function requireAdmin(ctx: Ctx) { if (!ctx.isAdmin) throw new AppError('NOT_ALLOWED'); }

export async function getStudent(x: U, id: string): Promise<Student> {
  const s = await x.u.get<Student>('students', id);
  if (!s) throw new AppError('NOT_FOUND');
  return s;
}
/** The signed-in student, if they may use the study room. */
export async function activeStudent(x: U): Promise<Student> {
  const s = await x.u.get<Student>('students', x.ctx.actorId);
  if (!s) throw new AppError('NOT_ALLOWED');
  if (s.status === 'suspended') throw new AppError('SUSPENDED');
  if (s.status === 'pending') throw new AppError('NOT_APPROVED');
  return s;
}
export function audit(x: U, action: string, targetId: string, reason: string, before: unknown, after: unknown, o: { flag?: boolean; id?: string } = {}) {
  x.u.add<AuditEntry>('auditLog', { id: o.id ?? x.ctx.newId(), action, targetId, reason, by: x.ctx.actorId, at: x.now, before, after, flag: o.flag ?? false });
}
