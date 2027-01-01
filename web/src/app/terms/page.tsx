import { DEFAULT_SETTINGS as S } from '@ekagrata/core';
import { BUSINESS, fact } from '@/lib/business';
export const metadata = { title: 'Terms, Ekagrata Study Room' };
export default function Page() {
  return <><h1>Terms of use</h1><p className="lead">Between you and {fact('legalName') ? `${fact('legalName')}, which runs ${BUSINESS.name}` : BUSINESS.name}.{fact('updated') && ` Last changed: ${fact('updated')}.`}</p>
    <h2>Your account</h2><ul><li>Sign in with your own Google account, and give your real name and mobile number. We approve each account.</li>{fact('under18') && <li>{fact('under18')}</li>}<li>We may suspend an account for false seat claims, disturbing others or misusing points.</li></ul>
    <h2>Reserved seats</h2><ul><li>Your seat is kept for you while your plan is active.</li><li>When you lend it, whoever takes it may stay until the return time you chose, even if you come back early.</li></ul>
    <h2>Other seats</h2><ul><li>Flexible plans, day passes and points do not guarantee a seat.</li><li>Take a seat only when you are at it, by scanning its code. Leave by the time shown and check out.</li><li>Points for an hourly visit are charged for each half hour started.</li></ul>
    <h2>Points</h2><ul><li>10 points are worth ₹1, only inside this study room.</li><li>Owners earn points while another student uses their lent seat. Earned points last {S.earnedExpiryDays} days and can cover up to {S.discountCapPercent}% of a monthly fee.</li><li>Points cannot be transferred or sold.</li></ul>
    <h2>Payments</h2><p>You pay at the study room, in cash or by UPI. The app does not take payments. Prices can change, but not for a month you have already paid for.</p>
    <h2>Refunds</h2><p>{fact('refunds') ?? 'Please ask at the study room desk about refunds before you pay.'}</p></>;
}
