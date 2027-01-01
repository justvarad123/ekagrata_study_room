'use client';
import { useEffect, useState } from 'react';
import { DAY, formatDate, formatTime, istDate, type Report, type Settings } from '@ekagrata/core';
import { CallError } from '@/lib/backend';
import { downloadBackup } from '@/lib/backup';
import { exportReport } from '@/lib/exportReport';
import { useAction, useApp } from '@/lib/hooks';
import { Button, Choices, Empty, Field, points, Problem, rupees } from '@/ui/kit';
import { useStudents } from './Today';

const PURPOSE = { reservedPlan: 'Reserved month', flexiblePlan: 'Flexible month', topUp: 'Points' };
export function Money() {
  const { backend } = useApp(), students = useStudents(), { busy, error, run } = useAction(), [days, setDays] = useState(30), [r, setR] = useState<Report | null>(null);
  useEffect(() => { const to = backend.now(); void run(async () => setR(await backend.call('report', period(to, days)))); }, [backend, days, run]);
  const owed = (students ?? []).reduce((n, s) => n + s.earnedPoints, 0);
  const pct = r && r.hoursReleased ? Math.round((r.hoursReused / r.hoursReleased) * 100) : 0;
  return <><div className="stack"><h1>{r ? `${rupees(r.incomeRupees)} received` : 'Money'}</h1>
    <Choices label="Period" value={days} onChange={setDays} options={[{ value: 1, text: 'Today' }, { value: 7, text: '7 days' }, { value: 30, text: '30 days' }, { value: 90, text: '90 days' }]} /><Problem text={error} /></div>
    {r && <><dl className="facts">{[['Points earned by owners', `${r.pointsEarned.toLocaleString('en-IN')}`], ['Points owed now', `${owed.toLocaleString('en-IN')} (${rupees(Math.round(owed / 10))})`], ['Visits', r.visits], ['Hours lent', r.hoursReleased], ['Hours reused', `${r.hoursReused} (${pct}%)`]].map(([k, n]) => <div key={k}><dt>{k}</dt><dd>{n}</dd></div>)}</dl>
      <section className="panel stack"><h2>Payments</h2>{r.payments.length ? <div className="scroll"><table><thead><tr><th>When</th><th>Student</th><th>For</th><th className="num">Amount</th></tr></thead><tbody>{[...r.payments].reverse().slice(0, 50).map((p, i) => <tr key={i}><td>{formatDate(p.paidAt)}, {formatTime(p.paidAt)}</td><td>{p.name}</td><td>{PURPOSE[p.purpose]}{p.method === 'cash' ? ', cash' : ', UPI'}{p.discountPoints ? <><br /><small>{points(p.discountPoints)} used</small></> : null}</td><td className="num">{rupees(p.amountRupees)}</td></tr>)}</tbody></table></div> : <Empty>No payments in this period.</Empty>}
        <Button kind="quiet" busy={busy} disabled={!students} onClick={() => run(async () => exportReport(await backend.call('report', { ...period(backend.now(), days), attendance: true }), students!))}>Download as Excel</Button></section></>}
    <SettingsForm /><BackupCard /></>;
}
function BackupCard() {
  const { backend, toast } = useApp(), { busy, error, run } = useAction();
  return <section className="panel stack"><h2>Backup</h2><p className="lead">Save a copy of students, seats, plans, points and payments every week. It holds phone numbers, so keep it somewhere private.</p><Problem text={error} />
    <Button kind="quiet" busy={busy} onClick={() => run(async () => { await downloadBackup(backend); toast('Backup saved to this device.'); })}>Download a backup</Button></section>;
}
const period = (now: number, days: number) => ({ from: istDate(now - (days - 1) * DAY), to: istDate(now) });
type F = [keyof Settings, string, string?];
const GROUPS: [string, F[]][] = [
  ['Monthly plans', [['reservedFee', 'Reserved, a month (₹)'], ['flexibleFee', 'Flexible, a month (₹)'], ['flexiblePassCap', 'Most flexible months to sell', 'At 0, none are sold.']]],
  ['What students pay in points', [['hourlyPoints', 'One hour (points)'], ['dayPassPoints', 'Day pass (points)'], ['minTopUpRupees', 'Smallest points purchase (₹)']]],
  ['What owners earn', [['earnPointsPerHour', 'Owner earns, an hour (points)'], ['discountCapPercent', 'Most of a fee points can cover (%)'], ['earnedExpiryDays', 'Earned points last (days)']]],
];
const FIELDS = GROUPS.flatMap(([, f]) => f);
/** Minutes after midnight, written as the rest of the app writes times. */
const clock = (m: number) => (m === 1440 ? 'Midnight' : formatTime(Date.parse('2027-01-01T00:00:00+05:30') + m * 60_000));
function SettingsForm() {
  const { settings, backend, toast } = useApp(), { busy, error, run } = useAction(), [draft, setDraft] = useState<Record<string, string>>({}), [why, setWhy] = useState<string[]>([]);
  if (!settings) return null;
  const save = () => run(async () => {
    setWhy([]);
    const next = Object.fromEntries([...FIELDS.map(([k]) => k), 'openMinute' as const, 'closeMinute' as const].map((k) => [k, k in draft ? Number(draft[k]) : settings[k]])) as unknown as Settings;
    try { await backend.call('updateSettings', next); setDraft({}); toast('Prices and hours are saved.'); } catch (e) { if (e instanceof CallError && Array.isArray(e.data.errors)) setWhy(e.data.errors as string[]); throw e; }
  });
  const times = Array.from({ length: 49 }, (_, i) => i * 30);
  return <section className="panel stack roomy"><h2>Prices and hours</h2><p className="lead">10 points are always ₹1. Prices that could pay owners more than students pay you are refused.</p>
    {GROUPS.map(([name, fields]) => <div key={name} className="stack" role="group" aria-label={name}><h3>{name}</h3><div className="form-grid">{fields.map(([k, label, hint]) => <Field key={k} label={label} hint={hint}>{(id) => <input id={id} inputMode="numeric" autoComplete="off" value={draft[k] ?? String(settings[k])} onChange={(e) => setDraft({ ...draft, [k]: e.target.value.replace(/\D/g, '') })} />}</Field>)}</div></div>)}
    <div className="stack" role="group" aria-label="Opening hours"><h3>Opening hours</h3><div className="form-grid">{(['openMinute', 'closeMinute'] as const).map((k) => <Field key={k} label={k === 'openMinute' ? 'Opens' : 'Closes'}>{(id) => <select id={id} value={draft[k] ?? String(settings[k])} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })}>{times.map((m) => <option key={m} value={m}>{clock(m)}</option>)}</select>}</Field>)}</div></div>
    <Problem text={error} />{why.length > 0 && <ul className="problem" style={{ paddingLeft: '2rem' }}>{why.map((w) => <li key={w}>{w}</li>)}</ul>}
    <Button busy={busy} disabled={!Object.keys(draft).length || Object.values(draft).some((v) => v === '')} onClick={save}>Save prices and hours</Button></section>;
}
