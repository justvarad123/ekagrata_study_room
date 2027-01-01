import { BUSINESS, fact } from '@/lib/business';
export const metadata = { title: 'Privacy, Ekagrata Study Room' };
export default function Page() {
  return <><h1>Privacy</h1><p className="lead">What {BUSINESS.name} keeps about you, and why.{fact('updated') && ` Last changed: ${fact('updated')}.`}</p>
    <h2>What we keep</h2><ul><li>Your name, mobile number and Google email address, to run your account. We never see your Google password.</li><li>Your seats, visit times, plan, points and payment records.</li><li>If you turn on reminders, an address that lets us message your phone.</li></ul>
    <p>You pay at the study room, so the app never asks for card, UPI or bank details.</p>
    <h2>Who can see it</h2><ul><li>The study room team sees your name, number, email, visits and payments.</li><li>Other students see only whether a seat is free, never who is using it.</li><li>Google Firebase stores the data and handles sign-in. Netlify runs the server that checks each request. We do not sell your data.</li></ul>
    <h2>Your choices</h2><p>Ask us to see, correct or delete your data. We may have to keep payment records for tax. {fact('email') ? `Email: ${fact('email')}` : 'Call us, or speak to the team at the study room desk.'}</p>
    {fact('under18') && <><h2>Under 18</h2><p>{fact('under18')}</p></>}</>;
}
