'use client';
import { useState } from 'react';
const S = 62, COLS = 5, ROWS = 3, GAP = 1.85, TAKEN = new Set([2, 4, 5, 9, 11, 12]);
const P = (x: number, y: number, z = 0) => `${((x - y) * 0.866 * S).toFixed(1)},${((x + y) * 0.5 * S - z * S).toFixed(1)}`;
function Box({ at: [x0, y0, z0], to: [x1, y1, z1], c }: { at: [number, number, number]; to: [number, number, number]; c: [top: string, front: string, side: string] }) {
  return <><polygon points={[P(x0, y0, z1), P(x1, y0, z1), P(x1, y1, z1), P(x0, y1, z1)].join(' ')} fill={c[0]} /><polygon points={[P(x0, y1, z1), P(x1, y1, z1), P(x1, y1, z0), P(x0, y1, z0)].join(' ')} fill={c[1]} /><polygon points={[P(x1, y1, z1), P(x1, y0, z1), P(x1, y0, z0), P(x1, y1, z0)].join(' ')} fill={c[2]} /></>;
}
const WHITE: [string, string, string] = ['#fff', '#e3ece8', '#c3d2cd'], DARK: [string, string, string] = ['#36595a', '#1b3738', '#122728'];
/** A few desks of the room to play with. It shows how choosing a seat works; the real seats are inside the app. */
export function IsoRoom() {
  const [pick, setPick] = useState<number | null>(null), name = (i: number) => String(i + 1).padStart(2, '0');
  const w = (COLS + ROWS * GAP) * 0.866 * S, left = -ROWS * GAP * 0.866 * S;
  return <div className="iso">
    <svg viewBox={`${left - 14} ${-1.35 * S} ${w + 28} ${((COLS + ROWS * GAP) * 0.5 + 1.5) * S}`} role="group" aria-label="Fifteen sample desks">
      <polygon className="iso-floor" points={[P(-0.25, -0.2), P(COLS + 0.25, -0.2), P(COLS + 0.25, ROWS * GAP - 0.25), P(-0.25, ROWS * GAP - 0.25)].join(' ')} />
      {Array.from({ length: COLS * ROWS }, (_, i) => {
        const col = i % COLS, row = Math.floor(i / COLS), free = !TAKEN.has(i), [dx, dy] = P(col, row * GAP).split(',');
        const choose = () => setPick(i);
        return <g key={i} transform={`translate(${dx} ${dy})`}><g className="iso-desk" data-free={free ? '' : undefined} data-picked={pick === i ? '' : undefined} style={{ '--i': i } as React.CSSProperties} role="button" tabIndex={0} aria-pressed={pick === i} aria-label={`Desk ${name(i)}, ${free ? 'free' : 'in use'}`}
          onClick={choose} onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(); } }}>
          <polygon className="iso-pool" points={[P(-0.05, 0), P(1.05, 0), P(1.05, 1.55), P(-0.05, 1.55)].join(' ')} />
          <Box at={[0, 0, 0]} to={[1, 0.08, 1.12]} c={WHITE} />
          <polygon className="iso-glow" points={[P(0.05, 0.085, 0.76), P(0.95, 0.085, 0.76), P(0.95, 0.085, 0.46), P(0.05, 0.085, 0.46)].join(' ')} />
          <Box at={[0, 0.08, 0.1]} to={[0.05, 0.62, 0.8]} c={WHITE} />
          <g className="iso-top"><Box at={[0.05, 0.08, 0.4]} to={[0.95, 0.62, 0.46]} c={['var(--top)', 'var(--front)', 'var(--front)']} /></g>
          <Box at={[0.03, 0.06, 0.78]} to={[0.97, 0.3, 1.12]} c={['#d6f27a', '#9bd321', '#77aa14']} />
          <Box at={[0.95, 0.08, 0.1]} to={[1, 0.62, 0.8]} c={WHITE} />
          <g className="iso-chair"><Box at={[0.3, 0.72, 0.24]} to={[0.7, 1.08, 0.32]} c={DARK} /><Box at={[0.3, 1.08, 0.24]} to={[0.7, 1.14, 0.72]} c={DARK} /></g>
        </g></g>;
      })}
    </svg>
    <p className="iso-says" role="status">{pick === null ? 'Glowing desks are free. Tap one.' : TAKEN.has(pick) ? `Someone is studying at desk ${name(pick)}. Try a glowing one.` : `Desk ${name(pick)} is free. At the study room, scan the code on the desk and it is yours.`}</p>
  </div>;
}
