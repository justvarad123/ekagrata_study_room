/**
 * Facts about the study room shown on the public pages. Fill in every empty value before opening:
 * `npm run check:production` refuses to pass until you do, because Razorpay and students rely on them.
 */
export const BUSINESS = {
  name: 'Ekagrata Study Room',
  /** The legal name on your PAN or business registration. */
  legalName: '',
  address: '',
  phone: '',
  email: '',
  /** One sentence or more each, in plain words. */
  refundMonthly: '',
  refundPoints: '',
  /** How long an approved refund takes, such as "5 to 7 working days". */
  refundTime: '',
  /** Your rule for students under 18, such as needing a parent's written consent. */
  under18: '',
  /** When the policies last changed, such as "1 January 2027". */
  updated: '',
};
export const missingFacts = () => Object.entries(BUSINESS).filter(([, v]) => !v.trim()).map(([k]) => k);
export const fact = (k: keyof typeof BUSINESS) => BUSINESS[k] || 'To be added before opening.';
