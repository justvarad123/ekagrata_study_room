'use client';
import { useState } from 'react';
import Link from 'next/link';
import { formatTime, openingWindow, type PublicSeat } from '@ekagrata/core';
import { useApp } from '@/lib/hooks';
import { openSeatFree, seatView, STATUS_LABEL } from '@/lib/seatView';
import { Cubicle } from '@/ui/Cubicle';
import { Sheet } from '@/ui/kit';
import { SeatMap, useSeats } from '@/ui/SeatMap';

export function Seats() {
  const { now, settings, student, backend } = useApp(), seats = useSeats(), [picked, pick] = useState<string | null>(null);
  const own = student?.seatId ?? null;
  const regular = openSeatFree(seats ?? [], now), views = (seats ?? []).map((s) => seatView(s, now, regular));
  const free = views.filter((v) => v.claimable).length;
  const w = settings && openingWindow(now, settings), open = w && now >= w.opensAt && now < w.closesAt;
  const s = seats?.find((x) => x.id === picked), v = s && seatView(s, now, regular);
  return <>
    <SeatMap mine={own} list={!own} closed={!!w && !open} onPick={(x: PublicSeat) => pick(x.id)} intro={<div className="stack">
      <h1>{!seats || !w ? 'Seats' : !open ? 'The study room is closed' : student?.category === 'reserved' ? (own ? `Your seat is ${own}` : 'Seats') : free ? `${free} ${free === 1 ? 'seat' : 'seats'} you can take now` : 'Every seat is taken right now'}</h1>
      {w && <p className="lead">{open ? `Open until ${formatTime(w.closesAt)}.` : `It opens at ${formatTime(w.opensAt)} and closes at ${formatTime(w.closesAt)}.`} {!open ? '' : student?.category === 'reserved' ? 'Scan the QR code on your desk when you arrive.' : 'To take a seat, scan the QR code on its desk with your phone camera.'}</p>}
    </div>} />
    {s && v && <Sheet title={`Seat ${s.id}`} onClose={() => pick(null)}>
      <Cubicle status={w && !open ? 'blocked' : own === s.id ? 'mine' : v.status} label={s.id} />
      {w && !open ? <p>The study room is closed. It opens at {formatTime(w.opensAt)}.</p> : <><p className="state"><i className={`mark ${v.status}`} aria-hidden /><b>{own === s.id ? 'Your seat' : STATUS_LABEL[v.status]}</b></p><p>{v.detail}</p></>}
      {v.claimable && open && <p className="lead">Section {s.section}. Scan the code on the desk to take it.</p>}
      {backend.demoScan && <Link className="btn" href={backend.demoScan(s.id)}>Scan the code (demo)</Link>}
    </Sheet>}
  </>;
}
