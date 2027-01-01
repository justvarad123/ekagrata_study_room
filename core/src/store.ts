/** The small part of a document database the app needs. Firestore and memory both provide it. */
export type Op = '==' | '<' | '<=' | '>' | '>=';
export interface Query { collection: string; where?: [field: string, op: Op, value: unknown][]; orderBy?: [field: string, dir: 'asc' | 'desc']; limit?: number }
export interface Tx {
  get<T>(path: string): Promise<T | null>;
  query<T>(q: Query): Promise<T[]>;
  /** All reads must come before the first write, as in Firestore. */
  set(path: string, data: object): void;
}
export interface RunOptions { /** Takes no locks, so long reads never delay a claim. */ readOnly?: boolean }
export interface Store { run<T>(fn: (tx: Tx) => Promise<T>, o?: RunOptions): Promise<T> }
export interface WithId { id: string }

/** Loads each document once per transaction and writes the changed ones at the end. */
export class UnitOfWork {
  private docs = new Map<string, { doc: WithId | null; before: string }>();
  constructor(private tx: Tx) {}
  async get<T extends WithId>(collection: string, id: string): Promise<T | null> {
    const path = `${collection}/${id}`;
    if (!this.docs.has(path)) this.remember(path, await this.tx.get<T>(path));
    return this.docs.get(path)!.doc as T | null;
  }
  async query<T extends WithId>(q: Query): Promise<T[]> {
    const found = await this.tx.query<T>(q);
    return found.map((d) => {
      const path = `${q.collection}/${d.id}`;
      if (!this.docs.has(path)) this.remember(path, d);
      return this.docs.get(path)!.doc as T;
    });
  }
  /** Documents already loaded or added in this transaction, which a query may not see yet. */
  cached<T extends WithId>(collection: string): T[] {
    return [...this.docs].flatMap(([p, { doc }]) => (doc && p.startsWith(`${collection}/`) ? [doc as T] : []));
  }
  add<T extends WithId>(collection: string, doc: T): T {
    this.docs.set(`${collection}/${doc.id}`, { doc, before: '' });
    return doc;
  }
  flush() {
    for (const [path, { doc, before }] of this.docs) if (doc && JSON.stringify(doc) !== before) this.tx.set(path, doc);
  }
  private remember(path: string, doc: WithId | null) { this.docs.set(path, { doc, before: JSON.stringify(doc) }); }
}
