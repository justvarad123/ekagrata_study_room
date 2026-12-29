import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from 'firebase/firestore';

describe.skipIf(!process.env.FIRESTORE_EMULATOR_HOST)('security rules', () => {
  let env: RulesTestEnvironment;
  const OWN = ['sessions', 'releases', 'payments', 'pointsLedger', 'earnedLots'];
  const owner = (c: string) => (c === 'releases' ? 'ownerId' : 'studentId');
  beforeAll(async () => {
    env = await initializeTestEnvironment({ projectId: 'demo-rules', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
    await env.withSecurityRulesDisabled(async (c) => {
      const db = c.firestore();
      for (const s of ['asha', 'bela']) await setDoc(doc(db, 'students', s), { id: s, boughtPoints: 0 });
      for (const n of OWN) for (const s of ['asha', 'bela']) await setDoc(doc(db, n, `${n}-${s}`), { [owner(n)]: s });
      for (const n of ['seats', 'publicSeats', 'auditLog', 'settings', 'attendance', 'admins']) await setDoc(doc(db, n, 'x'), { studentId: 'asha' });
    });
  });
  afterAll(() => env.cleanup());
  const as = (id: string, admin = false) => env.authenticatedContext(id, admin ? { admin: true } : {}).firestore();

  it('lets students read their own records and the seat map', async () => {
    const db = as('asha');
    await assertSucceeds(getDoc(doc(db, 'students/asha')));
    await assertSucceeds(getDocs(collection(db, 'publicSeats')));
    await assertSucceeds(getDoc(doc(db, 'settings/x')));
    for (const n of OWN) await assertSucceeds(getDocs(query(collection(db, n), where(owner(n), '==', 'asha'))));
  });
  it('hides other people and private data', async () => {
    const db = as('asha');
    await assertFails(getDoc(doc(db, 'students/bela')));
    await assertFails(getDocs(collection(db, 'students')));
    for (const n of OWN) { await assertFails(getDoc(doc(db, n, `${n}-bela`))); await assertFails(getDocs(collection(db, n))); }
    for (const n of ['seats', 'auditLog', 'admins', 'attendance']) await assertFails(getDocs(collection(db, n)));
  });
  it('shows nothing to people who are not signed in', async () => {
    await assertFails(getDocs(collection(env.unauthenticatedContext().firestore(), 'publicSeats')));
  });
  it('refuses every direct write, even from admins', async () => {
    for (const db of [as('asha'), as('admin', true)]) {
      await assertFails(updateDoc(doc(db, 'students/asha'), { boughtPoints: 1e6 }));
      await assertFails(setDoc(doc(db, 'sessions/new'), { studentId: 'asha' }));
      await assertFails(deleteDoc(doc(db, 'publicSeats/x')));
    }
  });
  it('lets admins read everything', async () => {
    const db = as('admin', true);
    for (const n of ['students', 'seats', 'auditLog', 'attendance', ...OWN]) await assertSucceeds(getDocs(collection(db, n)));
  });
});
