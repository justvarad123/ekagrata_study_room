'use client';
import { useState, type FormEvent } from 'react';
import type { Category } from '@ekagrata/core';
import { useAction, useApp } from '@/lib/hooks';
import { Button, Choices, Field, Problem } from '@/ui/kit';

export function SignIn() {
  const { backend } = useApp(), { busy, error, run, setError } = useAction();
  const [phone, setPhone] = useState(''), [code, setCode] = useState(''), [confirm, setConfirm] = useState<((c: string) => Promise<void>) | null>(null);
  const send = (e: FormEvent) => { e.preventDefault(); if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a 10-digit Indian mobile number.'); void run(async () => { const c = await backend.sendCode(`+91${phone}`); setConfirm(() => c); }); };
  const check = (e: FormEvent) => { e.preventDefault(); void run(() => confirm!(code)); };
  return <main className="page">
    <h1>Ekagrata Study Room</h1>
    <p className="lead">See which seats are free, take one, or lend yours while you are away.</p>
    {confirm ? <form className="stack" onSubmit={check}>
      <Field label="Code from the text message" hint={`Sent to +91 ${phone}`}>{(id) => <input id={id} inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} />}</Field>
      <Problem text={error} />
      <div className="btn-row"><Button type="submit" busy={busy} disabled={code.length !== 6}>Sign in</Button><Button kind="quiet" onClick={() => { setConfirm(null); setCode(''); setError(null); }}>Change number</Button></div>
    </form> : <form className="stack" onSubmit={send}>
      <Field label="Mobile number" hint="We text you a code. There is no password.">{(id) => <input id={id} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />}</Field>
      <Problem text={error} />
      <Button type="submit" busy={busy}>Text me a code</Button>
    </form>}
  </main>;
}
export function Welcome() {
  const { backend, settings } = useApp(), { busy, error, run } = useAction(), [name, setName] = useState(''), [category, setCategory] = useState<Category>('flexible');
  return <main className="page"><h1>Join the study room</h1>
    <form className="stack" onSubmit={(e) => { e.preventDefault(); void run(() => backend.call('saveProfile', { name, category })); }}>
      <Field label="Your full name">{(id) => <input id={id} autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Choices label="Which kind of seat?" value={category} onChange={setCategory} options={[{ value: 'flexible', text: 'Any free seat' }, { value: 'reserved', text: 'My own reserved seat' }]} />
      <p className="lead">{category === 'reserved' ? `₹${settings?.reservedFee ?? ''} a month. The seat is kept for you, and you earn points when you lend it.` : `₹${settings?.flexibleFee ?? ''} a month, or pay by the day or hour with points. A seat is not guaranteed.`}</p>
      <Problem text={error} /><Button type="submit" busy={busy} disabled={name.trim().length < 2}>Ask to join</Button>
    </form></main>;
}
