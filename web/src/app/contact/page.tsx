import { BUSINESS, fact, MAP_LINK, PHONES } from '@/lib/business';
export const metadata = { title: 'Contact, Ekagrata Study Room' };
const ROWS = [['Run by', fact('legalName')], ['Address', fact('address')], ['Email', fact('email')]].filter(([, v]) => v);
export default function Page() {
  return <><h1>Contact us</h1><p>{BUSINESS.name} is a 150-seat study room. Students reserve a seat, or use a free one by the hour, day or month.</p>
    {ROWS.length > 0 && <dl className="panel contact">{ROWS.map(([k, v]) => <div className="row" key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>}
    <div className="calls">{PHONES.map((p) => <a key={p.tel} href={`tel:${p.tel}`}><span>{p.name}</span><b>{p.shown}</b></a>)}</div>
    <p><a className="btn" href={MAP_LINK} target="_blank" rel="noreferrer">Open in Google Maps</a></p></>;
}
