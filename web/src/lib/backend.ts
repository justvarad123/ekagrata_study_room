import type { ApiInput, ApiName, ApiOutput, ErrorCode, Query } from '@ekagrata/core';
export interface Me { uid: string; email: string; isAdmin: boolean }
/** What the screens need from the outside world. Firebase provides it live; the demo provides it in memory. */
export interface Backend {
  now(): number;
  watchMe(cb: (me: Me | null) => void): () => void;
  /** Opens the Google sign-in window. Resolves to false if the person closes it. */
  signIn(): Promise<boolean>;
  signOut(): Promise<void>;
  watchDoc<T>(path: string, cb: (doc: T | null) => void, onError: (e: Error) => void): () => void;
  watchQuery<T>(q: Query, cb: (docs: T[]) => void, onError: (e: Error) => void): () => void;
  call<K extends ApiName>(name: K, input: ApiInput<K>): Promise<ApiOutput<K>>;
  /** False when this site has no push key, so the screens do not offer reminders. */
  canRemind: boolean;
  /** Asks to send reminders to this phone. Resolves to false if the phone cannot or the person refuses. */
  enableReminders(): Promise<boolean>;
  /** Demo only: stands in for scanning the code on a desk. */
  demoScan?(seatId: string): string;
}
export class CallError extends Error {
  constructor(message: string, readonly code: ErrorCode | 'UNKNOWN', readonly data: Record<string, unknown> = {}) { super(message); }
}
