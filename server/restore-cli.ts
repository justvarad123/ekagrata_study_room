/** Usage: FIREBASE_SERVICE_ACCOUNT="$(cat key.json)" npm run restore -- backup.json   (only into an empty database) */
import { readFileSync } from 'node:fs';
import { connect } from './src/firebase';
import { restoreBackup } from './src/restore';
console.log(`Restored ${await restoreBackup(connect().store, JSON.parse(readFileSync(process.argv[2]!, 'utf8')))} records.`);
