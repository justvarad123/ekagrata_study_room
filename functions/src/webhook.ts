import { createHmac, timingSafeEqual } from 'node:crypto';
import { confirmPayment, type Ctx } from '@ekagrata/core';

/** Returns the HTTP status to answer Razorpay with. The signature covers the exact bytes received. */
export async function handleWebhook(ctx: Ctx, rawBody: Buffer, signature: string, secret: string): Promise<number> {
  if (!secret) return 400;
  const expected = createHmac('sha256', secret).update(rawBody).digest(), given = Buffer.from(signature, 'hex');
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return 400;
  const e = JSON.parse(rawBody.toString('utf8'));
  if (e.event !== 'order.paid') return 200;
  const order = e.payload?.order?.entity, payment = e.payload?.payment?.entity;
  if (typeof order?.receipt === 'string' && order.receipt && Number.isInteger(order.amount_paid) && typeof payment?.id === 'string')
    await confirmPayment(ctx, { paymentId: order.receipt, amountPaise: order.amount_paid, razorpayPaymentId: payment.id });
  return 200;
}
