import { formatTime, MINUTE, type PublicSeat } from '@ekagrata/core';
export type SeatStatus = 'free' | 'lent' | 'busy' | 'reserved' | 'blocked';
export const STATUS_LABEL: Record<SeatStatus, string> = { free: 'Free', lent: 'Lent', busy: 'In use', reserved: 'Reserved', blocked: 'Closed' };

/** Status is always worked out from the clock, so a late server job never shows a wrong seat. */
export function seatView(s: PublicSeat, now: number, regularSeatFree: boolean): { status: SeatStatus; claimable: boolean; detail: string } {
  if (s.blocked) return { status: 'blocked', claimable: false, detail: 'Closed for maintenance.' };
  if (s.busyUntil > now) return { status: 'busy', claimable: false, detail: `In use until ${formatTime(s.busyUntil)} at the latest.` };
  if (!s.reserved) return { status: 'free', claimable: true, detail: 'Free until closing time.' };
  const { releaseStartsAt: from, releaseEndsAt: to } = s;
  if (from !== null && to !== null && to > now) {
    if (from > now) return { status: 'reserved', claimable: false, detail: `Free from ${formatTime(from)} to ${formatTime(to)}.` };
    const free = `Free until ${formatTime(to)}.`;
    return regularSeatFree ? { status: 'lent', claimable: false, detail: `Opens when regular seats fill up. ${free}` } : { status: 'lent', claimable: true, detail: free };
  }
  return { status: 'reserved', claimable: false, detail: 'Kept for the student who reserved it.' };
}
export const openSeatFree = (seats: PublicSeat[], now: number) => seats.some((s) => !s.reserved && !s.blocked && s.busyUntil <= now);
/** Half-hour times after `from`, up to and including closing. */
export function releaseChoices(from: number, closesAt: number): number[] {
  const step = 30 * MINUTE, out: number[] = [];
  for (let t = (Math.floor(from / step) + 1) * step; t <= closesAt; t += step) out.push(t);
  return out;
}
