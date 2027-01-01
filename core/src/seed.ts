import { DEFAULT_SETTINGS } from './points';
import type { Query } from './store';
import type { Seat, SeatMap } from './types';
export const SEAT_COUNT = 150;
export function seedDocs(newToken: () => string): [path: string, doc: { id: string; [k: string]: unknown }][] {
  const out: [string, { id: string; [k: string]: unknown }][] = [['settings/current', { id: 'current', ...DEFAULT_SETTINGS }]];
  const map: SeatMap = { id: 'map', seats: {} };
  for (let n = 1; n <= SEAT_COUNT; n++) {
    const id = String(n).padStart(3, '0'), section = 'ABC'[Math.floor((n - 1) / 50)]!;
    out.push([`seats/${id}`, { id, section, ownerId: null, blocked: false, qrToken: newToken(), sessionId: null, occupiedUntil: 0, updatedAt: 0 } satisfies Seat]);
    map.seats[id] = { id, section, reserved: false, blocked: false, busyUntil: 0, releaseStartsAt: null, releaseEndsAt: null };
  }
  out.push(['public/map', { ...map }]);
  return out;
}
/** What a backup holds: everything needed to carry on. Finished visits, point history and the admin log are left out. */
export const BACKUP: Query[] = [
  ...['settings', 'public', 'seats', 'students', 'admins', 'payments', 'stats'].map((collection) => ({ collection })),
  { collection: 'releases', where: [['status', '==', 'active']] }, { collection: 'sessions', where: [['status', '==', 'active']] }, { collection: 'earnedLots', where: [['open', '==', true]] },
];
export const BACKUP_COLLECTIONS = BACKUP.map((q) => q.collection);
export interface Backup { version: number; collections: Record<string, { id: string }[]> }
