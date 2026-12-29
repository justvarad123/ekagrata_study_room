import { expect, it } from 'vitest';
import { DEFAULT_SETTINGS, extendPlan, formatTime, isSlot, istDate, openingWindow } from '../src/index';
const ist = (s: string) => Date.parse(`${s}+05:30`);
it('uses the Indian calendar day', () => {
  expect(istDate(ist('2027-01-01T00:10:00'))).toBe('2027-01-01');
  expect(istDate(ist('2026-12-31T23:59:00'))).toBe('2026-12-31');
});
it('finds the opening window for a time', () => {
  const w = openingWindow(ist('2027-01-05T10:00:00'), DEFAULT_SETTINGS);
  expect(w).toEqual({ opensAt: ist('2027-01-05T08:00:00'), closesAt: ist('2027-01-05T20:00:00') });
});
it('knows half-hour slots', () => {
  expect(isSlot(ist('2027-01-05T14:30:00'))).toBe(true);
  expect(isSlot(ist('2027-01-05T14:10:00'))).toBe(false);
});
it('extends a plan by one calendar month', () => {
  expect(istDate(extendPlan(ist('2027-01-31T09:00:00'), null))).toBe('2027-02-28');
  expect(istDate(extendPlan(ist('2027-01-20T09:00:00'), ist('2027-01-25T09:00:00')))).toBe('2027-02-25');
  expect(istDate(extendPlan(ist('2027-01-20T09:00:00'), ist('2027-01-02T09:00:00')))).toBe('2027-02-20');
  expect(istDate(extendPlan(ist('2026-12-31T09:00:00'), null))).toBe('2027-01-31');
});
it('formats times in India', () => expect(formatTime(ist('2027-01-05T16:00:00'))).toBe('4:00 PM'));
