'use client';
import { useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from 'react';
import type { PublicSeat, SeatMap as Map_ } from '@ekagrata/core';
import { useApp, useDoc } from '@/lib/hooks';
import { openSeatFree, seatView, STATUS_LABEL, type SeatStatus } from '@/lib/seatView';
import { Icon } from './icons';

export function useSeats(): PublicSeat[] | undefined {
  const map = useDoc<Map_>(useApp().backend, 'public/map');
  return useMemo(() => (map ? Object.values(map.seats).sort((a, b) => a.id.localeCompare(b.id)) : undefined), [map]);
}
const ORDER: SeatStatus[] = ['free', 'lent', 'busy', 'reserved', 'blocked'], ACROSS = 10;
/** The room is set out once a visit, not each time someone comes back to the map. */
let setOut = false;
/** Above this many, the seats to take are easy to see on the map itself. */
const LIST_AT_MOST = 12;

/** The whole room as desks, ten to a line. On a wide screen the introduction and the key stand beside it. */
export function SeatMap({ onPick, mine, intro, list, closed }: { onPick: (s: PublicSeat) => void; mine?: string | null; intro: ReactNode; /** List the seats to take. */ list?: boolean; /** After hours nothing is on offer. */ closed?: boolean }) {
  const { now } = useApp(), seats = useSeats(), room = useRef<HTMLDivElement>(null);
  const [only, setOnly] = useState<SeatStatus | null>(null), [find, setFind] = useState(''), [at, setAt] = useState(0), [arrive] = useState(() => !setOut), loaded = !!seats;
  useEffect(() => { if (loaded) setOut = true; }, [loaded]);
  const minute = Math.floor(now / 5000);
  const views = useMemo(() => {
    const regular = openSeatFree(seats ?? [], now);
    return (seats ?? []).map((s) => ({ s, ...seatView(s, now, regular) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, minute]);
  if (!seats) return <div className="room"><div className="room-side">{intro}<p className="loading">Loading seats…</p></div></div>;
  const count = (k: SeatStatus) => views.filter((v) => v.status === k).length;
  const wanted = find.trim() ? find.trim().padStart(3, '0') : null, picks = list && !closed ? views.filter((v) => v.claimable) : [];
  const sections = new Map<string, { v: (typeof views)[number]; i: number }[]>();
  views.forEach((v, i) => sections.set(v.s.section, [...(sections.get(v.s.section) ?? []), { v, i }]));
  const move = (e: KeyboardEvent) => {
    const to = { ArrowRight: at + 1, ArrowLeft: at - 1, ArrowDown: at + ACROSS, ArrowUp: at - ACROSS, Home: 0, End: views.length - 1 }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    if (to >= 0 && to < views.length) { setAt(to); room.current?.querySelectorAll<HTMLElement>('.seat')[to]?.focus(); }
  };
  return <div className="room">
    <div className="room-side">
      {intro}
      {picks.length > 0 && picks.length <= LIST_AT_MOST && <div className="picks" role="group" aria-label="Seats you can take now">{picks.map(({ s, status }) => <button key={s.id} type="button" className={`pick ${status}`} aria-label={`Look at seat ${s.id}`} onClick={() => onPick(s)}>{s.id}</button>)}</div>}
      {!closed && <div className="key" role="group" aria-label="Show only">
        {ORDER.filter((k) => k !== 'blocked' || count(k)).map((k) => (
          <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)}><i className={`mark ${k}`} aria-hidden /><span>{STATUS_LABEL[k]}</span> <b>{count(k)}</b></button>
        ))}
      </div>}
      <div className="find"><Icon name="find" /><input inputMode="numeric" maxLength={3} placeholder="Find a seat number" aria-label="Find a seat by number" value={find} onChange={(e) => setFind(e.target.value.replace(/\D/g, ''))} /></div>
      {wanted && !views.some((v) => v.s.id === wanted) && <p className="empty">There is no seat {wanted}. Seats run from 001 to 150.</p>}
    </div>
    <div className="register" ref={room} role="group" aria-label="All seats. Use the arrow keys to move between them." data-closed={closed ? '' : undefined} data-arrive={arrive ? '' : undefined} onKeyDown={move}>
      {[...sections].map(([name, desks]) => <div key={name} className="section">
        <span className="section-name" aria-hidden>{name}</span>
        <div className="desks">{desks.map(({ v: { s, status, detail, claimable }, i }) => {
          const faded = (only && !closed && status !== only) || (wanted && s.id !== wanted);
          return <button key={s.id} type="button" className={`seat ${status}`} style={arrive ? { '--row': Math.floor(i / ACROSS), '--col': i % ACROSS } as CSSProperties : undefined} tabIndex={i === at ? 0 : -1} onFocus={() => setAt(i)} data-waiting={status === 'lent' && !claimable ? '' : undefined} data-faded={faded ? '' : undefined} data-mine={mine === s.id ? '' : undefined}
            aria-label={`Seat ${s.id}, ${mine === s.id ? 'your seat, ' : ''}${closed ? 'the study room is closed.' : `${STATUS_LABEL[status]}. ${detail}`}`} onClick={() => onPick(s)}>{s.id}</button>;
        })}</div>
      </div>)}
    </div>
  </div>;
}
