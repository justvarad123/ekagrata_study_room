'use client';
import type { ReactNode } from 'react';
import { DAY, formatDate, formatTime, istDate, type EarnedLot, type LedgerEntry, type LedgerReason, type Session } from '@ekagrata/core';
import { useAction, useApp, useQuery } from '@/lib/hooks';
import { reservedFee } from '@/lib/fee';
import { Button, duration, Empty, points, Problem, Row, rupees } from '@/ui/kit';

const REASON: Record<LedgerReason, string> = { earn: 'Someone used your seat', topUp: 'Points bought', hold: 'Seat taken', charge: 'Time used', refund: 'Unused time returned', dayPass: 'Day pass', discount: 'Used on your fee', expire: 'Expired', adjust: 'Changed by the study room' };

export function Plan() {
  const { student, now, backend } = useApp();
  if (!student) return <h1>Plans are for students</h1>;
  const active = (student.planEndsAt ?? 0) > now;
  return <>
    <div className="stack"><h1>{active ? `Your plan runs until ${formatDate(student.planEndsAt!)}` : 'You have no monthly plan right now'}</h1>
      {active && student.planEndsAt! - now < 5 * DAY && <p className="note">It ends in {Math.ceil((student.planEndsAt! - now) / DAY)} days. Renewing now keeps the days you have left.</p>}</div>
    <div className="split"><div className="stack roomy">{student.category === 'reserved' ? <Reserved /> : <Flexible active={active} />}</div>
      <div className="stack roomy"><History />{backend.canRemind && <Reminders />}</div></div>
  </>;
}
const AtDesk = ({ children }: { children: ReactNode }) => <p className="note">{children} Your plan or points start as soon as the study room records it.</p>;
function Reserved() {
  const { student, settings, now, me } = useApp();
  const lots = useQuery<EarnedLot>({ collection: 'earnedLots', where: [['studentId', '==', me!.uid], ['open', '==', true]] });
  if (!settings || !lots) return null;
  const { balance, next, discount, total } = reservedFee(lots, settings, now);
  return <>
    <section className="panel stack"><h2>Points from lending</h2><p className="balance">{balance.toLocaleString('en-IN')} <small>points, worth {rupees(Math.floor(balance / 10))}</small></p>
      <p className="lead">You earn {settings.earnPointsPerHour} points for each hour someone uses your seat.{next ? ` ${points(next.remaining)} expire on ${formatDate(next.expiresAt)}.` : ''}</p></section>
    <section className="panel offer"><h2>Next month</h2>
      <dl><Row label="Reserved seat">{rupees(settings.reservedFee)}</Row><Row label={`Points used (${discount.points.toLocaleString('en-IN')})`}>− {rupees(discount.rupees)}</Row><div className="row total"><dt>You pay</dt><dd>{rupees(total)}</dd></div></dl>
      <small>Points can cover up to {settings.discountCapPercent}% of the fee.</small>
      {student!.seatId ? <AtDesk>Pay {rupees(total)} at the study room.</AtDesk> : <Empty>You can pay once the study room gives you a seat.</Empty>}</section>
  </>;
}
function Flexible({ active }: { active: boolean }) {
  const { student, settings, now, backend, toast } = useApp(), { busy, error, run } = useAction();
  if (!settings) return null;
  const hasDay = student!.dayPassDate === istDate(now), short = student!.boughtPoints < settings.dayPassPoints;
  return <>
    <section className="panel offer"><header><h2>Monthly</h2><b>{rupees(settings.flexibleFee)}</b></header><p className="lead">Any free seat, as often as you like, for a month. A seat is not guaranteed.</p></section>
    <section className="panel offer"><header><h2>By the hour or day</h2><b>{points(student!.boughtPoints)}</b></header>
      <p className="lead">{settings.hourlyPoints} points an hour, or {settings.dayPassPoints} points for the whole day. 10 points cost ₹1, from {rupees(settings.minTopUpRupees)}.{student!.heldPoints ? ` ${points(student!.heldPoints)} are held for your current seat.` : ''}</p>
      <Problem text={error} />
      {!active && (hasDay || !short) && <Button busy={busy} disabled={hasDay || student!.status !== 'active'} onClick={() => run(async () => { await backend.call('buyDayPass', {}); toast('Day pass active until closing time.'); })}>{hasDay ? 'Day pass active today' : `Use ${settings.dayPassPoints} points for a day pass`}</Button>}
    </section>
    <AtDesk>Pay for a month or buy points at the study room.</AtDesk>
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
