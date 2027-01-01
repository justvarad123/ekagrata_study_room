'use client';
import { useEffect, useState } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { formatTime, istDate, type ClaimResult, type ErrorCode } from '@ekagrata/core';
import { CallError } from '@/lib/backend';
import { useAction, useApp } from '@/lib/hooks';
import { Cubicle } from '@/ui/Cubicle';
import { Button, Choices, duration, points, Problem } from '@/ui/kit';

const HOURS = [30, 60, 90, 120, 180, 240];
export function Claim() {
  const seatId = String(useParams().seatId), qrToken = useSearchParams().get('t') ?? '', router = useRouter();
  const { backend, student, now, visit, toast } = useApp(), go = useAction();
  const [minutes, setMinutes] = useState(60), [quote, setQuote] = useState<ClaimResult | null>(null), [refusal, setRefusal] = useState<CallError | null>(null);
  const mine = student?.seatId === seatId;
  const hourly = student?.category === 'flexible' && (student.planEndsAt ?? 0) <= now && student.dayPassDate !== istDate(now);
  const here = visit?.seatId === seatId, status = student?.status, bought = student?.boughtPoints;
  useEffect(() => {
    if (!student || here || mine) return;
    let live = true; setQuote(null); setRefusal(null);
    backend.call('claimSeat', { seatId, qrToken, preview: true, ...(hourly ? { minutes } : {}) }).then((q) => live && setQuote(q), (e) => live && setRefusal(e as CallError));
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, seatId, qrToken, minutes, hourly, status, bought, here, mine]);
  const claim = () => go.run(async () => {
    const r = await backend.call('claimSeat', { seatId, qrToken, ...(hourly ? { minutes } : {}) }).catch((e: CallError) => {
      throw mine && typeof e.data?.endsAt === 'number' ? new Error(`Someone is using your seat until ${formatTime(e.data.endsAt)}. Until then you can use any regular free seat: scan the code on its desk.`) : e;
    });
    toast(r.kind === 'attendance' ? 'Welcome back. Your seat is yours.' : `Seat ${seatId} is yours until ${formatTime(r.endsAt)}.`, true);
    router.push('/');
  });
  const big = <div className="bigdesk"><Cubicle status={mine ? 'mine' : refusal ? 'blocked' : 'free'} label={seatId} /><h1>{here ? 'You are sitting here' : mine ? 'This is your seat' : refusal ? 'You cannot take this seat now' : 'Take this seat?'}</h1></div>;
  if (!student) return <div className="panel stack roomy claim">{big}<p>Admins do not take seats.</p></div>;
  if (here) return <div className="panel stack roomy claim">{big}<p className="lead">Check out at the top of the page when you leave.</p></div>;
  if (mine) return <div className="panel stack roomy claim">{big}<p className="lead">Mark that you are here. If you lent the seat and nobody took it, it is kept for you again.</p><Problem text={go.error} /><Button busy={go.busy} onClick={claim}>I am here</Button></div>;
  const fix: Partial<Record<ErrorCode | 'UNKNOWN', [string, string]>> = { NO_PLAN: ['/plan', 'See plans and points'], NOT_ENOUGH_POINTS: ['/plan', 'Buy points'], OPEN_SEATS_FIRST: ['/', 'Find a free seat'], SEAT_TAKEN: ['/', 'Find a free seat'], SEAT_NOT_AVAILABLE: ['/', 'Find a free seat'] };
  const next = refusal && fix[refusal.code];
  return <div className="panel stack roomy claim">{big}
    {hourly && (quote || refusal?.code === 'NOT_ENOUGH_POINTS') && <Choices label="How long?" value={minutes} onChange={setMinutes} options={HOURS.map((m) => ({ value: m, text: duration(m * 60_000) }))} />}
    {refusal && <p className="problem" role="alert">{refusal.message}{typeof refusal.data.endsAt === 'number' ? ` It is free again by ${formatTime(refusal.data.endsAt)}.` : ''}{typeof refusal.data.seatId === 'string' ? ` Seat ${refusal.data.seatId} is one.` : ''}</p>}
    {quote?.kind === 'session' && <p className="lead">Yours until <b>{formatTime(quote.endsAt)}</b> ({duration(quote.endsAt - now)}). {quote.heldPoints ? `Costs ${points(quote.heldPoints)}. If you leave early, unused half hours come back to you.` : quote.planUsed === 'dayPass' ? 'Covered by your day pass.' : 'Covered by your monthly plan.'}</p>}
    <Problem text={go.error} />
    <div className="btn-row">{quote && <Button busy={go.busy} onClick={claim}>Take seat {seatId}</Button>}{next && <Button onClick={() => router.push(next[0])}>{next[1]}</Button>}{!quote && !refusal && <p className="loading">Checking the seat…</p>}</div>
  </div>;
}
