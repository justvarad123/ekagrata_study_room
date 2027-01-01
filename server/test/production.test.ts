import { beforeEach, expect, it } from 'vitest';
import { report, saveFcmToken, type Admin } from '@ekagrata/core';
import { world, type World } from './world';
let w: World;
beforeEach(async () => { w = await world(); });
it('turns on alerts for an admin who is also a student, in both roles', async () => {
  await w.addStudent('ram'); await saveFcmToken(w.ctx('ram', true), { token: 't1' });
  expect((await w.doc<Admin>('admins/ram')).fcmTokens).toEqual(['t1']); expect((await w.student('ram')).fcmTokens).toEqual(['t1']);
});
it('reads reports without locking the seats being claimed', async () => {
  const modes: unknown[] = [], run = w.store.run.bind(w.store);
  w.store.run = (fn, o) => { modes.push(o?.readOnly); return run(fn, o); };
  await report(w.admin, { from: '2027-01-01', to: '2027-01-02' });
  expect(modes).toEqual([true]);
});
it('refuses to write in a read-only transaction', async () => {
  await expect(w.store.run(async (tx) => tx.set('students/x', { id: 'x' }), { readOnly: true })).rejects.toThrow();
});
