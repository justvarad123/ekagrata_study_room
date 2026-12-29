// Stands in for next/navigation in the one-file demo: the page address lives after the #.
import { useMemo, useSyncExternalStore } from 'react';
const read = () => (typeof location === 'undefined' ? '/' : location.hash.slice(1) || '/');
const subscribe = (fn: () => void) => { addEventListener('hashchange', fn); return () => removeEventListener('hashchange', fn); };
const useAddress = () => useSyncExternalStore(subscribe, read);
export const usePathname = () => useAddress().split('?')[0]!;
export const useSearchParams = () => { const a = useAddress(); return useMemo(() => new URLSearchParams(a.split('?')[1] ?? ''), [a]); };
export const useParams = () => ({ seatId: usePathname().split('/')[2] });
export const useRouter = () => useMemo(() => ({ push: (to: string) => { location.hash = to; } }), []);
