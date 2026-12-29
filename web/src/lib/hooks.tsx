'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Query, Session, Settings, Student } from '@ekagrata/core';
import type { Backend, Me } from './backend';

interface App { backend: Backend; me: Me | null; student: Student | null | undefined; settings: Settings | null; now: number; visit: Session | null; toast(text: string): void }
const Ctx = createContext<App | null>(null);
export const useApp = () => { const a = useContext(Ctx); if (!a) throw new Error('Outside the app'); return a; };

/** `undefined` while loading, `null` if there is nothing there. */
export function useDoc<T>(backend: Backend, path: string | null): T | null | undefined {
  const [state, set] = useState<{ path: string | null; doc: T | null }>();
  useEffect(() => (path ? backend.watchDoc<T>(path, (doc) => set({ path, doc }), (e) => { console.error(path, e); set({ path, doc: null }); }) : undefined), [backend, path]);
  return state && state.path === path ? state.doc : undefined;
}
export function useQuery<T>(q: Query | null): T[] | undefined {
  const { backend } = useApp(), key = q && JSON.stringify(q);
  const [state, set] = useState<{ key: string; docs: T[] }>();
  useEffect(() => (key ? backend.watchQuery<T>(JSON.parse(key), (docs) => set({ key, docs }), (e) => { console.error(key, e); set({ key, docs: [] }); }) : undefined), [backend, key]);
  return state && state.key === key ? state.docs : undefined;
}
/** Runs one action at a time and keeps its error for the screen to show. */
export function useAction() {
  const [busy, setBusy] = useState(false), [error, setError] = useState<string | null>(null), running = useRef(false);
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    if (running.current) return;
    running.current = true; setBusy(true); setError(null);
    try { await fn(); } catch (e) { setError((e as Error).message); } finally { running.current = false; setBusy(false); }
  }, []);
  return { busy, error, run, setError };
}
export function AppProvider({ backend, children }: { backend: Backend; children: (state: 'loading' | 'signedOut' | 'ready') => ReactNode }) {
  const [me, setMe] = useState<Me | null | undefined>(undefined), [now, setNow] = useState(() => backend.now()), [message, setMessage] = useState('');
  useEffect(() => backend.watchMe(setMe), [backend]);
  useEffect(() => { const t = setInterval(() => setNow(backend.now()), 1000); return () => clearInterval(t); }, [backend]);
  useEffect(() => { if (!message) return; const t = setTimeout(() => setMessage(''), 6000); return () => clearTimeout(t); }, [message]);
  const student = useDoc<Student>(backend, me ? `students/${me.uid}` : null);
  const settings = useDoc<Settings>(backend, me ? 'settings/current' : null);
  const visit = useDoc<Session>(backend, student?.activeSessionId ? `sessions/${student.activeSessionId}` : null);
  const value = useMemo<App>(() => ({ backend, me: me ?? null, student, settings: settings ?? null, now, visit: visit?.status === 'active' ? visit : null, toast: setMessage }), [backend, me, student, settings, now, visit]);
  const state = me === undefined || (me && (student === undefined || settings === undefined)) ? 'loading' : me ? 'ready' : 'signedOut';
  return <Ctx.Provider value={value}>{children(state)}<div className="toast" role="status" data-on={message ? '' : undefined}>{message}</div></Ctx.Provider>;
}
