import type { ApiInput, ApiName, ApiOutput, ErrorCode, Query } from '@ekagrata/core';
export interface Me { uid: string; phone: string; isAdmin: boolean }
export interface Order { orderId: string; paymentId: string; amountRupees: number }
/** What the screens need from the outside world. Firebase provides it live; the demo provides it in memory. */
export interface Backend {
  now(): number;
  watchMe(cb: (me: Me | null) => void): () => void;
  sendCode(phone: string): Promise<(code: string) => Promise<void>>;
  signOut(): Promise<void>;
  watchDoc<T>(path: string, cb: (doc: T | null) => void, onError: (e: Error) => void): () => void;
  watchQuery<T>(q: Query, cb: (docs: T[]) => void, onError: (e: Error) => void): () => void;
  call<K extends ApiName>(name: K, input: ApiInput<K>): Promise<ApiOutput<K>>;
  /** Opens the payment window. Resolves true once the student has paid there, false if they closed it. */
  pay(o: Order, who: { name: string; phone: string }): Promise<boolean>;
  /** Asks to send reminders to this phone. Resolves to false if the phone cannot or the person refuses. */
  enableReminders(): Promise<boolean>;
  /** Demo only: stands in for scanning the code on a desk. */
  demoScan?(seatId: string): string;
}
export class CallError extends Error {
  constructor(message: string, readonly code: ErrorCode | 'UNKNOWN', readonly data: Record<string, unknown> = {}) { super(message); }
}
