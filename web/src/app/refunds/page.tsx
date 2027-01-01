import { fact } from '@/lib/business';
export const metadata = { title: 'Refunds, Ekagrata Study Room' };
export default function Page() {
  return <><h1>Cancellations and refunds</h1>
    <h2>Monthly plans</h2><p>{fact('refundMonthly')}</p>
    <h2>Points you bought</h2><p>{fact('refundPoints')}</p>
    <h2>Points you earned</h2><p>Points earned by lending a seat only reduce a later monthly fee. They cannot be paid out as money.</p>
    <h2>How long it takes</h2><p>{fact('refundTime')}</p>
    <h2>Paid, but nothing happened?</h2><p>If money left your account and your plan did not start, contact us with the payment reference. Phone: {fact('phone')}</p>
    <h2>Shipping</h2><p>We sell time in a study room. Nothing is shipped. Plans and points start as soon as the payment is confirmed.</p></>;
}
