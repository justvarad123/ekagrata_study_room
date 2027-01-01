'use client';
import { useRef, useState } from 'react';
import { formatDate, type Category, type Purpose, type Student, type StudentStatus } from '@ekagrata/core';
import { useAction, useApp } from '@/lib/hooks';
import { Button, Choices, Empty, Field, points, Problem, rupees, Sheet } from '@/ui/kit';
import { useStudents } from './Today';

const STATUS: Record<StudentStatus, string> = { active: 'Active', pending: 'Waiting', suspended: 'Suspended' };
export function Students() {
  const students = useStudents(), { now } = useApp(), [find, setFind] = useState(''), [picked, pick] = useState<string | null>(null);
  if (!students) return <p className="loading">Loading students…</p>;
  const q = find.trim().toLowerCase(), list = students.filter((s) => !q || s.name.toLowerCase().includes(q) || s.phone.includes(q) || s.seatId === q.padStart(3, '0')).sort((a, b) => a.name.localeCompare(b.name));
  const s = students.find((x) => x.id === picked);
  return <><div className="stack"><h1>{students.length} {students.length === 1 ? 'student' : 'students'}</h1><p className="lead">{students.filter((x) => x.category === 'reserved').length} reserved and {students.filter((x) => x.category === 'flexible').length} flexible.</p>
    <Field label="Find a student">{(id) => <input id={id} placeholder="Name, phone or seat" value={find} onChange={(e) => setFind(e.target.value)} />}</Field></div>
    {list.length ? <div className="scroll"><table><thead><tr><th>Student</th><th>Type</th><th>Plan ends</th><th className="num">Points</th></tr></thead><tbody>{list.map((x) => <tr key={x.id}><td><button type="button" className="linkish" onClick={() => pick(x.id)}>{x.name}</button>{x.status !== 'active' && <><br /><small>{STATUS[x.status]}</small></>}</td><td>{x.category === 'reserved' ? x.seatId ? `Seat ${x.seatId}` : 'No seat yet' : 'Flexible'}</td><td>{x.planEndsAt ? `${formatDate(x.planEndsAt)}${x.planEndsAt < now ? ' (ended)' : ''}` : 'No plan'}</td><td className="num">{(x.category === 'reserved' ? x.earnedPoints : x.boughtPoints).toLocaleString('en-IN')}</td></tr>)}</tbody></table></div> : <Empty>{q ? 'Nobody matches that.' : 'Students appear here after they sign in and ask to join.'}</Empty>}
    {s && <StudentSheet s={s} onClose={() => pick(null)} />}</>;
}
function StudentSheet({ s, onClose }: { s: Student; onClose: () => void }) {
  const { backend, toast, settings, now } = useApp(), { busy, error, run } = useAction();
  const [job, setJob] = useState<'cash' | 'points' | 'account'>('cash'), [reason, setReason] = useState(''), [delta, setDelta] = useState(''), [top, setTop] = useState(String(settings?.minTopUpRupees ?? 100));
  const purposes: { value: Purpose; text: string }[] = s.category === 'reserved' ? [{ value: 'reservedPlan', text: 'Reserved month' }] : [{ value: 'flexiblePlan', text: 'Flexible month' }, { value: 'topUp', text: 'Points' }];
  const [purpose, setPurpose] = useState<Purpose>(purposes[0]!.value), [category, setCategory] = useState<Category>(s.category);
  // The same entry keeps its ID until it succeeds, so trying again after a lost connection cannot count it twice.
  const entry = useRef(''), fresh = (key: string) => { if (!entry.current.startsWith(`${key}~`)) entry.current = `${key}~${crypto.randomUUID()}`; return entry.current.split('~')[1]!; };
  const act = (fn: () => Promise<string>) => run(async () => { toast(await fn()); entry.current = ''; setReason(''); setDelta(''); });
  const status = (to: StudentStatus) => act(async () => { await backend.call('setStudentStatus', { studentId: s.id, status: to, category, reason }); return `${s.name} is updated.`; });
  return <Sheet title={s.name} onClose={onClose}>
    <p>{s.phone}. {STATUS[s.status]}. {points(s.category === 'reserved' ? s.earnedPoints : s.boughtPoints)}{s.heldPoints ? `, ${s.heldPoints} held` : ''}.{s.owedPoints ? ` Owes ${points(s.owedPoints)}.` : ''}</p>
    <Choices label="What do you want to do?" value={job} onChange={setJob} options={[{ value: 'cash', text: 'Record cash' }, { value: 'points', text: 'Change points' }, { value: 'account', text: 'Change account' }]} />
    {job === 'cash' && <><Choices label="Paid for" value={purpose} onChange={setPurpose} options={purposes} />{purpose === 'topUp' && <Field label="Rupees received">{(id) => <input id={id} inputMode="numeric" value={top} onChange={(e) => setTop(e.target.value.replace(/\D/g, ''))} />}</Field>}{purpose === 'reservedPlan' && <p className="lead">Any points this student can use are taken off. The amount to collect shows after you save.</p>}</>}
    {job === 'points' && <Field label="Points to add" hint="Use a minus sign to take points away.">{(id) => <input id={id} value={delta} onChange={(e) => setDelta(e.target.value.replace(/[^\d-]/g, ''))} />}</Field>}
    {job === 'account' && <Choices label="Type" value={category} onChange={setCategory} options={[{ value: 'reserved', text: 'Reserved' }, { value: 'flexible', text: 'Flexible' }]} />}
    {job === 'account' && category !== s.category && (s.planEndsAt ?? 0) > now && <p className="note">Their paid month carries over to the new type. Collect any price difference in cash.</p>}
    <Field label={job === 'cash' ? 'Receipt number or note' : 'Reason'} hint="Kept in the record.">{(id) => <input id={id} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
    <Problem text={error} />
    {job === 'cash' && <Button busy={busy} disabled={!reason.trim()} onClick={() => act(async () => { const r = await backend.call('recordCash', { studentId: s.id, purpose, reason, requestId: fresh(`cash ${purpose} ${top} ${reason}`), ...(purpose === 'topUp' ? { topUpRupees: Number(top) } : {}) }); return `Recorded. Collect ${rupees(r.amountRupees)}.`; })}>Record payment</Button>}
    {job === 'points' && <Button busy={busy} disabled={!reason.trim() || !Number(delta)} onClick={() => act(async () => { await backend.call('adjustPoints', { studentId: s.id, balance: s.category === 'reserved' ? 'earned' : 'bought', delta: Number(delta), reason, requestId: fresh(`points ${delta} ${reason}`) }); return 'Points changed.'; })}>Change points</Button>}
    {job === 'account' && <div className="btn-row"><Button busy={busy} disabled={!reason.trim()} onClick={() => status('active')}>{s.status === 'active' ? 'Save type' : 'Make active'}</Button>{s.status !== 'suspended' && <Button kind="danger" busy={busy} disabled={!reason.trim()} onClick={() => status('suspended')}>Suspend</Button>}</div>}
  </Sheet>;
}
