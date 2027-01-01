interface Shared { users: Set<(v: unknown) => void>; last?: { value: unknown }; stop: () => void; timer?: ReturnType<typeof setTimeout> }
/** Shares one database listener between screens, and keeps it a few minutes after the last screen leaves. Each new listener is charged for everything it reads. */
export class Watchers {
  private open = new Map<string, Shared>();
  constructor(private lingerMs = 5 * 60_000) {}
  watch<T>(key: string, cb: (v: T) => void, onError: (e: Error) => void, start: (next: (v: T) => void, fail: (e: Error) => void) => () => void): () => void {
    const user = cb as (v: unknown) => void, existing = this.open.get(key), w: Shared = existing ?? { users: new Set(), stop: () => {} };
    w.users.add(user); clearTimeout(w.timer);
    if (existing) { const { last } = w; if (last) queueMicrotask(() => { if (w.users.has(user)) user(last.value); }); }
    else {
      this.open.set(key, w);
      w.stop = start((value) => { w.last = { value }; w.users.forEach((u) => u(value)); }, (e) => { if (this.open.get(key) === w) this.open.delete(key); onError(e); });
    }
    return () => { if (w.users.delete(user) && !w.users.size) w.timer = setTimeout(() => this.close(key, w), this.lingerMs); };
  }
  /** Used on sign-out, so nothing stays behind for the next person. */
  closeAll() { for (const [k, w] of [...this.open]) this.close(k, w); }
  private close(key: string, w: Shared) { clearTimeout(w.timer); w.stop(); if (this.open.get(key) === w) this.open.delete(key); }
}
