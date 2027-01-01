'use client';
import Link from 'next/link';
import { useState } from 'react';
import { DAY, formatDate, formatTime, istDate, type Admin, type Attendance, type Release, type Session, type Student } from '@ekagrata/core';
import { useAction, useApp, useDoc, useQuery } from '@/lib/hooks';
import { openSeatFree, seatView } from '@/lib/seatView';
import { useSeats } from '@/ui/SeatMap';
import { Button, Empty, Field, Problem, Sheet } from '@/ui/kit';

export const useStudents = () => useQuery<Student>({ collection: 'students' });
export const nameOf = (students: Student[] | undefined, id: string | null) => students?.find((s) => s.id === id)?.name ?? 'Unknown student';

export function Today() {
  const { now } = useApp(), seats = useSeats(), students = useStudents();
  const active = useQuery<Session>({ collection: 'sessions', where: [['status', '==', 'active']] });
  const late = useQuery<Session>({ collection: 'sessions', where: [['status', '==', 'overstayed']] });
  const lent = useQuery<Release>({ collection: 'releases', where: [['status', '==', 'active']] });
  const seen = useQuery<Attendance>({ collection: 'attendance', where: [['date', '==', istDate(now)]] });
  const [ending, end] = useState<Session | null>(null);
  if (!seats || !students || !active || !late || !lent) return <p className="loading">Loading today…</p>;
  const regular = openSeatFree(seats, now), views = seats.map((s) => seatView(s, now, regular).status), count = (k: string) => views.filter((v) => v === k).length;
  const running = active.filter((s) => s.endsAt > now).sort((a, b) => a.endsAt - b.endsAt), over = [...late, ...active.filter((s) => s.endsAt <= now)];
  const pending = students.filter((s) => s.status === 'pending'), ending5 = students.filter((s) => s.status === 'active' && s.planEndsAt && s.planEndsAt < now + 5 * DAY && (s.planEndsAt > now - 10 * DAY || s.seatId)).sort((a, b) => a.planEndsAt! - b.planEndsAt!);
  const todo = pending.length + over.length;
  return <>
    <h1>{todo ? `${todo} ${todo === 1 ? 'thing needs' : 'things need'} you` : 'Nothing needs you right now'}</h1>
    {over.length > 0 && <section className="panel stack alert"><h2>Not checked out on time</h2><dl>{over.map((s) => <div className="row" key={s.id}><dt><b>Seat {s.seatId}</b>, {nameOf(students, s.studentId)}<br /><small>Time ended {formatDate(s.endsAt)}, {formatTime(s.endsAt)}</small></dt><dd><Button kind="quiet" onClick={() => end(s)}>Mark as left</Button></dd></div>)}</dl></section>}
    {pending.length > 0 && <section className="panel stack"><h2>Waiting for approval</h2><dl>{pending.map((s) => <Pending key={s.id} s={s} />)}</dl></section>}
    <dl className="facts">{([['Here today', seen?.length ?? 0], ['Free', count('free'), 'free'], ['Lent, not taken', count('lent'), 'lent'], ['In use', count('busy'), 'busy'], ['Kept for owners', count('reserved'), 'reserved'], ['Closed', count('blocked'), 'blocked']] as [string, number, string?][]).map(([k, n, mark]) => <div key={k}><dt>{mark && <i className={`mark ${mark}`} aria-hidden />}{k}</dt><dd>{n}</dd></div>)}</dl>
    <div className="split"><section className="panel stack"><h2>In a seat now</h2>{running.length ? <div className="scroll"><table><thead><tr><th>Seat</th><th>Student</th><th>Until</th><th><span className="sr-only">Action</span></th></tr></thead><tbody>
      {running.map((s) => <tr key={s.id}><td><b>{s.seatId}</b></td><td>{nameOf(students, s.studentId)}{s.releaseId && <><br /><small>Lent by {nameOf(students, lent.find((r) => r.id === s.releaseId)?.ownerId ?? null)}</small></>}</td><td className="time">{formatTime(s.endsAt)}</td><td className="num"><button type="button" className="linkish" onClick={() => end(s)}>End visit</button></td></tr>)}</tbody></table></div> : <Empty>Nobody has claimed a seat. Reserved students in their own seats are counted under Here today.</Empty>}</section>
    <div className="stack roomy">{ending5.length > 0 && <section className="stack"><h2>Plans ending</h2><dl>{ending5.map((s) => <div className="row" key={s.id}><dt>{s.name}{s.seatId ? `, seat ${s.seatId}` : ''}</dt><dd>{s.planEndsAt! < now ? 'Ended' : 'Ends'} {formatDate(s.planEndsAt!)}</dd></div>)}</dl><Link href="/admin/students">Record a payment</Link></section>}
    <Alerts /></div></div>
    {ending && <EndVisit s={ending} name={nameOf(students, ending.studentId)} onClose={() => end(null)} />}
  </>;
}
function Alerts() {
  const { backend, me, toast } = useApp(), { busy, error, run, setError } = useAction(), admin = useDoc<Admin>(backend, `admins/${me!.uid}`);
  if (!backend.canRemind || admin === undefined || admin?.fcmTokens.length) return null;
  return <section className="stack"><h2>Alerts</h2><p className="lead">Get a message on this phone when someone does not check out on time. On an iPhone, add this site to your Home Screen first.</p><Problem text={error} />
    <Button kind="quiet" busy={busy} onClick={() => run(async () => { if (await backend.enableReminders()) toast('Alerts are on for this phone.'); else setError('This phone did not allow alerts. Late seats still show on this page.'); })}>Turn on alerts</Button></section>;
}
function Pending({ s }: { s: Student }) {
  const { backend, toast } = useApp(), { busy, error, run } = useAction();
  return <><div className="row"><dt>{s.name}<br /><small>{s.phone}, {s.email}. Wants {s.category === 'reserved' ? 'a reserved seat' : 'any free seat'}</small></dt><dd><Button busy={busy} onClick={() => run(async () => { await backend.call('setStudentStatus', { studentId: s.id, status: 'active', reason: 'Approved' }); toast(`${s.name} is approved.`); })}>Approve</Button></dd></div><Problem text={error} /></>;
}
export function EndVisit({ s, name, onClose }: { s: Session; name: string; onClose: () => void }) {
  const { backend, toast } = useApp(), { busy, error, run } = useAction(), late = s.status === 'overstayed', [reason, setReason] = useState(late ? 'Left without checking out' : '');
  return <Sheet title={late ? 'Mark as left' : 'End this visit'} onClose={onClose}><p>{name}, seat {s.seatId}. {late ? 'The seat is already free.' : 'The seat becomes free at once and unused points go back to the student.'}</p>
    <Field label="Reason" hint="Kept in the record.">{(id) => <input id={id} value={reason} maxLength={300} onChange={(e) => setReason(e.target.value)} />}</Field><Problem text={error} />
    <Button kind={late ? 'main' : 'danger'} busy={busy} disabled={!reason.trim()} onClick={() => run(async () => { await backend.call('endSession', { sessionId: s.id, reason }); toast(`Seat ${s.seatId} is clear.`); onClose(); })}>{late ? 'Mark as left' : 'End visit'}</Button></Sheet>;
}
