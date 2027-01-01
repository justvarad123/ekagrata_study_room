import type { Backup, Store } from '@ekagrata/core';
/** Puts a backup into an empty database. Refuses anything else, so it can never overwrite live data. */
export async function restoreBackup(store: Store, backup: Backup) {
  if (backup?.version !== 1) throw new Error('This is not a backup from this app.');
  if (await store.run((tx) => tx.get('settings/current'))) throw new Error('The database is not empty. Restore into a new one.');
  const docs = Object.entries(backup.collections).flatMap(([c, list]) => list.map((d) => [`${c}/${d.id}`, d] as const));
  // Settings go last: if this stops half-way, the database still counts as empty and it can be run again.
  docs.sort(([a], [b]) => Number(a.startsWith('settings/')) - Number(b.startsWith('settings/')));
  for (let i = 0; i < docs.length; i += 300) await store.run(async (tx) => { for (const [path, d] of docs.slice(i, i + 300)) tx.set(path, d); });
  return docs.length;
}
