# Study Room Seat Management Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

> **Changed on 1 January 2027:** the app takes no online payments. Everything here about Razorpay, orders and webhooks is dropped. An admin records cash and UPI payments instead. To stay on free plans, sign-in is by Google, the website is on Firebase Hosting, and the server is on Netlify instead of Cloud Functions and Cloud Run.

**Goal:** Build a web app that lets reserved students lend their seats, lets flexible students claim them by QR code, and rewards lenders with points without the study room losing money on the reward.

**Architecture:** Browsers read live data from Firestore; every write goes through Cloud Functions that run Firestore transactions. Money and time rules are pure functions in `shared/`, used by both the server and the website. Whether a claim is active is always worked out from its end time, so background jobs only tidy up.

**Tech Stack:** TypeScript, Next.js on Cloud Run, Firebase Authentication (phone), Firestore, Cloud Functions 2nd gen on Node 22, Cloud Tasks, Firebase Cloud Messaging, Razorpay, Vitest, Firebase Emulator Suite, Playwright.

**Spec:** [Study room seat management: design](https://claude.ai/artifact/JZ2shpMGVJD2CaY6CA6Vdw), approved 29 December 2026.

## Global Constraints

- 150 seats, numbered `001` to `150`; the seat ID is its number.
- 10 points = ₹1. Points are whole numbers; amounts sent to Razorpay are in paise.
- Default settings: reserved ₹1,400; flexible ₹1,000; hourly 50 points; day pass 400 points; earning rate 10 points an hour; discount cap 20%; earned points expire after 60 days; minimum top-up ₹100; 30-minute blocks.
- Opening hours default to 08:00–20:00 until the owners confirm them. The flexible pass cap defaults to 0, which stops sales until the admin sets it.
- All stored times are epoch milliseconds (UTC). All day and month rules use `Asia/Kolkata`. Server time only; never trust a time sent by the browser as "now".
- Region `asia-south1` wherever offered. Phone sign-in SMS is allowed for India only.
- Browsers never write to Firestore. Students never receive another student's name, phone number or ID.
- Seat status is shown with a label or icon as well as colour.
- Secrets live in Secret Manager; none in the repo.
- Out of scope: WhatsApp and SMS reminders, branches, native apps, seat transfer requests, advanced analytics.

## Review Focus

1. **Under 30 minutes left before the return time:** the claim is allowed, costs one block, and still ends at the return time. (Task 6)
2. **The owner scans their own seat while someone is using it:** the claim is refused, the return time is shown, and nobody is disturbed. (Task 6)
3. **Checkout is tapped twice, or races with the closing job:** points are settled once. (Task 7)
4. **The payment succeeds but the student closed the page, or the webhook is late:** the plan still becomes active once. (Task 9)
5. **A plan bought on 31 January, or renewed early:** it ends on 28 February, and early renewal adds to the remaining time. (Task 2)

## File Structure

```
package.json                     npm workspaces: shared, functions, web
firebase.json, firestore.rules, firestore.indexes.json
shared/src/
  types.ts                       all document types and error codes
  settings.ts                    defaults and loss protection
  points.ts                      earning, charging, discount
  time.ts                        IST days, opening hours, months, slots
functions/src/
  index.ts                       thin exports: auth check, validate, call use case
  lib/context.ts                 db, clock, scheduler, admin and student guards
  lib/ledger.ts                  the only code that changes balances
  usecases/                      one file per operation
functions/scripts/               seed.ts, make-admin.ts
functions/test/                  use case and rules tests on the emulator
web/src/lib/                     firebase client, callable wrappers, live hooks
web/src/app/(student)/           sign-in, map, my-seat, points, s/[seatId], plan
web/src/app/admin/               today, seats, students, money
web/e2e/                         Playwright tests
```

`functions` is bundled with esbuild so that `shared` ships inside it.

## Shared types

Defined in Task 1 and used by every task.

```ts
type Category = 'reserved' | 'flexible';
type PlanUsed = 'monthly' | 'dayPass' | 'hourly';

interface Student { id: string; name: string; phone: string; category: Category;
  status: 'pending' | 'active' | 'suspended'; planEndsAt: number | null;
  dayPassDate: string | null; earnedPoints: number; boughtPoints: number;
  heldPoints: number; activeSessionId: string | null; fcmTokens: string[] }

interface Seat { id: string; section: string; ownerId: string | null; blocked: boolean;
  qrToken: string; sessionId: string | null; occupiedUntil: number }

interface PublicSeat { id: string; section: string; freeUntil: number | null;
  status: 'open' | 'reserved' | 'released' | 'occupied' | 'blocked' }

interface Release { id: string; seatId: string; ownerId: string; startsAt: number;
  endsAt: number; status: 'active' | 'cancelled' | 'ended' }

interface Session { id: string; seatId: string; studentId: string; releaseId: string | null;
  planUsed: PlanUsed; startsAt: number; endsAt: number; endedAt: number | null;
  heldPoints: number; chargedPoints: number; earnedPoints: number;
  status: 'active' | 'closed' | 'overstayed' }

interface EarnedLot { id: string; remaining: number; expiresAt: number } // students/{id}/earnedLots

interface LedgerEntry { studentId: string; balance: 'earned' | 'bought' | 'held';
  delta: number; reason: 'earn' | 'topUp' | 'hold' | 'charge' | 'refund' | 'dayPass'
  | 'discount' | 'expire' | 'adjust'; refId: string; at: number; by: string }

interface Payment { id: string; studentId: string; purpose: 'reservedPlan' | 'flexiblePlan'
  | 'topUp'; amountRupees: number; discountPoints: number; status: 'created' | 'paid'
  | 'expired'; method: 'razorpay' | 'cash'; razorpayPaymentId: string | null; createdAt: number }

interface Settings { reservedFee: number; flexibleFee: number; hourlyPoints: number;
  dayPassPoints: number; earnPointsPerHour: number; discountCapPercent: number;
  earnedExpiryDays: number; minTopUpRupees: number; flexiblePassCap: number;
  openMinute: number; closeMinute: number }

type ErrorCode = 'SEAT_TAKEN' | 'SEAT_NOT_AVAILABLE' | 'SEAT_BLOCKED' | 'OPEN_SEATS_FIRST'
  | 'BAD_QR' | 'ALREADY_SEATED' | 'NO_PLAN' | 'NOT_ENOUGH_POINTS' | 'SUSPENDED' | 'CLOSED_NOW'
  | 'BAD_TIME' | 'OVERLAP' | 'RELEASE_CLAIMED' | 'PASSES_SOLD_OUT' | 'UNSAFE_SETTINGS' | 'NOT_ALLOWED'
```

Every use case has the form `(ctx: Ctx, input) => Promise<Output>`, where `Ctx = { db, now(): number, scheduler, actorId, isAdmin }`. Failures throw `AppError(code: ErrorCode, data?)`; `index.ts` turns them into `HttpsError`.

---

## Stage 1: Accounts and seats

### Task 1: Workspace, points rules and loss protection

**Files:**
- Create: `package.json`, `tsconfig.base.json`, `shared/package.json`, `shared/src/{types,settings,points}.ts`
- Test: `shared/test/{settings,points}.test.ts`

**Interfaces:**
- Produces: `DEFAULT_SETTINGS: Settings`; `settingsErrors(s: Settings): string[]`; `earnedPoints(startMs, endMs, ratePerHour): number`; `hourlyCharge(startMs, endMs, hourlyPoints): number`; `renewalDiscount(balance, feeRupees, capPercent): { points: number; rupees: number }`

- [ ] **Step 1: Write the failing tests**

```ts
const H = 3_600_000, M = 60_000;
expect(earnedPoints(0, 4 * H, 10)).toBe(40);
expect(earnedPoints(0, 59 * M, 10)).toBe(9);          // rounded down
expect(earnedPoints(10, 5, 10)).toBe(0);
expect(hourlyCharge(0, 1 * M, 50)).toBe(25);          // one started block
expect(hourlyCharge(0, 60 * M, 50)).toBe(50);
expect(hourlyCharge(0, 61 * M, 50)).toBe(75);
expect(renewalDiscount(1040, 1400, 20)).toEqual({ points: 1040, rupees: 104 });
expect(renewalDiscount(9999, 1400, 20)).toEqual({ points: 2800, rupees: 280 });
expect(renewalDiscount(17, 1400, 20)).toEqual({ points: 10, rupees: 1 });
expect(settingsErrors(DEFAULT_SETTINGS)).toEqual([]);
expect(settingsErrors({ ...DEFAULT_SETTINGS, hourlyPoints: 10 })).toHaveLength(1);
expect(settingsErrors({ ...DEFAULT_SETTINGS, dayPassPoints: 120 })).toHaveLength(1);
expect(settingsErrors({ ...DEFAULT_SETTINGS, flexibleFee: 372 })).toHaveLength(1);
```

- [ ] **Step 2: Run** `npm test -w shared`. Expected: FAIL, modules not found.
- [ ] **Step 3: Implement.** `settingsErrors` rejects: earning rate ≥ hourly price; rate × opening hours ≥ day pass; rate × opening hours × 31 ≥ flexible fee × 10; an odd `hourlyPoints`; `discountCapPercent` outside 0–100; closing not after opening; negative or fractional values.
- [ ] **Step 4: Run** `npm test -w shared`. Expected: PASS.
- [ ] **Step 5: Commit** `add points rules and loss protection`

### Task 2: Time rules

**Files:** Create `shared/src/time.ts`; Test `shared/test/time.test.ts`

**Interfaces:**
- Produces: `istDate(ms): string` (`YYYY-MM-DD`); `openingWindow(ms, s: Settings): { opensAt: number; closesAt: number }`; `isSlot(ms): boolean` (on a 30-minute IST boundary); `extendPlan(now, planEndsAt: number | null): number`

- [ ] **Step 1: Write the failing tests**

```ts
const ist = (s: string) => Date.parse(`${s}+05:30`);
expect(istDate(ist('2027-01-01T00:10:00'))).toBe('2027-01-01');
expect(openingWindow(ist('2027-01-05T10:00:00'), DEFAULT_SETTINGS).closesAt).toBe(ist('2027-01-05T20:00:00'));
expect(isSlot(ist('2027-01-05T14:30:00'))).toBe(true);
expect(isSlot(ist('2027-01-05T14:10:00'))).toBe(false);
// end of month, and early renewal keeps the remaining days
expect(istDate(extendPlan(ist('2027-01-31T09:00:00'), null))).toBe('2027-02-28');
expect(istDate(extendPlan(ist('2027-01-20T09:00:00'), ist('2027-01-25T09:00:00')))).toBe('2027-02-25');
expect(istDate(extendPlan(ist('2027-01-20T09:00:00'), ist('2027-01-02T09:00:00')))).toBe('2027-02-20');
```

- [ ] **Step 2: Run** `npm test -w shared`. Expected: FAIL.
- [ ] **Step 3: Implement** with a fixed +05:30 offset (India has no daylight saving). `extendPlan` adds one calendar month to the later of `now` and `planEndsAt`, clamped to the month's last day.
- [ ] **Step 4: Run** again. Expected: PASS. **Step 5: Commit** `add IST time rules`

### Task 3: Firebase project, sign-in profile and security rules

**Files:**
- Create: `firebase.json`, `firestore.rules`, `firestore.indexes.json`, `functions/package.json`, `functions/src/{index.ts,lib/context.ts,lib/errors.ts}`, `functions/src/usecases/saveProfile.ts`, `functions/scripts/{seed,make-admin}.ts`
- Test: `functions/test/{rules,saveProfile}.test.ts`

**Interfaces:**
- Consumes: shared types, `DEFAULT_SETTINGS`
- Produces: `Ctx`, `AppError`, `requireStudent(ctx, tx)` (throws `SUSPENDED` or `NOT_ALLOWED`), `requireAdmin(ctx)`; `saveProfile(ctx, { name, category })`, which creates a `pending` student with the phone from the auth token; test helper `makeCtx(overrides)`

- [ ] **Step 1: Write failing rules tests:** a student can read their own `students` document, `publicSeats`, and their own sessions, releases, payments and ledger; cannot read another student's; cannot read `seats` or `auditLog`; cannot write to any collection, including their own balance. An admin (custom claim `admin: true`) can read everything and write nothing directly.
- [ ] **Step 2: Write a failing `saveProfile` test:** a new user is `pending` with zero balances; a second call updates the name only and never resets balances, status or category.
- [ ] **Step 3: Run** `npm test -w functions` (script: `firebase emulators:exec --only firestore "vitest run"`). Expected: FAIL.
- [ ] **Step 4: Implement.** `seed.ts` creates 150 `seats` with a random 128-bit `qrToken`, the matching `publicSeats` as `open`, and `settings/current`; running it twice changes nothing. `make-admin.ts <phone>` sets the claim.
- [ ] **Step 5: Run** again. Expected: PASS. **Step 6: Commit** `add Firebase setup, profiles and security rules`

### Task 4: Admin seat and student operations

**Files:** Create `functions/src/usecases/{allocateSeat,blockSeat,rotateQr,setStudentStatus,updateSettings}.ts`, `functions/src/lib/{publicSeat,audit}.ts`; Test `functions/test/admin.test.ts`

**Interfaces:**
- Produces: `allocateSeat(ctx, { seatId, studentId: string | null })`; `blockSeat(ctx, { seatId, blocked, reason })`; `rotateQr(ctx, { seatId })`; `setStudentStatus(ctx, { studentId, status, category?, reason })`; `updateSettings(ctx, settings)`; `writePublicSeat(tx, seat, release, session, now)`, the only writer of `publicSeats`; `audit(tx, ctx, action, reason, before, after)`

- [ ] **Step 1: Write failing tests:** a non-admin gets `NOT_ALLOWED`; a student cannot own two seats; a flexible student cannot own a seat; allocating a seat makes its public status `reserved`; blocking a seat in use throws `SEAT_TAKEN`; unsafe prices throw `UNSAFE_SETTINGS` and leave settings unchanged; each success writes one `auditLog` entry.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement. Step 4: Run**; expected PASS.
- [ ] **Step 5: Commit** `add admin seat and student operations`

---

## Stage 2: Seat sharing

### Task 5: Release a seat

**Files:** Create `functions/src/usecases/{releaseSeat,cancelRelease}.ts`; Test `functions/test/release.test.ts`

**Interfaces:**
- Produces: `releaseSeat(ctx, { seatId, startsAt: number | 'now', endsAt }): Promise<{ releaseId }>`; `cancelRelease(ctx, { releaseId })`

- [ ] **Step 1: Write failing tests:** the owner can release now until 16:00; an admin can release for the owner; anyone else gets `NOT_ALLOWED`; `BAD_TIME` when an end or a scheduled start is off a 30-minute boundary, outside opening hours, spans two days, or starts more than 7 days ahead; an overlapping release throws `OVERLAP`, while back-to-back releases are allowed; an owner whose plan has expired gets `NO_PLAN`; the owner can cancel an unclaimed release; with an active session, the owner gets `RELEASE_CLAIMED`.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement** in one transaction that reads the seat's `active` releases and writes to the seat document, so that concurrent releases conflict.
- [ ] **Step 4: Run**; expected PASS. **Step 5: Commit** `add seat release and cancel`

### Task 6: Claim a seat

**Files:** Create `functions/src/usecases/claimSeat.ts`, `functions/src/lib/ledger.ts`; Test `functions/test/claim.test.ts`

**Interfaces:**
- Produces: `claimSeat(ctx, { seatId, qrToken, minutes?: number }): Promise<{ kind: 'session'; sessionId; endsAt; heldPoints } | { kind: 'attendance' }>`; `moveBalance(tx, student, entry: LedgerEntry)`, which updates the balance and adds the ledger entry together and throws `NOT_ENOUGH_POINTS` below zero

Rules, in this order:

1. The QR token must match, the student must be active, the seat must not be blocked, and the room must be open.
2. If the scanner owns the seat: with a session running on it, throw `SEAT_TAKEN` with `endsAt`; otherwise end any unclaimed current release, record attendance and return `attendance`.
3. A student whose active session has `endsAt > now` gets `ALREADY_SEATED`.
4. A seat with `occupiedUntil > now` throws `SEAT_TAKEN`. A reserved seat with no current release throws `SEAT_NOT_AVAILABLE`.
5. For a released seat, throw `OPEN_SEATS_FIRST` if any unowned, unblocked seat has `occupiedUntil <= now`. Query this inside the transaction with `limit(1)`.
6. Plan order: active monthly plan, then a day pass for today, then hourly. Reserved students cannot claim other seats except through the admin.
7. The limit is the release end, or closing time for an unowned seat. Monthly and day pass sessions run to the limit. An hourly session ends at `min(now + minutes, limit)` and holds `hourlyCharge(...)` points; `minutes` must be a multiple of 30.

- [ ] **Step 1: Write failing tests** for each rule above, plus:

```ts
it('gives a seat to exactly one of 50 simultaneous scans', async () => {
  const r = await Promise.allSettled(fifty.map(s => claimSeat(ctxFor(s), scan('001'))));
  expect(r.filter(x => x.status === 'fulfilled')).toHaveLength(1);
});
it('allows a claim with 20 minutes left, for one block', async () => {
  const c = await claimSeat(at('15:40'), { ...releasedUntil1600, minutes: 30 });
  expect(c).toMatchObject({ endsAt: ist('16:00'), heldPoints: 25 });
});
it('refuses the owner while someone is seated', async () => {
  await expect(claimSeat(ownerCtx, scan('001'))).rejects.toMatchObject({ code: 'SEAT_TAKEN' });
});
it('frees a seat at its end time with no background job', async () => { /* claim at 14:00 to 15:00, no closeSession, second claim at 15:00 succeeds */ });
```

- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement** as one transaction; attendance goes to `attendance/{istDate}_{studentId}`. Raise the transaction's `maxAttempts` until the 50-scan test is stable, and map a final contention failure to `SEAT_TAKEN`.
- [ ] **Step 4: Run**; expected PASS, five runs in a row. **Step 5: Commit** `add QR seat claim`

### Task 7: Check out, automatic return and overstays

**Files:** Create `functions/src/usecases/{checkOut,closeSession,endSession,sweep}.ts`, `functions/src/lib/settle.ts`; Test `functions/test/close.test.ts`

**Interfaces:**
- Produces: `settle(tx, session, endedAt, status)`; `checkOut(ctx, { sessionId })`; `closeSession(ctx, { sessionId })` for Cloud Tasks; `endSession(ctx, { sessionId, reason })` for the admin; `sweep(ctx)`, scheduled every 5 minutes

- [ ] **Step 1: Write failing tests:**
  - Released seat, 14:00–16:00: checkout at 15:00 earns the owner 10 points as one `earnedLot` expiring in 60 days; the seat can be claimed again until 16:00.
  - An hourly student who held 100 points and leaves after 61 minutes is charged 75 and refunded 25.
  - A session on an unowned seat earns nobody anything.
  - No checkout: at the end time, `closeSession` marks it `overstayed`, stops earning at `endsAt`, and returns the seat to its owner.
  - A late checkout turns `overstayed` into `closed` without changing points.
  - `checkOut` twice, and `checkOut` with `closeSession` at once, both leave exactly one set of ledger entries.
  - `closeSession` before `endsAt` does nothing.
  - `sweep` closes a session whose task never ran, and marks past releases `ended`.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement.** `settle` does nothing unless the session is still `active` in the transaction. `claimSeat` schedules `closeSession` at `endsAt` after its transaction commits.
- [ ] **Step 4: Run**; expected PASS. **Step 5: Commit** `add checkout and automatic seat return`

### Task 8: Reminders

**Files:** Create `functions/src/usecases/{remind,saveFcmToken}.ts`; Test `functions/test/remind.test.ts`

**Interfaces:**
- Produces: `remind(ctx, { sessionId, minutesLeft: 15 | 5 | 0 })`; `saveFcmToken(ctx, { token })`

- [ ] **Step 1: Write failing tests:** `claimSeat` schedules 15, 5 and 0 minutes before the end and skips times already past; no message goes out after checkout; a dead token is removed; an overstay sends a push to admins.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement** with Firebase Cloud Messaging. Text: `Seat 001 is due back in 15 minutes, at 4:00 PM.` The website's own countdown is the fallback, because iPhones allow web notifications only when the site is added to the Home Screen.
- [ ] **Step 4: Run**; expected PASS. **Step 5: Commit** `add return reminders`

---

## Stage 3: Points and payments

### Task 9: Razorpay orders, webhook and cash

**Files:** Create `functions/src/usecases/{createOrder,razorpayWebhook,recordCash,buyDayPass}.ts`, `functions/src/lib/{razorpay,activate}.ts`; Test `functions/test/payments.test.ts`

**Interfaces:**
- Consumes: `extendPlan`, `renewalDiscount`, `moveBalance`
- Produces: `createOrder(ctx, { purpose, topUpRupees? }): Promise<{ orderId, amountRupees, discountPoints }>`; `handleWebhook(ctx, rawBody: Buffer, signature: string)`; `recordCash(ctx, { studentId, purpose, topUpRupees?, reason })`; `buyDayPass(ctx)`; `activate(tx, payment, now)`

- [ ] **Step 1: Write failing tests:**
  - A reserved renewal with 1,040 earned points creates an order for ₹1,296, or 129,600 paise.
  - The browser cannot choose the price: extra input fields are ignored.
  - Top-ups below ₹100 or not in whole rupees are rejected; ₹100 adds 1,000 bought points.
  - Selling past `flexiblePassCap` throws `PASSES_SOLD_OUT`; renewing an active pass is always allowed.
  - A wrong signature changes nothing and returns 400.
  - The same `order.paid` event twice extends the plan once.
  - A webhook with no browser callback still activates the plan.
  - A webhook after the order was marked `expired` still activates the plan, takes whatever discount points remain, and writes an audit entry for any shortfall.
  - A day pass costs 400 bought points and cannot be bought twice for one day.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement.** Verify HMAC-SHA256 over the raw body with a constant-time comparison. Make the paid check and `activate` one transaction. The payment document ID is the Razorpay order ID.
- [ ] **Step 4: Run**; expected PASS. **Step 5: Commit** `add payments and point top-ups`

### Task 10: Discount holds, expiry and adjustments

**Files:** Create `functions/src/usecases/{expirePoints,expireOrders,adjustPoints}.ts`; Modify `functions/src/lib/ledger.ts`; Test `functions/test/points.test.ts`

**Interfaces:**
- Produces: `spendEarned(tx, studentId, points, refId)`, oldest lot first; `returnEarned(tx, studentId, refId)`; `expirePoints(ctx)` daily; `expireOrders(ctx)` with the sweep; `adjustPoints(ctx, { studentId, balance, delta, reason })`

- [ ] **Step 1: Write failing tests:** creating an order takes the points out at once, so two orders cannot use the same points; an unpaid order expires after 30 minutes and returns points to their original lots with their original expiry; the oldest lot is spent first; a 60-day-old lot expires once; an adjustment needs a reason and cannot go below zero; after 200 random operations, each balance equals the sum of its ledger entries.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement. Step 4: Run**; expected PASS.
- [ ] **Step 5: Commit** `add point expiry and renewal discount`

---

## Stage 4: Website and launch

### Task 11: Sign-in and live seat map

**Files:** Create `web/src/lib/{firebase,api,useLive}.ts`, `web/src/lib/seatView.ts`, `web/src/app/(student)/{sign-in,map}/page.tsx`, `web/src/components/{SeatGrid,SeatSheet}.tsx`; Test `web/test/seatView.test.ts`, `web/e2e/map.spec.ts`

**Interfaces:**
- Produces: `seatView(seat: PublicSeat, now, openSeatFree: boolean): { label; icon; claimable; detail }`; `api.<useCase>(input)` typed wrappers that turn each `ErrorCode` into one plain sentence

- [ ] **Step 1: Write failing `seatView` tests:** a `released` seat past `freeUntil` shows as reserved; an `occupied` unowned seat past `freeUntil` shows as free; a released seat while open seats remain says `Opens when regular seats fill up`.
- [ ] **Step 2: Write a failing Playwright test:** sign in with an emulator phone number, search `042`, filter to free seats, and see a seat change when another session claims it, without a reload.
- [ ] **Step 3: Run** `npm test -w web` and `npm run e2e -w web`; expected FAIL. **Step 4: Implement** mobile-first at 360 px, with keyboard-reachable seats whose accessible names include number and status. **Step 5: Run**; expected PASS.
- [ ] **Step 6: Commit** `add sign-in and live seat map`

### Task 12: Student screens

**Files:** Create `web/src/app/(student)/{my-seat,points,plan}/page.tsx`, `web/src/app/s/[seatId]/page.tsx`, `web/src/components/{ReleaseForm,Countdown,PayButton}.tsx`; Test `web/e2e/student.spec.ts`

- [ ] **Step 1: Write failing Playwright tests:**
  - A reserved student releases a seat until 4 PM in three taps or fewer from My seat, then cancels it.
  - A flexible student opens the QR link, signs in, and returns to the same seat. They see the cost and end time before confirming, then the countdown, and check out.
  - The renewal screen shows the fee, points used and final amount: `₹1,400 − ₹104 = ₹1,296`.
  - After payment, the screen waits for the server's confirmation rather than trusting the browser callback.
- [ ] **Step 2: Run**; expected FAIL. **Step 3: Implement** using only Task 11's `api`. **Step 4: Run**; expected PASS.
- [ ] **Step 5: Commit** `add student screens`

### Task 13: Admin screens and reports

**Files:** Create `web/src/app/admin/{layout,today/page,seats/page,students/page,money/page}.tsx`, `functions/src/usecases/{report,seatQrSheet}.ts`; Test `functions/test/report.test.ts`, `web/e2e/admin.spec.ts`

**Interfaces:**
- Produces: `report(ctx, { from, to }): Promise<{ incomeRupees; pointsEarned; pointsOwed; hoursReleased; hoursReused; attendance[] }>`; an `.xlsx` export of students, attendance and payments; a printable QR sheet

- [ ] **Step 1: Write a failing `report` test** with a fixed set of sessions and payments, checking each total by hand-worked values, including that points owed counts unexpired lots only.
- [ ] **Step 2: Write failing Playwright tests:** a student opening `/admin` is turned away; the admin allocates a seat, ends a claim with a reason, records a cash payment, and sees the reason when unsafe prices are rejected.
- [ ] **Step 3: Run**; expected FAIL. **Step 4: Implement.** Export cells that begin with `=`, `+`, `-` or `@` are written as text. **Step 5: Run**; expected PASS.
- [ ] **Step 6: Commit** `add admin screens and reports`

### Task 14: Deploy and trial

**Files:** Create `web/Dockerfile`, `.github/workflows/ci.yml`, `docs/runbook.md`

Needs from the owners: a Firebase project on the Blaze plan with a budget alert, a Razorpay account, and a domain if wanted.

- [ ] **Step 1:** CI runs all unit, emulator and Playwright tests on every push.
- [ ] **Step 2:** Create separate `staging` and `production` projects. Deploy rules, indexes, functions and the Cloud Run site to staging.
- [ ] **Step 3:** On staging with Razorpay test mode, run one full cycle: allocate, release, scan with a real phone, overstay, check out, earn, renew with the discount.
- [ ] **Step 4:** Write the runbook: backups, restoring, ending a stuck claim, replacing a QR code, refunding, adding an admin.
- [ ] **Step 5:** Deploy to production only with the owners' go-ahead. Trial 10 seats for one week, compare the ledger with Razorpay daily, then print the remaining QR codes.
- [ ] **Step 6: Commit** `add deployment and runbook`

## Owner decisions still open

These don't block Stages 1–3: opening hours, number of reserved seats, flexible pass cap, refund policy, and parental consent if any student is under 18. All five must be settled before Task 14, Step 5.
