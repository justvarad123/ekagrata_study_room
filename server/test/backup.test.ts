import { expect, it } from 'vitest';
import { BACKUP_COLLECTIONS, claimSeat, MemoryStore, releaseSeat } from '@ekagrata/core';
import { restoreBackup } from '../src/restore';
import { at, scan, World, world } from './world';
it('restores a backup into an empty database, and refuses a full one', async () => {
  const w = await world(); await releaseSeat(w.ctx('asha'), { seatId: '001', startsAt: 'now', endsAt: at('16:00') }); await claimSeat(w.ctx('bela'), scan('001'));
  const backup = { version: 1, collections: Object.fromEntries(await Promise.all(BACKUP_COLLECTIONS.map(async (c) => [c, await w.list(c)]))) };
  const v = new World(new MemoryStore()); v.clock = w.clock; await restoreBackup(v.store, JSON.parse(JSON.stringify(backup)));
  for (const c of BACKUP_COLLECTIONS) expect(await v.list(c)).toEqual(await w.list(c));
  await expect(claimSeat(v.ctx('chitra'), scan('001'))).rejects.toMatchObject({ code: 'SEAT_TAKEN' });
  await expect(restoreBackup(v.store, backup)).rejects.toThrow(/not empty/);
});
