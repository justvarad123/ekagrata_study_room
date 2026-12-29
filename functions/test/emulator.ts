import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { FirestoreStore } from '../src/firestoreStore';
export function emulatorStore(projectId: string) {
  return new FirestoreStore(getFirestore(initializeApp({ projectId }, projectId)));
}
