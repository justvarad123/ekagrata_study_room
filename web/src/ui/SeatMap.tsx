'use client';
import { useMemo, useState } from 'react';
import type { PublicSeat, SeatMap as Map_ } from '@ekagrata/core';
import { useApp, useDoc } from '@/lib/hooks';
import { openSeatFree, seatView, STATUS_LABEL, type SeatStatus } from '@/lib/seatView';

export function useSeats(): PublicSeat[] | undefined {
  const map = useDoc<Map_>(useApp().backend, 'public/map');
  return useMemo(() => (map ? Object.values(map.seats).sort((a, b) => a.id.localeCompare(b.id)) : undefined), [map]);
}
const ORDER: SeatStatus[] = ['free', 'lent', 'busy', 'reserved', 'blocked'];

/** The whole room as a ruled register: ten seats to a line, line numbers in the margin. */
export function SeatMap({ onPick, mine }: { onPick: (s: PublicSeat) => void; mine?: string | null }) {
  const { now } = useApp(), seats = useSeats();
  const [only, setOnly] = useState<SeatStatus | null>(null), [find, setFind] = useState('');
  const minute = Math.floor(now / 5000);
  const views = useMemo(() => {
    const regular = openSeatFree(seats ?? [], now);
    return (seats ?? []).map((s) => ({ s, ...seatView(s, now, regular) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seats, minute]);
  if (!seats) return <p className="loading">Loading seats…</p>;
  const count = (k: SeatStatus) => views.filter((v) => v.status === k).length;
  const wanted = find.trim() ? find.trim().padStart(3, '0') : null;
  const lines = new Map<string, typeof views>();
  for (const v of views) { const line = `${v.s.section}${Math.floor((Number(v.s.id) - 1) / 10)}`; lines.set(line, [...(lines.get(line) ?? []), v]); }
  return <>
    <div className="map-tools">
      <div className="key" role="group" aria-label="Show only">
        {ORDER.filter((k) => k !== 'blocked' || count(k)).map((k) => (
          <button key={k} type="button" aria-pressed={only === k} onClick={() => setOnly(only === k ? null : k)}><i className={`mark ${k}`} aria-hidden />{STATUS_LABEL[k]} <b>{count(k)}</b></button>
        ))}
      </div>
      <input className="find" inputMode="numeric" maxLength={3} placeholder="Find seat" aria-label="Find a seat by number" value={find} onChange={(e) => setFind(e.target.value.replace(/\D/g, ''))} />
    </div>
    <div className="register">
      {[...lines].map(([line, list], i) => {
        const section = list[0]!.s.section, first = i === 0 || [...lines.values()][i - 1]![0]!.s.section !== section;
        return <div key={line} className={first && i ? 'line gap' : 'line'}>
          <span className="margin" aria-hidden>{first ? section : ''}</span>
          {list.map(({ s, status, detail, claimable }) => {
            const faded = (only && status !== only) || (wanted && s.id !== wanted);
            return <button key={s.id} type="button" className={`seat ${status}`} data-waiting={status === 'lent' && !claimable ? '' : undefined} data-faded={faded ? '' : undefined} data-mine={mine === s.id ? '' : undefined}
              aria-label={`Seat ${s.id}, ${mine === s.id ? 'your seat, ' : ''}${STATUS_LABEL[status]}. ${detail}`} onClick={() => onPick(s)}>{s.id}</button>;
          })}
        </div>;
      })}
    </div>
    {wanted && !views.some((v) => v.s.id === wanted) && <p className="empty">There is no seat {wanted}. Seats run from 001 to 150.</p>}
  </>;
}
