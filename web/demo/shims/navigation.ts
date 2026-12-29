// Stands in for next/navigation in the one-file demo: the address is kept in memory.
import { useMemo, useSyncExternalStore } from 'react';
let address = '/';
const listeners = new Set<() => void>();
export const go = (to: string) => { address = to; scrollTo(0, 0); listeners.forEach((l) => l()); };
const useAddress = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => { listeners.delete(fn); }; }, () => address);
export const usePathname = () => useAddress().split('?')[0]!;
export const useSearchParams = () => { const a = useAddress(); return useMemo(() => new URLSearchParams(a.split('?')[1] ?? ''), [a]); };
export const useParams = () => ({ seatId: usePathname().split('/')[2] });
export const useRouter = () => useMemo(() => ({ push: go }), []);
