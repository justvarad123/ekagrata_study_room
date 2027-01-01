import { BUSINESS, fact } from '@/lib/business';
export const metadata = { title: 'Contact, Ekagrata Study Room' };
export default function Page() {
  return <><h1>Contact us</h1><p>{BUSINESS.name} is a 150-seat study room. Students reserve a seat, or use a free one by the hour, day or month.</p>
    <dl><div className="row"><dt>Run by</dt><dd>{fact('legalName')}</dd></div><div className="row"><dt>Address</dt><dd>{fact('address')}</dd></div><div className="row"><dt>Phone</dt><dd>{fact('phone')}</dd></div><div className="row"><dt>Email</dt><dd>{fact('email')}</dd></div></dl></>;
}
