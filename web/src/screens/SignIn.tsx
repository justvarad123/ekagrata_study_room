'use client';
import { useState } from 'react';
import type { Category } from '@ekagrata/core';
import { useAction, useApp } from '@/lib/hooks';
import { Button, Choices, Field, Problem } from '@/ui/kit';

export function SignIn() {
  const { backend } = useApp(), { busy, error, run } = useAction();
  return <main className="gate">
    {/* Every desk in the room, and the one you came for. */}
    <div className="gate-room" aria-hidden>{Array.from({ length: 150 }, (_, i) => <i key={i} className={i === 67 ? 'lit' : undefined} />)}</div>
    <div className="gate-in"><h1>Ekagrata Study Room</h1>
    <p>See which seats are free, take one, or lend yours while you are away.</p>
    <div className="stack"><Problem text={error} /><Button busy={busy} onClick={() => run(() => backend.signIn())}>Continue with Google</Button>
      <small>We use your Google account only to know it is you. Other students never see it.</small></div></div>
  </main>;
}
export function Welcome() {
  const { backend, settings, me } = useApp(), { busy, error, run, setError } = useAction(), [name, setName] = useState(''), [phone, setPhone] = useState(''), [category, setCategory] = useState<Category>('flexible');
  if (!settings) return <main className="page narrow"><h1>Not open yet</h1><p className="lead">The study room is still being set up. Please come back later.</p><p>Signed in as {me?.email}.</p><Button kind="quiet" onClick={() => backend.signOut()}>Use another account</Button></main>;
  return <main className="page narrow"><h1>Join the study room</h1>
    <form className="panel stack" onSubmit={(e) => { e.preventDefault(); if (!/^[6-9]\d{9}$/.test(phone)) return setError('Enter a 10-digit Indian mobile number.'); void run(() => backend.call('saveProfile', { name, phone, category })); }}>
      <Field label="Your full name">{(id) => <input id={id} autoComplete="name" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
      <Field label="Mobile number" hint="So the study room can reach you.">{(id) => <input id={id} type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={10} value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ''))} />}</Field>
      <Choices label="Which kind of seat?" value={category} onChange={setCategory} options={[{ value: 'flexible', text: 'Any free seat' }, { value: 'reserved', text: 'My own reserved seat' }]} />
      <p className="lead">{category === 'reserved' ? `₹${settings.reservedFee.toLocaleString('en-IN')} a month. The seat is kept for you, and you earn points when you lend it.` : `₹${settings.flexibleFee.toLocaleString('en-IN')} a month, or pay by the day or hour with points. A seat is not guaranteed.`}</p>
      <Problem text={error} /><Button type="submit" busy={busy} disabled={name.trim().length < 2}>Ask to join</Button>
      <p><small>Signed in as {me?.email}.</small> <button type="button" className="linkish" onClick={() => backend.signOut()}>Use another account</button></p>
    </form></main>;
}
