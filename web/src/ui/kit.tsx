'use client';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { MINUTE } from '@ekagrata/core';
export const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export const points = (n: number) => `${n.toLocaleString('en-IN')} ${Math.abs(n) === 1 ? 'point' : 'points'}`;
export function duration(ms: number) {
  const m = Math.max(0, Math.ceil(ms / MINUTE)), h = Math.floor(m / 60), r = m % 60;
  return h ? `${h} hr${r ? ` ${r} min` : ''}` : `${r} min`;
}
export function Button({ kind = 'main', busy, children, ...p }: { kind?: 'main' | 'quiet' | 'danger'; busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return <button type="button" {...p} className={`btn ${kind}`} disabled={p.disabled || busy} aria-busy={busy || undefined}>{children}</button>;
}
/** A button for something that cannot be undone: the first tap asks, the second does it. */
export function ConfirmButton({ ask, yes, onConfirm, children, kind = 'quiet', busy }: { ask: string; yes: string; onConfirm: () => void; children: ReactNode; kind?: 'quiet' | 'danger'; busy?: boolean }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <Button kind={kind} busy={busy} onClick={() => setAsking(true)}>{children}</Button>;
  return <div className="confirm" role="group" aria-label={ask}><p>{ask}</p><div className="btn-row"><Button kind="danger" busy={busy} onClick={() => { setAsking(false); onConfirm(); }}>{yes}</Button><Button kind="quiet" autoFocus onClick={() => setAsking(false)}>Keep it</Button></div></div>;
}
export const Problem = ({ text }: { text: string | null | undefined }) => (text ? <p className="problem" role="alert">{text}</p> : null);
export function Field({ label, hint, children }: { label: string; hint?: string; children: (id: string) => ReactNode }) {
  const id = useId();
  return <div className="field"><label htmlFor={id}>{label}</label>{children(id)}{hint && <small>{hint}</small>}</div>;
}
export function Choices<T extends string | number>({ label, options, value, onChange }: { label: string; options: { value: T; text: string }[]; value: T | null; onChange: (v: T) => void }) {
  const name = useId();
  return <fieldset className="choices" data-many={options.length > 4 ? '' : undefined}><legend>{label}</legend>{options.map((o) => (
    <label key={o.value}><input type="radio" name={name} checked={value === o.value} onChange={() => onChange(o.value)} /><span>{o.text}</span></label>
  ))}</fieldset>;
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null), id = useId();
  useEffect(() => { ref.current?.showModal(); }, []);
  return <dialog ref={ref} className="sheet" aria-labelledby={id} onClose={onClose} onClick={(e) => { if (e.target === ref.current) ref.current.close(); }}>
    <div className="sheet-in"><header><h2 id={id}>{title}</h2><button type="button" className="close" aria-label="Close" onClick={() => ref.current?.close()}>×</button></header>{children}</div>
  </dialog>;
}
export const Empty = ({ children }: { children: ReactNode }) => <p className="empty">{children}</p>;
export const Row = ({ label, children }: { label: ReactNode; children: ReactNode }) => <div className="row"><dt>{label}</dt><dd>{children}</dd></div>;
