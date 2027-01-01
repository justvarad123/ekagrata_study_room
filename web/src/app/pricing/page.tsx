import { DEFAULT_SETTINGS as S } from '@ekagrata/core';
export const metadata = { title: 'Prices, Ekagrata Study Room' };
export default function Page() {
  return <><h1>Prices</h1><p className="lead">The price shown when you pay is the one that applies.</p>
    <dl><div className="row"><dt>Reserved seat, one month</dt><dd>₹{S.reservedFee.toLocaleString('en-IN')}</dd></div><div className="row"><dt>Any free seat, one month</dt><dd>₹{S.flexibleFee.toLocaleString('en-IN')}</dd></div><div className="row"><dt>Any free seat, one hour</dt><dd>{S.hourlyPoints} points (₹{S.hourlyPoints / 10})</dd></div><div className="row"><dt>Any free seat, one day</dt><dd>{S.dayPassPoints} points (₹{S.dayPassPoints / 10})</dd></div><div className="row"><dt>Points, from</dt><dd>₹{S.minTopUpRupees} for {(S.minTopUpRupees * 10).toLocaleString('en-IN')}</dd></div></dl>
    <p>10 points cost ₹1. A seat is guaranteed only with a reserved plan.</p></>;
}
