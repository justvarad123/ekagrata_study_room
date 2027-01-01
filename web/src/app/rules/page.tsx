import { RULES } from '@/lib/rules';
export const metadata = { title: 'Rules, Ekagrata Study Room' };
export default function Page() {
  return <><div className="stack"><h1><span lang="mr">नियम व अटी</span></h1><p className="lead">Rules of the study room</p></div>
    <ol className="rules">{RULES.map(([mr, en]) => <li key={en}><b lang="mr">{mr}</b><span>{en}</span></li>)}</ol>
    <p className="note"><b lang="mr">नियमांचे उल्लंघन केल्यास व्यवस्थापन योग्य ती कारवाई करू शकते.</b><br />The team may take action when rules are broken.</p></>;
}
