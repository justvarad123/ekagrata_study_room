import { AppError, callApi, closeSession, confirmPayment, DEFAULT_SETTINGS, extendPlan, formatTime, istDate, MemoryStore, MINUTE, publish, remind, seedDocs, sweep, transact, type Ctx, type Job, type Release, type Seat, type Session, type Student } from '@ekagrata/core';
import { CallError, type Backend, type Me } from './backend';

/** The real rules running in the browser with invented people. Nothing is sent anywhere. */
const PEOPLE: { id: string; label: string; admin?: boolean; s?: Partial<Student> }[] = [
  { id: 'bela', label: 'Bela, flexible monthly', s: { name: 'Bela Joshi' } },
  { id: 'dev', label: 'Dev, pays by the hour', s: { name: 'Dev Kulkarni', planEndsAt: null, boughtPoints: 640 } },
  { id: 'asha', label: 'Asha, reserved seat 042', s: { name: 'Asha Patil', category: 'reserved', seatId: '042' } },
  { id: 'owner', label: 'Study room admin', admin: true },
];
const FIRST = ['Rohan', 'Sneha', 'Omkar', 'Pooja', 'Tejas', 'Isha', 'Yash', 'Neha', 'Aditya', 'Kavya'], LAST = ['Shinde', 'Pawar', 'Deshmukh', 'More', 'Kale', 'Gaikwad', 'Jadhav', 'Bhosale'];

