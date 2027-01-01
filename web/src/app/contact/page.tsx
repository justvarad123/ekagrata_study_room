import { BUSINESS, fact } from '@/lib/business';
export const metadata = { title: 'Contact, Ekagrata Study Room' };
const ROWS = [['Run by', fact('legalName')], ['Address', fact('address')], ['Phone', fact('phone')], ['Email', fact('email')]].filter(([, v]) => v);
export default function Page() {
  return <><h1>Contact us</h1><p>{BUSINESS.name} is a 150-seat study room. Students reserve a seat, or use a free one by the hour, day or month.</p>
    {ROWS.length > 0 && <dl className="panel contact">{ROWS.map(([k, v]) => <div className="row" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    {!fact('phone') && !fact('email') && <p>Please speak to the team at the study room desk.</p>}</>;
}
