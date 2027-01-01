import { DEFAULT_SETTINGS as S } from '@ekagrata/core';
export const metadata = { title: 'Prices, Ekagrata Study Room' };
const rupees = (n: number) => `₹${n.toLocaleString('en-IN')}`;
export default function Page() {
  return <><div className="stack"><h1>Prices</h1><p className="lead">You pay at the study room, in cash or by UPI.</p></div>
    <section className="panel stack"><h2>Your own reserved seat</h2><p className="balance">{rupees(S.reservedFee)} <small>a month</small></p>
      <p>The same desk is kept for you all month. Lend it while you are away and earn points, worth up to {S.discountCapPercent}% off your next month.</p></section>
    <section className="panel stack"><h2>Any free seat</h2>
      <dl><div className="row"><dt>One month</dt><dd>{rupees(S.flexibleFee)}</dd></div><div className="row"><dt>One day</dt><dd>{S.dayPassPoints} points ({rupees(S.dayPassPoints / 10)})</dd></div><div className="row"><dt>One hour</dt><dd>{S.hourlyPoints} points ({rupees(S.hourlyPoints / 10)})</dd></div></dl>
      <p className="lead">10 points cost ₹1. The smallest purchase is {(S.minTopUpRupees * 10).toLocaleString('en-IN')} points for {rupees(S.minTopUpRupees)}. A seat is guaranteed only with a reserved plan.</p></section></>;
}
