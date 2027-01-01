/**
 * Facts about the study room shown on the public pages. Fill in every empty value before opening.
 * The deploy script lists any that are still empty.
 */
export const BUSINESS = {
  name: 'Ekagrata Study Room',
  /** The legal name on your business registration. */
  legalName: 'Ram Chavan and Varad Edke',
  address: '1st and 3rd floor, City Heights Building, Paithan Gate-Nirala Bazar Rd, opposite Adchitre Netralay, Jijamata Colony, Paithan Gate, Sanmitra Colony, Nirala Bazar, Chhatrapati Sambhajinagar, Maharashtra 431001',
  phone: '93590 32001 (Ram Chavan), 83298 63893 (Varad Edke)',
  email: '',
  /** Your refund rule for monthly plans and unused points, in plain words. */
  refunds: '',
  /** Your rule for students under 18, such as needing a parent's written consent. */
  under18: '',
  /** When the policies last changed, such as "1 January 2027". */
  updated: '',
};
/** The numbers to call, as printed on the study room banner. */
export const PHONES = [{ name: 'Ram Chavan', shown: '93590 32001', tel: '+919359032001' }, { name: 'Varad Edke', shown: '83298 63893', tel: '+918329863893' }];
export const MAP_LINK = 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent('City Heights, Paithan Gate, Nirala Bazar, Chhatrapati Sambhajinagar 431001');
export const missingFacts = () => Object.entries(BUSINESS).filter(([, v]) => !v.trim()).map(([k]) => k);
/** The fact, or nothing while it is empty. Pages leave the line out instead of showing unfinished wording. */
export const fact = (k: keyof typeof BUSINESS) => BUSINESS[k].trim() || null;
