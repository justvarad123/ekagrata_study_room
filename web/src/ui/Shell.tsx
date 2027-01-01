'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { Home } from '@/screens/Home';
import { formatTime, MINUTE, type Session } from '@ekagrata/core';
import type { Backend } from '@/lib/backend';
import { AppProvider, useAction, useApp, useQuery } from '@/lib/hooks';
import { SignIn, Welcome } from '@/screens/SignIn';
import { Icon, Mark, type IconName } from './icons';
import { Button, duration } from './kit';

const PUBLIC = ['/pricing', '/rules', '/contact', '/terms', '/privacy'];
export const Footer = () => <footer className="foot no-print"><Link href="/pricing">Prices</Link><Link href="/rules">Rules</Link><Link href="/contact">Contact</Link><Link href="/terms">Terms</Link><Link href="/privacy">Privacy</Link></footer>;

/** The public pages open for anyone, signed in or not. */
export function Shell({ children }: { children: ReactNode }) {
  if (!PUBLIC.includes(usePathname())) return <AppShell>{children}</AppShell>;
  return <div className="shell night"><header className="top"><Link href="/" className="brand"><Mark />Ekagrata</Link><div className="account"><Link href="/">Open the app</Link></div></header><div><main className="page legal">{children}</main><Footer /></div></div>;
}
function AppShell({ children }: { children: ReactNode }) {
  const [backend, setBackend] = useState<Backend | null>(null), [failed, setFailed] = useState(''), [who, setWho] = useState<Who>('loading'), home = usePathname() === '/';
  useEffect(() => {
    const load = process.env.NEXT_PUBLIC_DEMO === '1' ? import('@/lib/demoBackend').then((m) => m.demoBackend()) : import('@/lib/firebaseBackend').then((m) => m.firebaseBackend());
    load.then(setBackend, (e: Error) => setFailed(e.message));
  }, []);
  if (failed) return <main className="page"><h1>The site is not set up yet</h1><p>{failed}</p></main>;
  // The home page does not wait for the account to load, and stays in place while it does.
  return <>
    {home && who !== 'ready' && <div className="front-door night"><Home backend={backend} /><Footer /></div>}
    {!backend && <Loading home={home} />}
    {backend && <AppProvider backend={backend}>{(state) => <><Report state={state} to={setWho} />{state === 'loading' ? <Loading home={home} /> : state === 'ready' ? <Inside>{children}</Inside> : !home && <div className="gate-page night"><SignIn /><Footer /></div>}</>}</AppProvider>}
  </>;
}
type Who = 'loading' | 'signedOut' | 'ready';
const Loading = ({ home }: { home: boolean }) => <div className={`opening night${home ? ' known-only' : ''}`} role="status"><img src="/img/emblem-small.webp" alt="" width={88} height={87} /><span>Loading…</span></div>;
function Report({ state, to }: { state: Who; to: (s: Who) => void }) {
  useLayoutEffect(() => {
    to(state);
    if (state === 'loading') return;
    const known = state === 'ready'; document.documentElement.classList.toggle('known', known);
    try { if (known) localStorage.setItem('known', '1'); else localStorage.removeItem('known'); } catch { /* Private windows may refuse. */ }
  }, [state, to]);
  return null;
}
type Tab = [href: string, text: string, icon: IconName];
function Inside({ children }: { children: ReactNode }) {
  const { me, student, backend } = useApp(), path = usePathname();
  if (!student && !me!.isAdmin) return <Welcome />;
  const admin = path.startsWith('/admin');
  const seats: Tab = ['/', 'Seats', 'seats'], plan: Tab = ['/plan', 'Plan and points', 'plan'];
  const tabs: Tab[] = admin ? [['/admin', 'Today', 'today'], ['/admin/seats', 'Seats', 'seats'], ['/admin/students', 'Students', 'students'], ['/admin/money', 'Money', 'money']]
    : student?.category === 'reserved' ? [seats, ['/my-seat', 'My seat', 'chair'], plan] : [seats, plan];
  return <div className={admin ? 'shell' : 'shell night'}>
    <header>
      <div className="top">
        <Link href="/" className="brand"><Mark />Ekagrata</Link>
        <nav className="nav" aria-label="Main">{tabs.map(([href, text, icon]) => <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}><Icon name={icon} />{text}</Link>)}</nav>
        <div className="account">{me!.isAdmin && <Link href={admin ? '/' : '/admin'}>{admin ? 'Student view' : 'Admin'}</Link>}
        <button type="button" onClick={() => backend.signOut()}>Sign out</button></div>
      </div>
    </header>
    <div>
      {!admin && student && <VisitBar />}
      {admin && !me!.isAdmin ? <main className="page"><h1>Only for the study room team</h1><p>This Google account does not have admin access. <Link href="/">Go to the seat map</Link></p></main>
        : <main className={path === '/' || path === '/admin/seats' ? 'page full' : 'page'}>
          {!admin && student?.status === 'pending' && <p className="note">The study room still needs to approve your account. You can look at the seats until then.</p>}
          {!admin && student?.status === 'suspended' && <p className="problem">Your account is suspended. Please speak to the study room.</p>}
          {children}
        </main>}
      {!admin && <Footer />}
    </div>
  </div>;
}
/** Follows the student on every screen while they have a seat, or have forgotten to check out. */
function VisitBar() {
  const { visit, now, backend, me, toast } = useApp(), { busy, run, error } = useAction();
  const recent = useQuery<Session>({ collection: 'sessions', where: [['studentId', '==', me!.uid]], orderBy: ['startsAt', 'desc'], limit: 1 });
  const late = recent?.[0]?.status === 'overstayed' ? recent[0] : null, s = visit ?? late;
  if (!s) return null;
  const left = s.endsAt - now, over = left <= 0;
  const out = () => run(async () => { await backend.call('checkOut', { sessionId: s.id }); toast(`You have checked out of seat ${s.seatId}.`); });
  return <section className="visit" aria-label="Your current seat" data-soon={left <= 15 * MINUTE ? '' : undefined}>
    <i className="visit-time" aria-hidden style={{ width: `${Math.min(100, Math.max(0, (left / (s.endsAt - s.startsAt)) * 100))}%` }} />
    <p><b>Seat {s.seatId}</b> <small role="timer">{error ?? (over ? 'Your time is over. Please leave the seat.' : `${duration(left)} left, until ${formatTime(s.endsAt)}`)}</small></p>
    <Button busy={busy} onClick={out}>{over ? 'I have left' : 'Check out'}</Button>
  </section>;
}
