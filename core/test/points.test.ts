import { describe, expect, it } from 'vitest';
import { DEFAULT_SETTINGS, earnedPoints, hourlyCharge, renewalDiscount, settingsErrors } from '../src/index';
const H = 3_600_000, M = 60_000;
describe('earnedPoints', () => {
  it('pays 10 points for each hour, by the minute, rounded down', () => {
    expect(earnedPoints(0, 4 * H, 10)).toBe(40);
    expect(earnedPoints(0, 59 * M, 10)).toBe(9);
  });
  it('is never negative', () => expect(earnedPoints(10, 5, 10)).toBe(0));
});
describe('hourlyCharge', () => {
  it('charges each started 30-minute block', () => {
    expect(hourlyCharge(0, 1 * M, 50)).toBe(25);
    expect(hourlyCharge(0, 60 * M, 50)).toBe(50);
    expect(hourlyCharge(0, 61 * M, 50)).toBe(75);
  });
  it('always charges more than the owner earns', () => {
    for (let m = 1; m <= 720; m++) expect(hourlyCharge(0, m * M, 50)).toBeGreaterThan(earnedPoints(0, m * M, 10));
  });
});
describe('renewalDiscount', () => {
  it('turns points into rupees up to the cap', () => {
    expect(renewalDiscount(1040, 1400, 20)).toEqual({ points: 1040, rupees: 104 });
    expect(renewalDiscount(9999, 1400, 20)).toEqual({ points: 2800, rupees: 280 });
  });
  it('uses whole rupees only', () => expect(renewalDiscount(17, 1400, 20)).toEqual({ points: 10, rupees: 1 }));
});
describe('settingsErrors', () => {
  it('accepts the defaults', () => expect(settingsErrors(DEFAULT_SETTINGS)).toEqual([]));
  it.each([
    ['hourly price not above the earning rate', { hourlyPoints: 10 }],
    ['day pass not above a full day of earning', { dayPassPoints: 120 }],
    ['monthly fee not above a full month of earning', { flexibleFee: 372 }],
    ['odd hourly price', { hourlyPoints: 51 }],
    ['discount above 100%', { discountCapPercent: 101 }],
    ['negative fee', { reservedFee: -1 }],
    ['not a number', { minTopUpRupees: Number.NaN }],
    ['opening hours off a half hour', { openMinute: 490 }],
  ])('rejects %s', (_n, patch) => expect(settingsErrors({ ...DEFAULT_SETTINGS, ...patch })).toHaveLength(1));
  it('rejects closing before opening', () => expect(settingsErrors({ ...DEFAULT_SETTINGS, openMinute: 1200, closeMinute: 480 })).not.toEqual([]));
});
