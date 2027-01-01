import { BACKUP, istDate, type Backup } from '@ekagrata/core';
import type { Backend } from './backend';
/** Saves everything needed to carry on into one file on this device. */
export async function downloadBackup(backend: Backend) {
  const collections: Backup['collections'] = {};
  for (const q of BACKUP) collections[q.collection] = await new Promise((done, fail) => { let off = () => {}; off = backend.watchQuery<{ id: string }>(q, (docs) => { done(docs); queueMicrotask(() => off()); }, fail); });
  const url = URL.createObjectURL(new Blob([JSON.stringify({ version: 1, collections } satisfies Backup)], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = `ekagrata-backup-${istDate(backend.now())}.json`; a.click(); setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
