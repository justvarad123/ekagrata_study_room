'use client';
import { useCallback, useState } from 'react';
import { DAY, formatDate, formatTime, istDate, renewalDiscount, type EarnedLot, type LedgerEntry, type LedgerReason, type Payment, type Session } from '@ekagrata/core';
import { useAction, useApp, useQuery } from '@/lib/hooks';
import { usePay } from '@/lib/pay';
import { Button, Choices, duration, Empty, points, Problem, Row, rupees } from '@/ui/kit';

const REASON: Record<LedgerReason, string> = { earn: 'Someone used your seat', topUp: 'Points bought', hold: 'Seat taken', charge: 'Time used', refund: 'Unused time returned', dayPass: 'Day pass', discount: 'Used on your fee', discountReturned: 'Returned, fee not paid', expire: 'Expired', adjust: 'Changed by the study room', repay: 'Repaid points used twice' };

export function Plan() {
  const { student, toast, now } = useApp();
  const onPaid = useCallback((p: Payment) => toast(p.purpose === 'topUp' ? `${points(p.amountRupees * 10)} added.` : 'Paid. Your plan is active.'), [toast]);
  const pay = usePay(onPaid);
  if (!student) return <h1>Plans are for students</h1>;
  const active = (student.planEndsAt ?? 0) > now;
  return <>
    <div className="stack"><h1>{active ? `Your plan runs until ${formatDate(student.planEndsAt!)}` : 'You have no monthly plan right now'}</h1>
      {active && student.planEndsAt! - now < 5 * DAY && <p className="note">It ends in {Math.ceil((student.planEndsAt! - now) / DAY)} days. Renewing now keeps the days you have left.</p>}</div>
    {pay.waiting && <p className="note" role="status">Waiting for the bank to confirm your payment. You can close this page; it will still go through.</p>}
    <Problem text={pay.error} />
    {student.category === 'reserved' ? <Reserved pay={pay} active={active} /> : <Flexible pay={pay} active={active} />}
    <History />
    <Reminders />
  </>;
}
type Pay = ReturnType<typeof usePay>;
function Reserved({ pay, active }: { pay: Pay; active: boolean }) {
  const { student, settings, now, me } = useApp();
  const lots = useQuery<EarnedLot>({ collection: 'earnedLots', where: [['studentId', '==', me!.uid], ['open', '==', true]] });
  const unpaid = useQuery<Payment>({ collection: 'payments', where: [['studentId', '==', me!.uid], ['status', '==', 'created']] })?.find((p) => p.purpose === 'reservedPlan' && p.createdAt > now - 30 * 60_000);
  const cancel = useAction(), { backend } = useApp();
  if (!settings || !lots) return null;
  const usable = lots.filter((l) => l.expiresAt > now).sort((a, b) => a.expiresAt - b.expiresAt), balance = usable.reduce((n, l) => n + l.remaining, 0);
  const fresh = renewalDiscount(balance, settings.reservedFee, settings.discountCapPercent), next = usable[0];
  // While a payment is open, the points are already set aside for it, so show that payment's figures.
  const d = unpaid ? { points: unpaid.discountPoints, rupees: unpaid.discountPoints / 10 } : fresh, owed = Math.ceil((unpaid?.owedPoints ?? student!.owedPoints) / 10);
  const total = unpaid?.amountRupees ?? settings.reservedFee - d.rupees + owed;
  return <>
    <section className="stack"><h2>Points from lending</h2><p className="balance">{balance.toLocaleString('en-IN')} <small>points, worth {rupees(Math.floor(balance / 10))}</small></p>
      <p className="lead">You earn {settings.earnPointsPerHour} points for each hour someone uses your seat.{next ? ` ${points(next.remaining)} expire on ${formatDate(next.expiresAt)}.` : ''}</p></section>
    <section className="offer"><h2>Next month</h2>
      <dl><Row label="Reserved seat">{rupees(settings.reservedFee)}</Row><Row label={`Points used (${d.points.toLocaleString('en-IN')})`}>− {rupees(d.rupees)}</Row>{owed > 0 && <Row label="Points used twice, to repay">+ {rupees(owed)}</Row>}<div className="row total"><dt>You pay</dt><dd>{rupees(total)}</dd></div></dl>
      <small>Points can cover up to {settings.discountCapPercent}% of the fee.</small>
      {!student!.seatId && <Empty>You can pay once the study room gives you a seat.</Empty>}
      <Button busy={pay.busy || pay.waiting} disabled={!student!.seatId || student!.status !== 'active'} onClick={() => pay.start('reservedPlan')}>{unpaid ? 'Finish paying' : active ? 'Renew for' : 'Pay'} {rupees(total)}</Button>
      {unpaid && !pay.waiting && <><p className="lead">You started this payment but did not finish.{unpaid.discountPoints ? ` ${points(unpaid.discountPoints)} are set aside for it.` : ''}</p><Problem text={cancel.error} /><Button kind="quiet" busy={cancel.busy} onClick={() => cancel.run(() => backend.call('cancelOrder', { paymentId: unpaid.id }))}>Cancel this payment</Button></>}</section>
  </>;
}
function Flexible({ pay, active }: { pay: Pay; active: boolean }) {
  const { student, settings, now, backend, toast } = useApp(), day = useAction(), [amount, setAmount] = useState(100);
  if (!settings) return null;
  const off = student!.status !== 'active', hasDay = student!.dayPassDate === istDate(now), short = student!.boughtPoints < settings.dayPassPoints;
  const amounts = [1, 2, 5].map((n) => n * settings.minTopUpRupees);
  return <>
    <section className="offer"><header><h2>Monthly</h2><b>{rupees(settings.flexibleFee)}</b></header><p className="lead">Any free seat, as often as you like, for a month. A seat is not guaranteed.</p>
      <Button busy={pay.busy || pay.waiting} disabled={off} onClick={() => pay.start('flexiblePlan')}>{active ? 'Renew' : 'Pay'} for {rupees(settings.flexibleFee)}</Button></section>
    <section className="offer"><header><h2>By the hour or day</h2><b>{points(student!.boughtPoints)}</b></header>
      <p className="lead">{settings.hourlyPoints} points an hour, or {settings.dayPassPoints} points for the whole day. 10 points cost ₹1.{student!.heldPoints ? ` ${points(student!.heldPoints)} are held for your current seat.` : ''}</p>
      <Choices label="Buy points" value={amount} onChange={setAmount} options={amounts.map((a) => ({ value: a, text: `${rupees(a)} for ${(a * 10).toLocaleString('en-IN')}` }))} />
      <Problem text={day.error} />
      <div className="btn-row"><Button kind={active ? 'quiet' : 'main'} busy={pay.busy || pay.waiting} disabled={off} onClick={() => pay.start('topUp', amount)}>Buy for {rupees(amount)}</Button>
        {!active && <Button kind="quiet" busy={day.busy} disabled={off || hasDay || short} onClick={() => day.run(async () => { await backend.call('buyDayPass', {}); toast('Day pass active until closing time.'); })}>{hasDay ? 'Day pass active today' : `Use ${settings.dayPassPoints} for a day pass`}</Button>}</div>
    </section>
  </>;
}
function History() {
  const { me, student } = useApp();
  const ledger = useQuery<LedgerEntry>({ collection: 'pointsLedger', where: [['studentId', '==', me!.uid]], orderBy: ['at', 'desc'], limit: 60 });
  const visits = useQuery<Session>({ collection: 'sessions', where: [['studentId', '==', me!.uid]], orderBy: ['startsAt', 'desc'], limit: 20 });
  const rows = (ledger ?? []).filter((e) => e.balance !== 'held');
  return <section className="stack"><h2>History</h2>
    {!rows.length && !visits?.length && <Empty>Your points and visits will show here.</Empty>}
    {rows.length > 0 && <dl>{rows.slice(0, 20).map((e) => <Row key={e.id} label={<>{REASON[e.reason]}<br /><small>{formatDate(e.at)}, {formatTime(e.at)}</small></>}>{e.delta > 0 ? '+' : '−'}{Math.abs(e.delta).toLocaleString('en-IN')}</Row>)}</dl>}
    {student!.category === 'flexible' && !!visits?.length && <details><summary>Your last visits</summary><dl>{visits.map((s) => <Row key={s.id} label={<>Seat {s.seatId}<br /><small>{formatDate(s.startsAt)}, {formatTime(s.startsAt)}</small></>}>{s.status === 'active' ? 'Now' : duration((s.endedAt ?? s.endsAt) - s.startsAt)}</Row>)}</dl></details>}
  </section>;
}
function Reminders() {
  const { backend, student, toast } = useApp(), { busy, error, run, setError } = useAction();
  if (student!.fcmTokens.length || student!.category === 'reserved') return null;
  return <section className="stack"><h2>Reminders</h2><p className="lead">Get a message 15 and 5 minutes before your seat is due back. On an iPhone, add this site to your Home Screen first.</p><Problem text={error} />
    <Button kind="quiet" busy={busy} onClick={() => run(async () => { if (await backend.enableReminders()) toast('Reminders are on for this phone.'); else setError('This phone did not allow reminders. The countdown still shows on every page here.'); })}>Turn on reminders</Button></section>;
}
