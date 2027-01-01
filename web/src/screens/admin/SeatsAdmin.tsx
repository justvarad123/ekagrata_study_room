'use client';
import { useState } from 'react';
import QRCode from 'qrcode';
import { formatTime, openingWindow, type Release, type Seat, type Session } from '@ekagrata/core';
import { useAction, useApp, useDoc, useQuery } from '@/lib/hooks';
import { releaseChoices } from '@/lib/seatView';
import { SeatMap } from '@/ui/SeatMap';
import { Button, ConfirmButton, Field, Problem, Sheet } from '@/ui/kit';
import { EndVisit, nameOf, useStudents } from './Today';

export function SeatsAdmin() {
  const [picked, pick] = useState<string | null>(null), [codes, setCodes] = useState<{ id: string; src: string }[] | null>(null);
  const { backend } = useApp(), make = useAction(), seats = useQuery<Seat>({ collection: 'seats', orderBy: ['id', 'asc'] });
  const print = (list: Seat[]) => make.run(async () => { setCodes(await Promise.all(list.map(async (s) => ({ id: s.id, src: await QRCode.toDataURL(`${location.origin}/s/${s.id}?t=${s.qrToken}`, { width: 300, margin: 1 }) })))); });
  void backend;
  if (codes) return <><div className="stack no-print"><h1>{codes.length === 1 ? `QR code for seat ${codes[0]!.id}` : `QR codes for ${codes.length} seats`}</h1><p className="lead">Print, cut out and stick each code on its own desk.</p><div className="btn-row"><Button onClick={() => window.print()}>Print</Button><Button kind="quiet" onClick={() => setCodes(null)}>Back to seats</Button></div></div>
    <div className="qr-sheet">{codes.map((c) => <figure key={c.id}><img src={c.src} alt={`QR code for seat ${c.id}`} /><figcaption><b>{c.id}</b><br />Scan to take this seat</figcaption></figure>)}</div></>;
  return <><SeatMap onPick={(s) => pick(s.id)} intro={<div className="stack"><h1>Seats</h1><p className="lead">Choose a seat to give it to a student, close it or end a visit.</p><Button kind="quiet" busy={make.busy} disabled={!seats} onClick={() => print(seats!)}>Print all QR codes</Button><Problem text={make.error} /></div>} />
    {picked && <SeatSheet id={picked} onClose={() => pick(null)} onPrint={(s) => { pick(null); void print([s]); }} />}</>;
}
function SeatSheet({ id, onClose, onPrint }: { id: string; onClose: () => void; onPrint: (s: Seat) => void }) {
  const { backend, now, settings, toast } = useApp(), { busy, error, run, setError } = useAction(), students = useStudents();
  const seat = useDoc<Seat>(backend, `seats/${id}`), visit = useDoc<Session>(backend, seat?.sessionId ? `sessions/${seat.sessionId}` : null);
  const releases = useQuery<Release>({ collection: 'releases', where: [['seatId', '==', id], ['status', '==', 'active']] });
  const [owner, setOwner] = useState<string>(), [reason, setReason] = useState(''), [until, setUntil] = useState(''), [ending, end] = useState(false);
  if (!seat || !students || !settings) return <Sheet title={`Seat ${id}`} onClose={onClose}><p className="loading">Loading…</p></Sheet>;
  if (ending && visit) return <EndVisit s={visit} name={nameOf(students, visit.studentId)} onClose={onClose} />;
  const busyNow = visit?.status === 'active' && visit.endsAt > now, choices = students.filter((s) => s.category === 'reserved' && s.status === 'active' && (!s.seatId || s.id === seat.ownerId)).sort((a, b) => a.name.localeCompare(b.name));
  const current = (releases ?? []).filter((r) => r.endsAt > now).sort((a, b) => a.startsAt - b.startsAt), w = openingWindow(now, settings);
  const act = (fn: () => Promise<unknown>, done: string) => run(async () => { await fn(); toast(done); setReason(''); });
  return <Sheet title={`Seat ${id}`} onClose={onClose}>
    <p>{seat.ownerId ? `Reserved by ${nameOf(students, seat.ownerId)}.` : 'A regular seat that anyone can take.'}{busyNow ? ` ${nameOf(students, visit.studentId)} is using it until ${formatTime(visit.endsAt)}.` : ''}{seat.blocked ? ' Closed for maintenance.' : ''}</p>
    {busyNow ? <Button kind="danger" onClick={() => end(true)}>End visit</Button> : <Field label="Reserved for" hint={choices.length ? undefined : 'No reserved student is waiting for a seat.'}>{(f) => <div className="btn-row"><select id={f} value={owner ?? seat.ownerId ?? ''} onChange={(e) => setOwner(e.target.value)}><option value="">Nobody (regular seat)</option>{choices.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
      {owner !== undefined && owner !== (seat.ownerId ?? '') && <Button busy={busy} onClick={() => act(() => backend.call('allocateSeat', { seatId: id, studentId: owner || null }), owner ? `Seat ${id} is now reserved.` : `Seat ${id} is now a regular seat.`)}>Save</Button>}</div>}</Field>}
    {current.map((r) => <div className="row" key={r.id}><dt>Lent {formatTime(r.startsAt)} to {formatTime(r.endsAt)}</dt><dd><ConfirmButton busy={busy} ask={busyNow && visit?.releaseId === r.id ? `This also ends ${nameOf(students, visit.studentId)}'s visit now.` : 'The seat goes back to its owner.'} yes="Cancel lent time" onConfirm={() => act(() => backend.call('cancelRelease', { releaseId: r.id }), 'Cancelled. The seat is back with its owner.')}>Cancel</ConfirmButton></dd></div>)}
    {seat.ownerId && !busyNow && !current.some((r) => r.startsAt <= now) && now >= w.opensAt && now < w.closesAt && <Field label="Lend for the owner until">{(f) => <div className="btn-row"><select id={f} value={until} onChange={(e) => setUntil(e.target.value)}><option value="">Choose a time</option>{releaseChoices(now, w.closesAt).map((t) => <option key={t} value={t}>{formatTime(t)}</option>)}</select>{until && <Button busy={busy} onClick={() => act(() => backend.call('releaseSeat', { seatId: id, startsAt: 'now', endsAt: Number(until) }), `Seat ${id} is lent.`)}>Lend</Button>}</div>}</Field>}
    {!busyNow && <Field label={seat.blocked ? 'Reason for opening it' : 'Reason for closing it'}>{(f) => <div className="btn-row"><input id={f} maxLength={300} value={reason} onChange={(e) => { setReason(e.target.value); setError(null); }} /><Button kind={seat.blocked ? 'main' : 'danger'} busy={busy} disabled={!reason.trim()} onClick={() => act(() => backend.call('blockSeat', { seatId: id, blocked: !seat.blocked, reason }), seat.blocked ? `Seat ${id} is open again.` : `Seat ${id} is closed.`)}>{seat.blocked ? 'Open seat' : 'Close seat'}</Button></div>}</Field>}
    <Problem text={error} />
    <div className="btn-row"><Button kind="quiet" onClick={() => onPrint(seat)}>Print QR code</Button></div><ConfirmButton busy={busy} ask="The code now on the desk stops working at once." yes="Replace code" onConfirm={() => act(() => backend.call('rotateQr', { seatId: id }), 'New code made. Print it now; the old one no longer works.')}>Replace QR code</ConfirmButton>
  </Sheet>;
}
