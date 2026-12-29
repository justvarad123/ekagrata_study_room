'use client';
import { useEffect, useState } from 'react';
import type { Payment, Purpose } from '@ekagrata/core';
import { useAction, useApp, useDoc } from './hooks';

/** Starts a payment, then waits for the server to confirm it. The browser's own word is never enough. */
export function usePay(onPaid: (p: Payment) => void) {
  const { backend, student } = useApp(), action = useAction(), [waiting, setWaiting] = useState<string | null>(null);
  const payment = useDoc<Payment>(backend, waiting ? `payments/${waiting}` : null);
  useEffect(() => { if (waiting && payment?.status === 'paid') { setWaiting(null); onPaid(payment); } }, [waiting, payment, onPaid]);
  const start = (purpose: Purpose, topUpRupees?: number) => action.run(async () => {
    const order = await backend.call('createOrder', { purpose, ...(topUpRupees ? { topUpRupees } : {}) });
    if (await backend.pay(order, { name: student!.name, phone: student!.phone })) setWaiting(order.paymentId);
  });
  return { ...action, start, waiting: waiting !== null };
}
