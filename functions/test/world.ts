import { randomUUID } from 'node:crypto';
import { DEFAULT_SETTINGS, MemoryStore, type Ctx, type Job, type LedgerEntry, type Payment, type Query, type Release, type Seat, type Session, type Settings, type Store, type Student } from '@ekagrata/core';

export const DAY1 = '2027-01-05';
export const at = (time: string, day = DAY1) => Date.parse(`${day}T${time.padStart(5, '0')}:00+05:30`);
export const FAR = Date.parse('2027-12-31T00:00:00+05:30');

async function newStore(): Promise<Store> {
  if (!process.env.FIRESTORE_EMULATOR_HOST) return new MemoryStore();
  const { emulatorStore } = await import('./emulator');
  return emulatorStore(`demo-${randomUUID().slice(0, 18)}`);
}
export class World {
  clock = at('14:00');
  jobs: { at: number; job: Job }[] = [];
  sent: { tokens: string[]; title: string; body: string }[] = [];
  deadTokens: string[] = [];
  orders: { amountPaise: number; receipt: string }[] = [];
  gatewayFails = false;
  constructor(readonly store: Store) {}
  ctx(actorId: string, isAdmin = false): Ctx {
    return {
      store: this.store, now: () => this.clock, newId: () => randomUUID(), actorId, isAdmin, phone: '+919800000000',
      scheduler: { at: async (time, job) => { this.jobs.push({ at: time, job }); } },
      notifier: { send: async (tokens, title, body) => { this.sent.push({ tokens, title, body }); return tokens.filter((t) => this.deadTokens.includes(t)); } },
      gateway: { createOrder: async (o) => { if (this.gatewayFails) throw new Error('down'); this.orders.push(o); return { id: `order_${this.orders.length}` }; } },
    };
  }
  get admin() { return this.ctx('admin', true); }
  put(path: string, doc: object) { return this.store.run(async (tx) => tx.set(path, doc)); }
  doc<T>(path: string) { return this.store.run((tx) => tx.get<T>(path)) as Promise<T>; }
  list<T>(collection: string, ...where: NonNullable<Query['where']>) { return this.store.run((tx) => tx.query<T>({ collection, where })); }
  student(id: string) { return this.doc<Student>(`students/${id}`); }
  seat(id: string) { return this.doc<Seat>(`seats/${id}`); }
  session(id: string) { return this.doc<Session>(`sessions/${id}`); }
  release(id: string) { return this.doc<Release>(`releases/${id}`); }
  payment(id: string) { return this.doc<Payment>(`payments/${id}`); }
  ledger(studentId: string) { return this.list<LedgerEntry>('pointsLedger', ['studentId', '==', studentId]); }
  async addStudent(id: string, patch: Partial<Student> = {}) {
    await this.put(`students/${id}`, {
      id, name: id, phone: '+910000000000', category: 'flexible', status: 'active', seatId: null, planEndsAt: FAR, dayPassDate: null,
      earnedPoints: 0, boughtPoints: 0, heldPoints: 0, owedPoints: 0, activeSessionId: null, fcmTokens: [], createdAt: 0, ...patch,
    } satisfies Student);
    return this.ctx(id);
  }
  async addSeat(id: string, patch: Partial<Seat> = {}) {
    const s = { id, section: 'A', ownerId: null, blocked: false, qrToken: `qr-${id}`, sessionId: null, occupiedUntil: 0, updatedAt: 0, ...patch };
    await this.put(`seats/${id}`, s);
    await this.put(`publicSeats/${id}`, { id, section: 'A', reserved: s.ownerId !== null, blocked: s.blocked, busyUntil: 0, releaseStartsAt: null, releaseEndsAt: null });
  }
  settings(patch: Partial<Settings> = {}) { return this.put('settings/current', { id: 'current', ...DEFAULT_SETTINGS, ...patch }); }
}
/** Asha owns seat 001; Bela and Chitra are flexible; no seat is unallocated. */
export async function world() {
  const w = new World(await newStore());
  await w.settings();
  await w.addStudent('asha', { category: 'reserved' });
  await w.addStudent('bela');
  await w.addStudent('chitra');
  await w.addSeat('001', { ownerId: 'asha' });
  return w;
}
export const scan = (seatId: string, minutes?: number) => ({ seatId, qrToken: `qr-${seatId}`, ...(minutes ? { minutes } : {}) });