export async function demoBackend(): Promise<Backend> {
  const store = new MemoryStore(), real = Date.now();
  let shift = Date.parse(`${istDate(real)}T14:05:00+05:30`) - real, jobs: { at: number; job: Job }[] = [], orders = 0;
  const now = () => Date.now() + shift, newId = () => Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
  let me: Me | null = null; const watchers = new Set<(m: Me | null) => void>();
  const setMe = (id: string | null) => { const p = PEOPLE.find((x) => x.id === id); me = p ? { uid: p.id, phone: '+919800000000', isAdmin: !!p.admin } : null; if (p) select.value = p.id; watchers.forEach((w) => w(me)); };
  const ctx = (actorId: string, isAdmin: boolean): Ctx => ({
    store, now, newId, actorId, isAdmin, phone: '+919800000000',
    scheduler: { at: async (at, job) => { jobs.push({ at, job }); } }, notifier: { send: async () => [] },
    gateway: { createOrder: async () => ({ id: `demo_order_${++orders}` }) },
  });
  const system = ctx('system', true);

  // Invented people, seats and visits
  const docs = new Map(seedDocs(newId)), at = now(), t = (h: string) => Date.parse(`${istDate(at)}T${h}:00+05:30`);
  docs.set('settings/current', { id: 'current', ...DEFAULT_SETTINGS, flexiblePassCap: 60 });
  const person = (id: string, p: Partial<Student>) => docs.set(`students/${id}`, { id, name: id, phone: '+919800000000', category: 'flexible', status: 'active', seatId: null, planEndsAt: extendPlan(at - 12 * 86_400_000, null), dayPassDate: null, earnedPoints: 0, boughtPoints: 0, heldPoints: 0, owedPoints: 0, activeSessionId: null, fcmTokens: [], createdAt: at, ...p } satisfies Student as never);
  for (const p of PEOPLE) if (p.s) person(p.id, p.s);
  person('esha', { name: 'Esha Naik', status: 'pending', planEndsAt: null }); person('farhan', { name: 'Farhan Shaikh', category: 'reserved', status: 'pending', planEndsAt: null });
  const changed: string[] = [];
  for (let n = 1; n <= 150; n++) {
    const id = String(n).padStart(3, '0'), seat = docs.get(`seats/${id}`) as never as Seat, k = (n * 37) % 101, name = `${FIRST[n % 10]} ${LAST[(n * 3) % 8]}`;
    if (n === 77) { seat.blocked = true; changed.push(id); continue; }
    if (n <= 110) {
      const ownerId = n === 42 ? 'asha' : `r${id}`; seat.ownerId = ownerId; changed.push(id);
      if (n !== 42) person(ownerId, { name, category: 'reserved', seatId: id });
      if (n !== 42 && k < 14) docs.set(`releases/rel${id}`, { id: `rel${id}`, seatId: id, ownerId, startsAt: t('13:00'), endsAt: t(['16:00', '17:30', '19:00'][n % 3]!), status: 'active', endedAt: null } satisfies Release as never);
    } else if (![118, 131, 146].includes(n)) {
      const sid = `f${id}`, endsAt = n % 9 === 0 ? t('14:30') : t('20:00'); person(sid, { name, activeSessionId: `v${id}` }); changed.push(id);
      docs.set(`sessions/v${id}`, { id: `v${id}`, seatId: id, studentId: sid, releaseId: null, planUsed: 'monthly', startsAt: t('10:00'), endsAt, endedAt: null, hourlyPoints: 50, earnRate: 10, heldPoints: 0, chargedPoints: 0, earnedPoints: 0, status: 'active' } satisfies Session as never);
      seat.sessionId = `v${id}`; seat.occupiedUntil = endsAt; jobs.push({ at: endsAt, job: { kind: 'close', sessionId: `v${id}` } });
    }
  }
  store.load([...docs] as never);
  for (const id of changed) await transact(system, async (x) => publish(x, (await x.u.get<Seat>('seats', id))!, await x.u.query<Release>({ collection: 'releases', where: [['seatId', '==', id]] })));
  await callApi(system, 'adjustPoints', { studentId: 'asha', balance: 'earned', delta: 1040, reason: 'Points from last month', requestId: 'seed1' });
  await callApi(system, 'recordCash', { studentId: 'r007', purpose: 'reservedPlan', reason: 'Receipt 118', requestId: 'seed2' });

  // The demo bar
  const bar = document.createElement('div'); bar.className = 'demo'; bar.setAttribute('role', 'region'); bar.setAttribute('aria-label', 'Demo controls');
  const label = document.createElement('label'); label.textContent = 'Demo. You are '; const select = document.createElement('select');
  for (const p of PEOPLE) select.add(new Option(p.label, p.id)); label.append(select);
  const skip = document.createElement('button'); skip.type = 'button'; skip.textContent = 'Skip 30 min'; const time = document.createElement('span');
  bar.append(label, skip, time); document.body.prepend(bar);
  select.onchange = () => setMe(select.value);
  const tick = async () => {
    time.textContent = formatTime(now());
    const due = jobs.filter((j) => j.at <= now()); jobs = jobs.filter((j) => j.at > now());
    for (const { job } of due) await (job.kind === 'close' ? closeSession(system, job) : remind(system, job)).catch(console.error);
  };
  skip.onclick = () => { shift += 30 * MINUTE; void tick().then(() => sweep(system)); };
  setInterval(() => void tick(), 1000);
  setMe('bela'); void tick();

  const watch = <T,>(read: () => T, cb: (v: T) => void) => { let last = ''; const go = () => { const v = read(), s = JSON.stringify(v); if (s !== last) { last = s; cb(v); } }; const off = store.subscribe(go); queueMicrotask(go); return off; };
  return {
    now,
    watchMe: (cb) => { watchers.add(cb); cb(me); return () => { watchers.delete(cb); }; },
    sendCode: async () => async () => setMe(select.value),
    signOut: async () => setMe(null),
    watchDoc: (path, cb) => watch(() => store.read<never>(path), cb),
    watchQuery: (q, cb) => watch(() => store.select<never>(q), cb),
    async call(name, input) {
      try { return (await callApi(ctx(me!.uid, me!.isAdmin), name, input)) as never; }
      catch (e) { if (e instanceof AppError) throw new CallError(e.message, e.code, e.data); throw e; }
    },
    pay: (o) => new Promise((done) => {
      const d = document.createElement('dialog'); d.className = 'demo-pay';
      const p = document.createElement('p'); p.textContent = `Razorpay would open here to collect ₹${o.amountRupees.toLocaleString('en-IN')}. No money moves in the demo.`;
      const yes = document.createElement('button'), no = document.createElement('button'); yes.className = 'btn'; no.className = 'btn quiet'; yes.textContent = 'Pretend to pay'; no.textContent = 'Close';
      const row = document.createElement('div'); row.className = 'btn-row'; row.append(yes, no); d.append(p, row); document.body.append(d);
      yes.onclick = () => { d.close('yes'); setTimeout(() => void confirmPayment(system, { paymentId: o.paymentId, amountPaise: o.amountRupees * 100, razorpayPaymentId: 'demo' }), 1200); };
      no.onclick = () => d.close(); d.onclose = () => { d.remove(); done(d.returnValue === 'yes'); }; d.showModal();
    }),
    enableReminders: async () => false,
    demoScan: (id) => `/s/${id}?t=${store.read<Seat>(`seats/${id}`)!.qrToken}`,
  };
}
