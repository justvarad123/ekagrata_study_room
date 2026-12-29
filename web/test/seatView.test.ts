import { expect, it } from 'vitest';
import type { PublicSeat } from '@ekagrata/core';
import { openSeatFree, releaseChoices, seatView } from '../src/lib/seatView';
const at = (t: string) => Date.parse(`2027-01-05T${t}:00+05:30`);
const seat = (p: Partial<PublicSeat>): PublicSeat => ({ id: '001', section: 'A', reserved: false, blocked: false, busyUntil: 0, releaseStartsAt: null, releaseEndsAt: null, ...p });
const now = at('14:00');
it.each([
  ['an unallocated seat', {}, 'free', true],
  ['an unallocated seat in use', { busyUntil: at('15:00') }, 'busy', false],
  ['an unallocated seat whose visit is over', { busyUntil: at('13:59') }, 'free', true],
  ['a reserved seat', { reserved: true }, 'reserved', false],
  ['a lent seat', { reserved: true, releaseStartsAt: at('13:00'), releaseEndsAt: at('16:00') }, 'lent', true],
  ['a seat lent later', { reserved: true, releaseStartsAt: at('15:00'), releaseEndsAt: at('16:00') }, 'reserved', false],
  ['a lent seat past its return time', { reserved: true, releaseStartsAt: at('12:00'), releaseEndsAt: at('14:00') }, 'reserved', false],
  ['a lent seat in use', { reserved: true, busyUntil: at('16:00'), releaseStartsAt: at('13:00'), releaseEndsAt: at('16:00') }, 'busy', false],
  ['a blocked seat', { blocked: true }, 'blocked', false],
] as const)('shows %s correctly', (_n, p, status, claimable) => expect(seatView(seat(p), now, false)).toMatchObject({ status, claimable }));
it('says when a lent seat is waiting for regular seats to fill', () => {
  const s = seat({ reserved: true, releaseStartsAt: at('13:00'), releaseEndsAt: at('16:00') });
  expect(seatView(s, now, true)).toMatchObject({ claimable: false, detail: 'Opens when regular seats fill up. Free until 4:00 PM.' });
  expect(seatView(s, now, false).detail).toBe('Free until 4:00 PM.');
});
it('says when seats change', () => {
  expect(seatView(seat({ busyUntil: at('15:30') }), now, false).detail).toBe('In use until 3:30 PM at the latest.');
  expect(seatView(seat({ reserved: true, releaseStartsAt: at('15:00'), releaseEndsAt: at('16:00') }), now, false).detail).toBe('Free from 3:00 PM to 4:00 PM.');
});
it('knows whether any regular seat is free', () => {
  expect(openSeatFree([seat({ reserved: true }), seat({ blocked: true })], now)).toBe(false);
  expect(openSeatFree([seat({ busyUntil: at('13:00') })], now)).toBe(true);
});
it('offers half-hour return times until closing', () => {
  const t = releaseChoices(at('18:40'), at('20:00'));
  expect(t).toEqual([at('19:00'), at('19:30'), at('20:00')]);
  expect(releaseChoices(at('19:00'), at('20:00'))[0]).toBe(at('19:30'));
});
