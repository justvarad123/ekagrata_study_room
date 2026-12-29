import type { Settings } from './types';
export const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR;
/** India is a fixed +05:30 all year, so shifting by it and reading UTC fields gives local fields. */
const OFFSET = 330 * MINUTE;

export const istDate = (ms: number): string => new Date(ms + OFFSET).toISOString().slice(0, 10);
const dayStart = (ms: number) => Math.floor((ms + OFFSET) / DAY) * DAY - OFFSET;
export const openingWindow = (ms: number, s: Settings) => ({
  opensAt: dayStart(ms) + s.openMinute * MINUTE,
  closesAt: dayStart(ms) + s.closeMinute * MINUTE,
});
/** India's half-hour offset keeps UTC and Indian half-hours aligned. */
export const isSlot = (ms: number): boolean => Number.isInteger(ms) && ms % (30 * MINUTE) === 0;

/** Adds one calendar month to the later of now and the current end, keeping any days left. */
export function extendPlan(now: number, planEndsAt: number | null): number {
  const d = new Date(Math.max(now, planEndsAt ?? 0) + OFFSET);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + 1);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  // Through the last millisecond of that day, so "until 5 Feb" means all of 5 Feb.
  return dayStart(d.getTime() - OFFSET) + DAY - 1;
}
export function formatTime(ms: number): string {
  const d = new Date(ms + OFFSET), h = d.getUTCHours();
  return `${h % 12 || 12}:${String(d.getUTCMinutes()).padStart(2, '0')} ${h < 12 ? 'AM' : 'PM'}`;
}
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function formatDate(ms: number): string {
  const d = new Date(ms + OFFSET);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
}
