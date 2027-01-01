/** Settings for the test that runs the real website and server on the Firebase emulators. */
import { writeFileSync } from 'node:fs';
writeFileSync('functions/lib/.env.demo-ekagrata', 'RAZORPAY_KEY_ID=rzp_test_x\n');
writeFileSync('functions/lib/.secret.local', 'RAZORPAY_KEY_SECRET=x\nRAZORPAY_WEBHOOK_SECRET=whsec\n');
