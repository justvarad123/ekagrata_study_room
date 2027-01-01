import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { Watchers } from '../src/lib/watchers';
let starts = 0, stops = 0, send: (v: number) => void;
const start = (next: (v: number) => void) => { starts++; send = next; return () => { stops++; }; };
beforeEach(() => { vi.useFakeTimers(); starts = stops = 0; }); afterEach(() => vi.useRealTimers());
it('shares one listener and gives latecomers the last value', async () => {
  const w = new Watchers(1000), a: number[] = [], b: number[] = [];
  w.watch('k', (v: number) => a.push(v), () => {}, start); send(1);
  w.watch('k', (v: number) => b.push(v), () => {}, start); await Promise.resolve(); send(2);
  expect([starts, a, b]).toEqual([1, [1, 2], [1, 2]]);
});
it('survives a quick change of screen, then closes', () => {
  const w = new Watchers(1000); w.watch('k', () => {}, () => {}, start)(); vi.advanceTimersByTime(900);
  const off = w.watch('k', () => {}, () => {}, start); vi.advanceTimersByTime(5000); expect([starts, stops]).toEqual([1, 0]);
  off(); vi.advanceTimersByTime(1001); expect(stops).toBe(1); w.watch('k', () => {}, () => {}, start); expect(starts).toBe(2);
});
it('closes everything at sign-out', () => { const w = new Watchers(); w.watch('a', () => {}, () => {}, start); w.watch('b', () => {}, () => {}, start); w.closeAll(); expect(stops).toBe(2); });
