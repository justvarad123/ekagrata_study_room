import { audit, count, getStudent, transact, type Ctx } from '../context';
import { AppError } from '../errors';
import { cancel, getSeat, publish, releasesOf, settle, settleIfOver } from '../seats';
import { DAY, isSlot, MINUTE, openingWindow } from '../time';
import type { Release, Session } from '../types';

export function releaseSeat(ctx: Ctx, i: { seatId: string; startsAt: number | 'now'; endsAt: number }): Promise<{ releaseId: string }> {
  return transact(ctx, async (x) => {
    const seat = await getSeat(x, i.seatId);
    if (!seat.ownerId || (seat.ownerId !== ctx.actorId && !ctx.isAdmin)) throw new AppError('NOT_ALLOWED');
    const owner = await getStudent(x, seat.ownerId);
    if (owner.status !== 'active') throw new AppError(owner.status === 'pending' ? 'NOT_APPROVED' : 'SUSPENDED');
    if ((owner.planEndsAt ?? 0) <= x.now) throw new AppError('NO_PLAN');
    if (seat.blocked) throw new AppError('SEAT_BLOCKED');
    const startsAt = i.startsAt === 'now' ? x.now : i.startsAt;
    const { opensAt, closesAt } = openingWindow(startsAt, x.settings);
    const valid = isSlot(i.endsAt) && (i.startsAt === 'now' || (isSlot(startsAt) && startsAt > x.now))
      && startsAt >= opensAt && i.endsAt <= closesAt && i.endsAt > startsAt && startsAt <= x.now + 7 * DAY;
    if (!valid) throw new AppError('BAD_TIME');
    if (owner.planEndsAt! < i.endsAt) throw new AppError('PLAN_ENDS_FIRST');
    await settleIfOver(x, seat.sessionId);
    const releases = await releasesOf(x, seat.id);
    if (releases.some((r) => r.startsAt < i.endsAt && r.endsAt > startsAt)) throw new AppError('OVERLAP');
    const r = x.u.add<Release>('releases', { id: ctx.newId(), seatId: seat.id, ownerId: owner.id, startsAt, endsAt: i.endsAt, status: 'active', endedAt: null });
    count(x, startsAt, { minutesReleased: (i.endsAt - startsAt) / MINUTE });
    publish(x, seat, [...releases, r]);
    return { releaseId: r.id };
  });
}
export function cancelRelease(ctx: Ctx, i: { releaseId: string }): Promise<void> {
  return transact(ctx, async (x) => {
    const r = await x.u.get<Release>('releases', i.releaseId);
    if (!r) throw new AppError('NOT_FOUND');
    if (r.ownerId !== ctx.actorId && !ctx.isAdmin) throw new AppError('NOT_ALLOWED');
    if (r.status !== 'active') return;
    const seat = await getSeat(x, r.seatId);
    await settleIfOver(x, seat.sessionId);
    const visit = seat.sessionId ? await x.u.get<Session>('sessions', seat.sessionId) : null;
    if (visit?.releaseId === r.id) {
      if (!ctx.isAdmin) throw new AppError('RELEASE_CLAIMED', { endsAt: visit.endsAt });
      await settle(x, visit, x.now, 'closed');
    }
    cancel(x, r);
    if (ctx.isAdmin) audit(x, 'cancelRelease', r.id, '', null, { seatId: seat.id });
    publish(x, seat, await releasesOf(x, seat.id));
  });
}
