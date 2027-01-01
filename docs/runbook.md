# Runbook

## Go live

The project is `ekagrata-study-room`. Run the commands in [Google Cloud Shell](https://shell.cloud.google.com), signed in with the account that owns it. Nothing has to be installed on your computer.

1. **Billing:** move the project to the Blaze plan in the [Firebase console](https://console.firebase.google.com/project/ekagrata-study-room/usage/details) and set a budget alert.
2. **Sign-in:** open Authentication and choose Get started. Under Sign-in method, turn on Phone. Under Settings > SMS region policy, allow only India.
3. **Setup:**
   ```bash
   git clone https://github.com/justvarad123/ekagrata_study_room && cd ekagrata_study_room
   ./scripts/setup.sh ekagrata-study-room
   ```
   It creates the database in Mumbai, turns on daily backups and writes `web/.env.production`.
4. **Deploy:** `./scripts/deploy.sh ekagrata-study-room`. It runs the tests first and ends with the website's address.
5. **Authorised domain:** add that address, without `https://`, under Authentication > Settings > Authorised domains. Sign-in fails without it.
6. **First admin:** sign in on the website once, run `GOOGLE_CLOUD_PROJECT=ekagrata-study-room npm run make-admin -- +91XXXXXXXXXX`, then sign out and in again.
7. **Admin > Money:** set the opening hours and how many flexible months to sell. It starts at 0.
8. **Public pages:** fill in `web/src/lib/business.ts`, then deploy again.

To put a later change live, run `git pull` and step 4 again. If you change prices in the app, also change the defaults in `core/src/points.ts`, which the public price page shows.

Optional, later:

- **Phone reminders:** in Project settings > Cloud Messaging > Web Push certificates, generate a key pair. Put the key in `web/.env.production` as `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and deploy again.
- **App Check:** register the site with reCAPTCHA Enterprise in Firebase App Check and set `NEXT_PUBLIC_APP_CHECK_KEY`. When the App Check page shows verified requests, set `ENFORCE_APP_CHECK=true` in `functions/.env.ekagrata-study-room` and deploy again.
- **Monitoring:** in Google Cloud > Monitoring, add an uptime check on `/contact` and an alert on Cloud Functions errors.

If a `firebase` command asks you to sign in, run `npx firebase login --no-localhost`. If `gcloud builds submit` is refused, give the project's Compute Engine service account the Cloud Build Service Account role.

## Before opening to students

- [ ] With real phones: reserve, lend, scan, overstay, check out, earn, and record a renewal with the discount.
- [ ] Decide the refund policy, and parental consent if any student is under 18.
- [ ] Trial 10 seats for a week. Each day, compare Admin > Money with the cash and UPI you received.
- [ ] Print the other QR codes from Admin > Seats. Codes contain the website's address, so print them from the final address.

## Everyday jobs

| Problem | What to do |
| --- | --- |
| Someone claimed a seat without sitting there | Admin > Seats > the seat > End visit. If its code was photographed, choose Replace QR code and print the new one |
| An owner needs their seat back early | Admin > Seats > the seat > Cancel, beside the lent time. This also ends the visit |
| A student pays | Admin > Students > the student > Record payment. Collect the amount shown, then save |
| Payment recorded by mistake, or a refund | Return the money. Take points back under Change points. Plan dates cannot be shortened in the app yet |
| New admin | Step 6 above |
| Restore a backup | See below |

Points and balances must only change through the app. Editing them in the Firebase console breaks the ledger.

## Restore a backup

Not tested yet. Rehearse it once on staging before opening.

1. Close the room in the app, or stop the site, so nobody writes during the change.
2. Restore into a new database: `gcloud firestore databases restore --source-backup=BACKUP --destination-database=restored --project PROJECT`. Find `BACKUP` with `gcloud firestore backups list`.
3. In `firebase.json`, add `"database": "restored"` inside `firestore`. Put `FIRESTORE_DATABASE_ID=restored` in `functions/.env.PROJECT` and `NEXT_PUBLIC_FIRESTORE_DATABASE_ID=restored` in `web/.env.production`.
4. Run `./scripts/deploy.sh PROJECT_ID`.
5. Record again any payments taken since the backup.
