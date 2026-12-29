import { MINUTE } from './time';
import type { Settings } from './types';
export const POINTS_PER_RUPEE = 10;
export const BLOCK_MINUTES = 30;

export const DEFAULT_SETTINGS: Settings = {
  reservedFee: 1400, flexibleFee: 1000, hourlyPoints: 50, dayPassPoints: 400,
  earnPointsPerHour: 10, discountCapPercent: 20, earnedExpiryDays: 60,
  minTopUpRupees: 100, flexiblePassCap: 0, openMinute: 8 * 60, closeMinute: 20 * 60,
};
export function earnedPoints(startMs: number, endMs: number, ratePerHour: number): number {
  const minutes = Math.floor(Math.max(0, endMs - startMs) / MINUTE);
  return Math.floor((minutes * ratePerHour) / 60);
}
export function hourlyCharge(startMs: number, endMs: number, hourlyPoints: number): number {
  const blocks = Math.max(1, Math.ceil((endMs - startMs) / (BLOCK_MINUTES * MINUTE)));
  return (blocks * hourlyPoints) / 2;
}
export function renewalDiscount(balance: number, feeRupees: number, capPercent: number) {
  const cap = Math.floor((feeRupees * capPercent) / 100);
  const rupees = Math.max(0, Math.min(cap, Math.floor(balance / POINTS_PER_RUPEE)));
  return { points: rupees * POINTS_PER_RUPEE, rupees };
}
/** Refuses any price or rate that could pay out more points than a seat's user paid. */
export function settingsErrors(s: Settings): string[] {
  if (Object.values(s).some((v) => !Number.isInteger(v) || v < 0)) return ['Every value must be a whole number, zero or more.'];
  const out: string[] = [];
  if (s.closeMinute > 24 * 60 || s.closeMinute <= s.openMinute) out.push('Closing time must be after opening time.');
  if (s.openMinute % 30 || s.closeMinute % 30) out.push('Opening and closing times must be on the hour or half hour.');
  if (s.hourlyPoints % 2) out.push('The hourly price must be an even number of points.');
  if (s.discountCapPercent > 100) out.push('The discount limit cannot be more than 100%.');
  const daily = Math.ceil((s.earnPointsPerHour * Math.max(0, s.closeMinute - s.openMinute)) / 60);
  if (s.earnPointsPerHour >= s.hourlyPoints) out.push('The hourly price must be higher than the points an owner earns in an hour.');
  if (daily >= s.dayPassPoints) out.push(`The day pass must cost more than the ${daily} points an owner can earn in a day.`);
  if (daily * 31 >= s.flexibleFee * POINTS_PER_RUPEE) out.push(`The flexible monthly fee must be more than ₹${Math.ceil((daily * 31) / POINTS_PER_RUPEE)}, the most owners can earn from one student in a month.`);
  return out;
}
