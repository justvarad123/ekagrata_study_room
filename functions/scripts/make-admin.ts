/** Usage: npm run make-admin -- +919812345678 (the person must have signed in once). */
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
const phone = process.argv[2];
if (!phone) throw new Error('Give a phone number, such as +919812345678');
const auth = getAuth(initializeApp({ credential: applicationDefault() }));
const user = await auth.getUserByPhoneNumber(phone);
await auth.setCustomUserClaims(user.uid, { ...user.customClaims, admin: true });
console.log(`${phone} is now an admin. They need to sign out and in again.`);
