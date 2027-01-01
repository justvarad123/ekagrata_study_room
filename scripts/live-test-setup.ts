/** Settings for the test that runs the real website and server on the Firebase emulators. */
import { writeFileSync } from 'node:fs';
writeFileSync('functions/lib/.env.demo-ekagrata', 'ENFORCE_APP_CHECK=false\n');
