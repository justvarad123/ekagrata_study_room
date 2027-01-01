'use client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { DEFAULT_SETTINGS as S } from '@ekagrata/core';
import type { Backend } from '@/lib/backend';
import { BUSINESS, MAP_LINK, PHONES } from '@/lib/business';
import { AMENITIES } from '@/lib/rules';
import { Cubicle } from '@/ui/Cubicle';
import { IsoRoom } from '@/ui/IsoRoom';
import { Mark } from '@/ui/icons';
import { Button, Problem } from '@/ui/kit';

const DESK: [string, string][] = [
  ['Your own quiet corner', 'Side walls on both sides, so you see your book and nothing else.'],
  ['A locker above your desk', 'Attached to the seat, with its own key.'],
  ['An LED light', 'One at every desk.'],
  ['A charging point', 'Within reach, for your phone or laptop.'],
  ['A cushion chair', 'Comfortable for long hours.'],
];
/** Marks a section the first time it comes into view, so its entrance can play once. */
function Scene({ className, id, children }: { className: string; id?: string; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const o = new IntersectionObserver(([e]) => { if (e!.isIntersecting) { e!.target.setAttribute('data-seen', ''); o.disconnect(); } }, { rootMargin: '0px 0px -22% 0px' });
    o.observe(ref.current!); return () => o.disconnect();
  }, []);
  return <section ref={ref} className={className} id={id}>{children}</section>;
}
function DeskStory() {
  const list = useRef<HTMLOListElement>(null), [step, setStep] = useState(0);
  useEffect(() => {
    const o = new IntersectionObserver((all) => { for (const e of all) if (e.isIntersecting) setStep(Number((e.target as HTMLElement).dataset.n)); }, { rootMargin: '-52% 0px -42% 0px' });
    for (const li of list.current!.children) o.observe(li);
    return () => o.disconnect();
  }, []);
  return <section className="story">
    <div className="story-desk"><Cubicle status="free" steps={step} /></div>
    <ol ref={list} className="story-steps">{DESK.map(([head, text], i) => <li key={head} data-n={i} data-now={step === i ? '' : undefined}><h2>{head}</h2><p>{text}</p></li>)}</ol>
  </section>;
}
/** The front door: what anyone sees before they sign in. */
export function Home({ backend }: { backend: Backend | null }) {
  const [busy, setBusy] = useState(false), [error, setError] = useState('');
  const signIn = async () => { setBusy(true); setError(''); try { await backend!.signIn(); } catch (e) { setError((e as Error).message); } finally { setBusy(false); } };
  return <div className="home">
    <header className="home-top"><span className="brand"><Mark />Ekagrata</span><nav aria-label="About the study room"><Link href="/pricing">Prices</Link><Link href="/rules">Rules</Link><Link href="/contact">Contact</Link></nav></header>
    <main>
      <section className="hero">
        <div className="hero-sky" aria-hidden><img src="/img/night-off.webp" alt="" width={900} height={1242} /><img className="hero-lit" src="/img/night.webp" alt="" width={900} height={1242} /></div>
        <div className="hero-in">
          <h1><span lang="mr">एकाग्रता</span> Study Room</h1>
          <p className="hero-tag" lang="mr">परीक्षेच्या यशासाठी तुमचा विश्वासू अभ्यास साथी</p>
          <p>150 quiet desks at City Heights, Nirala Bazar. See which are free right now, and take one.</p>
          <div className="hero-do"><Button busy={busy} disabled={!backend} onClick={signIn}>Continue with Google</Button><a className="btn quiet" href="#desk">Look inside</a></div>
          <Problem text={error} />
          <small>We use your Google account only to know it is you. Other students never see it.</small>
        </div>
      </section>
      <div id="desk"><DeskStory /></div>
      <Scene className="pick-demo">
        <div><h2>Choose your seat before you leave home</h2><p>The app shows all 150 desks, live. Here is a small corner of the room to try.</p></div>
        <IsoRoom />
      </Scene>
      <Scene className="floors">
        <h2>Two floors, built for focus</h2>
        <figure><img src="/img/floor-1.webp" alt="First floor: rows of green and white study desks with lockers, lights and black chairs" width={820} height={972} loading="lazy" /><figcaption><b>1st floor</b> 650 sq ft</figcaption></figure>
        <figure><img src="/img/floor-3.webp" alt="Third floor: study desks along both walls of a bright hall" width={820} height={972} loading="lazy" /><figcaption><b>3rd floor</b> 1,600 sq ft</figcaption></figure>
        <small>These pictures are a design preview.</small>
      </Scene>
      <Scene className="amenities">
        <div><h2>Everything else is taken care of</h2><p>Open 24/7.</p></div>
        <ul>{AMENITIES.map(([mr, en]) => <li key={en}><b lang="mr">{mr}</b><span>{en}</span></li>)}</ul>
      </Scene>
      <Scene className="lend">
        <div className="lend-coin" aria-hidden><Cubicle status="lent" /></div>
        <div><h2>Away for a few hours? Your desk can earn.</h2><p>Keep your own desk for ₹{S.reservedFee.toLocaleString('en-IN')} a month. When you are not using it, lend it. You earn {S.earnPointsPerHour} points for every hour someone studies there, worth up to {S.discountCapPercent}% off your next month.</p><Link className="btn quiet" href="/pricing">See all prices</Link></div>
      </Scene>
      <Scene className="visit-us">
        <img src="/img/day.webp" alt="The City Heights building, with its first and third floors highlighted" width={820} height={1243} loading="lazy" />
        <div><h2>Come and see it</h2><p>{BUSINESS.address}</p>
          <div className="calls">{PHONES.map((p) => <a key={p.tel} href={`tel:${p.tel}`}><span>{p.name}</span><b>{p.shown}</b></a>)}</div>
          <a className="btn" href={MAP_LINK} target="_blank" rel="noreferrer">Open in Google Maps</a></div>
      </Scene>
    </main>
  </div>;
}
