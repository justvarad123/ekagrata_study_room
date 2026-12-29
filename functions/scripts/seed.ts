/** Creates the 150 seats and default settings. Safe to run again: existing records are left alone. */
import { randomUUID } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { seedDocs } from '@ekagrata/core';
const db = getFirestore(initializeApp({ credential: applicationDefault() }));
let made = 0;
for (const [path, doc] of seedDocs(() => randomUUID().replaceAll('-', ''))) {
  try { await db.doc(path).create(doc); made++; } catch (e) { if ((e as { code?: number }).code !== 6) throw e; }
}
console.log(`Created ${made} records.`);
