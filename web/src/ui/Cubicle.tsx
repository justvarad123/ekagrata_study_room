import type { SeatStatus } from '@/lib/seatView';
/**
 * One desk at Ekagrata, drawn from the real furniture: a green locker above, a light strip, side walls, a socket and a mesh chair.
 * `steps` shows only the first parts, for the story on the home page.
 */
export function Cubicle({ status, label, steps = 9 }: { status: SeatStatus | 'mine'; label?: string; steps?: number }) {
  const on = (n: number) => (steps >= n ? '' : undefined);
  return <svg className="cubicle" data-status={status} data-dark={steps < 2 ? '' : undefined} viewBox="0 0 360 330" aria-hidden="true">
    <defs>
      <linearGradient id="cu-desk" x2="0" y2="1"><stop stopColor="#c4ef45" /><stop offset="1" stopColor="#8cc51a" /></linearGradient>
      <linearGradient id="cu-door" x2="0" y2="1"><stop stopColor="#b2e22f" /><stop offset="1" stopColor="#8bc41a" /></linearGradient>
      <linearGradient id="cu-beam" x2="0" y2="1"><stop stopColor="#fff1b0" stopOpacity=".95" /><stop offset="1" stopColor="#ffe17a" stopOpacity=".12" /></linearGradient>
    </defs>
    <ellipse className="cu-floor" cx="180" cy="312" rx="140" ry="12" />
    <path className="cu-wall" d="M50 92H310V206H50z" />
    <path className="cu-beam" d="M62 104H298L310 206H50z" fill="url(#cu-beam)" />
    <g className="cu-part" data-in={on(3)}><rect x="244" y="150" width="34" height="24" rx="4" fill="#fff" stroke="#9db4ae" strokeWidth="1.5" /><path d="M254 158v7M262 158v7M270 158v7" stroke="#47625f" strokeWidth="2.4" strokeLinecap="round" /></g>
    <g className="cu-books"><path d="M78 190h52v9H78z" fill="#0c6f6d" /><path d="M83 181h44v9H83z" fill="#f4cb52" /><path d="M80 173h40v8H80z" fill="#e7efec" /></g>
    <g className="cu-part" data-in={on(1)}>
      <path d="M36 14H324V92H36z" fill="#f4f8f6" /><path d="M44 21H178V86H44zM182 21H316V86H182z" fill="url(#cu-door)" />
      <circle cx="166" cy="45" r="5" fill="#dfe7e4" stroke="#62807a" strokeWidth="1.5" /><path d="M166 50v11" stroke="#62807a" strokeWidth="1.5" /><rect className="cu-tag" x="161" y="60" width="10" height="17" rx="2" fill="#fff" />
      <path d="M152 70l6 6-6 6-6-6zM196 70l6 6-6 6-6-6z" fill="#dfe7e4" stroke="#62807a" strokeWidth="1.2" />
    </g>
    <g className="cu-part" data-in={on(2)}><rect className="cu-strip" x="62" y="95" width="236" height="7" rx="3.5" /></g>
    <path d="M36 92H54V250H36V120q0-12-0-28z" fill="#eef4f1" /><path d="M306 92H324V250H306z" fill="#eef4f1" /><path d="M54 92V206M306 92V206" stroke="#a6dc28" strokeWidth="4" />
    <path d="M50 206H310L328 228H32z" fill="url(#cu-desk)" /><path d="M32 228H328V238H32z" fill="#76aa12" /><path d="M40 238H56V300H40zM304 238H320V300H304z" fill="#dce7e3" />
    <g className="cu-part cu-chair" data-in={on(4)}><g>
      <path d="M180 268v26M180 294l-38 14M180 294l38 14M180 294v18" stroke="#aebfba" strokeWidth="6" strokeLinecap="round" /><circle cx="141" cy="310" r="5.5" fill="#0d1f20" /><circle cx="219" cy="310" r="5.5" fill="#0d1f20" /><circle cx="180" cy="315" r="5.5" fill="#0d1f20" />
      <path d="M132 246q48-10 96 0l4 16q-52 12-104 0z" fill="#132a2b" /><path d="M128 232v22M232 232v22" stroke="#132a2b" strokeWidth="7" strokeLinecap="round" />
      <path d="M140 176q40-12 80 0q8 36 0 66q-40 8-80 0q-8-30 0-66z" fill="#1d3839" stroke="#0d1f20" strokeWidth="4" /><path d="M150 190h60M148 202h64M147 214h66M149 226h62" stroke="#3b5c5b" strokeWidth="2" />
      {label && <text className="cu-label" x="180" y="221" textAnchor="middle">{label}</text>}
    </g></g>
  </svg>;
}
