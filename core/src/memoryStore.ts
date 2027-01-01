import type { Op, Query, RunOptions, Store, Tx, WithId } from './store';
const clone = <T>(v: T): T => (v === undefined ? v : (JSON.parse(JSON.stringify(v)) as T));
const test = (a: any, op: Op, b: any) => {
  if (op === '==') return a === b;
  if (a === null || a === undefined || typeof a !== typeof b) return false;
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b;
};
/** Optimistic, serialisable transactions in memory: any commit since a transaction began makes it retry. */
export class MemoryStore implements Store {
  private docs = new Map<string, WithId>();
  private version = 0;
  private listeners = new Set<() => void>();
  subscribe(fn: () => void) { this.listeners.add(fn); return () => { this.listeners.delete(fn); }; }
  read<T>(path: string): T | null { return clone((this.docs.get(path) as T | undefined) ?? null); }
  select<T>(q: Query): T[] {
    let out = [...this.docs].filter(([p]) => p.startsWith(`${q.collection}/`)).map(([, d]) => d as any);
    for (const [f, op, v] of q.where ?? []) out = out.filter((d) => test(d[f], op, v));
    if (q.orderBy) { const [f, dir] = q.orderBy; out.sort((a, b) => (a[f] < b[f] ? -1 : a[f] > b[f] ? 1 : 0) * (dir === 'asc' ? 1 : -1)); }
    return clone(out.slice(0, q.limit ?? Infinity));
  }
  dump() { return clone([...this.docs]); }
  load(docs: [string, WithId][]) { this.docs = new Map(docs); this.changed(); }
  async run<T>(fn: (tx: Tx) => Promise<T>, o: RunOptions = {}): Promise<T> {
    for (let attempt = 0; attempt < 500; attempt++) {
      const began = this.version, writes = new Map<string, object>();
      const guard = () => { if (writes.size) throw new Error('Transactions must read before they write'); };
      const result = await fn({
        get: async (path) => { guard(); await null; return this.read(path); },
        query: async (q) => { guard(); await null; return this.select(q); },
        set: (path, data) => { if (o.readOnly) throw new Error('This transaction is read-only'); writes.set(path, clone(data)); },
      });
      if (began !== this.version) continue;
      if (writes.size) { for (const [p, d] of writes) this.docs.set(p, d as WithId); this.changed(); }
      return result;
    }
    throw new Error('Too much contention');
  }
  private changed() { this.version++; this.listeners.forEach((l) => l()); }
}
