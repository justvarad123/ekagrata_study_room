import { AppError, type Query, type RunOptions, type Store, type Tx } from '@ekagrata/core';
import type { Firestore, Query as FsQuery } from 'firebase-admin/firestore';

const ABORTED = 10;
/** Firestore transactions are serialisable: rival changes to anything read here make this one retry. */
export class FirestoreStore implements Store {
  constructor(private db: Firestore) {}
  async run<T>(fn: (tx: Tx) => Promise<T>, o: RunOptions = {}): Promise<T> {
    try {
      return await this.db.runTransaction((t) => fn({
        get: async <D>(path: string) => ((await t.get(this.db.doc(path))).data() as D | undefined) ?? null,
        query: async <D>(q: Query) => {
          let ref: FsQuery = this.db.collection(q.collection);
          for (const [f, op, v] of q.where ?? []) ref = ref.where(f, op, v);
          if (q.orderBy) ref = ref.orderBy(...q.orderBy);
          if (q.limit) ref = ref.limit(q.limit);
          return (await t.get(ref)).docs.map((d) => d.data() as D);
        },
        set: (path, data) => { t.set(this.db.doc(path), data); },
      }), o.readOnly ? { readOnly: true } : { maxAttempts: 12 });
    } catch (e) {
      if ((e as { code?: unknown }).code === ABORTED) throw new AppError('BUSY');
      throw e;
    }
  }
}
