'use client';
import { useState } from 'react';
import { DAY, formatDate, formatTime, HOUR, openingWindow, type SeatMap, type Release } from '@ekagrata/core';
import { useAction, useApp, useDoc, useQuery } from '@/lib/hooks';
import { releaseChoices, seatView } from '@/lib/seatView';
import { Cubicle } from '@/ui/Cubicle';
import { Button, Choices, Empty, Field, points, Problem } from '@/ui/kit';

export function MySeat() {
  const { student, settings, now, backend, me } = useApp();
  const seat = useDoc<SeatMap>(backend, 'public/map')?.seats[student?.seatId ?? ''];
  const releases = useQuery<Release>({ collection: 'releases', where: [['ownerId', '==', me!.uid]], orderBy: ['startsAt', 'desc'], limit: 30 });
  if (!student || !settings) return null;
  if (!student.seatId) return <><h1>You do not have a seat yet</h1><p className="lead">The study room will give you a reserved seat. It appears here as soon as they do.</p></>;
  if (!seat) return <p className="loading">Loading your seat…</p>;
  const v = seatView(seat, now, false), coming = (releases ?? []).filter((r) => r.status === 'active' && r.endsAt > now).reverse(), past = (releases ?? []).filter((r) => !coming.includes(r));
  const inUse = seat.busyUntil > now;
  const state = inUse ? `Someone is using it. It is yours again at ${formatTime(seat.busyUntil)}.` : v.status === 'lent' ? `Lent until ${formatTime(seat.releaseEndsAt!)}. Nobody has taken it yet.` : 'Kept for you.';
  return <div className="split"><div className="panel stack">
    <div className="bigdesk"><Cubicle status={inUse ? 'busy' : v.status === 'lent' ? 'lent' : 'mine'} label={seat.id} /><div><h1>Your seat is {seat.id}</h1><p className="lead">{state}</p></div></div>
    {inUse && <p className="note">Back early? You can use any regular free seat until then. Scan the code on its desk.</p>}
    {(student.planEndsAt ?? 0) <= now ? <p className="problem">Your plan has ended. Renew it under Plan and points to lend your seat.</p> : <Lend />}
    </div><section className="stack"><h2>Lent times</h2>
      {coming.length ? <dl>{coming.map((r) => <Coming key={r.id} r={r} claimed={inUse && r.startsAt <= now} />)}</dl> : <Empty>Nothing planned. When you lend your seat, it shows here.</Empty>}
      {past.length > 0 && <details><summary>Earlier ({past.length})</summary><dl>{past.map((r) => <div className="row" key={r.id}><dt>{formatDate(r.startsAt)}, {formatTime(r.startsAt)} to {formatTime(r.endedAt ?? r.endsAt)}</dt><dd>{r.status === 'cancelled' ? 'Cancelled' : 'Done'}</dd></div>)}</dl></details>}
    </section>
  </div>;
}
function Lend() {
  const { settings, now, student, backend, toast } = useApp(), { busy, error, run } = useAction();
  const [when, setWhen] = useState<'now' | 'later'>('now'), [day, setDay] = useState(0), [from, setFrom] = useState<number | null>(null), [to, setTo] = useState<number | null>(null);
  const w = openingWindow(now + (when === 'later' ? day * DAY : 0), settings!);
  const starts = when === 'later' ? releaseChoices(Math.max(w.opensAt - 1, now), w.closesAt).slice(0, -1) : [];
  const start = when === 'now' ? now : from !== null && starts.includes(from) ? from : null;
  const ends = start === null ? [] : releaseChoices(start, w.closesAt), end = to !== null && ends.includes(to) ? to : null;
  const closed = when === 'now' && (now < w.opensAt || now >= w.closesAt);
  const earn = start && end ? Math.floor(((end - start) / HOUR) * settings!.earnPointsPerHour) : 0;
  const lend = () => run(async () => { await backend.call('releaseSeat', { seatId: student!.seatId!, startsAt: when === 'now' ? 'now' : start!, endsAt: end! }); toast(`Seat ${student!.seatId} is lent until ${formatTime(end!)}.`); setTo(null); setFrom(null); setWhen('now'); });
  return <section className="stack"><h2>Going away? Lend your seat</h2>
    <Choices label="When" value={when} onChange={(x) => { setWhen(x); setTo(null); }} options={[{ value: 'now', text: 'From now' }, { value: 'later', text: 'Later' }]} />
    {when === 'later' && <div className="form-grid">
      <Field label="Day">{(id) => <select id={id} value={day} onChange={(e) => { setDay(Number(e.target.value)); setFrom(null); setTo(null); }}>{Array.from({ length: 7 }, (_, i) => <option key={i} value={i}>{i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : formatDate(now + i * DAY)}</option>)}</select>}</Field>
      <Field label="From">{(id) => <select id={id} value={start ?? ''} onChange={(e) => { setFrom(Number(e.target.value)); setTo(null); }}><option value="" disabled>Choose a time</option>{starts.map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}</select>}</Field>
    </div>}
    {closed ? <Empty>The study room is closed. Choose Later to plan ahead.</Empty>
      : start !== null && <Choices label="I will be back at" value={end} onChange={setTo} options={ends.map((t) => ({ value: t, text: formatTime(t) }))} />}
    {end && <p className="lead">You earn up to {points(earn)} if someone uses the seat the whole time. Once someone takes it, it is theirs until {formatTime(end)}.</p>}
    <Problem text={error} />
    <Button busy={busy} disabled={!end} onClick={lend}>{end ? `Lend until ${formatTime(end)}` : 'Lend my seat'}</Button>
  </section>;
}
function Coming({ r, claimed }: { r: Release; claimed: boolean }) {
  const { backend, now, toast } = useApp(), { busy, error, run } = useAction();
  return <><div className="row"><dt>{formatDate(r.startsAt)}, {formatTime(r.startsAt)} to {formatTime(r.endsAt)}</dt><dd>{claimed ? 'In use' : <Button kind="quiet" busy={busy} onClick={() => run(async () => { await backend.call('cancelRelease', { releaseId: r.id }); toast('Cancelled. Your seat is kept for you.'); })}>{r.startsAt <= now ? 'Take it back' : 'Cancel'}</Button>}</dd></div><Problem text={error} /></>;
}
