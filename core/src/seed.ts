import { DEFAULT_SETTINGS } from './points';
import type { PublicSeat, Seat } from './types';
export const SEAT_COUNT = 150;
export function seedDocs(newToken: () => string): [path: string, doc: { id: string; [k: string]: unknown }][] {
  const out: [string, { id: string; [k: string]: unknown }][] = [['settings/current', { id: 'current', ...DEFAULT_SETTINGS }]];
  for (let n = 1; n <= SEAT_COUNT; n++) {
    const id = String(n).padStart(3, '0'), section = 'ABC'[Math.floor((n - 1) / 50)]!;
    out.push([`seats/${id}`, { id, section, ownerId: null, blocked: false, qrToken: newToken(), sessionId: null, occupiedUntil: 0, updatedAt: 0 } satisfies Seat]);
    out.push([`publicSeats/${id}`, { id, section, reserved: false, blocked: false, busyUntil: 0, releaseStartsAt: null, releaseEndsAt: null } satisfies PublicSeat]);
  }
  return out;
}
