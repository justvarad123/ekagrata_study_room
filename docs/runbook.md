# Runbook

## Go live

Do this once for a test copy (Razorpay test mode), then again in a second project for the real site. You can run every command in [Google Cloud Shell](https://shell.cloud.google.com), with nothing installed on your computer.

1. **Firebase project:** create it at https://console.firebase.google.com, move it to the Blaze plan, and set a budget alert.
2. **Sign-in:** Authentication > Sign-in method > turn on Phone. Then Settings > SMS region policy > allow only India.
3. **Web app:** Project settings > Your apps > add a web app, and keep the values it shows. Under Cloud Messaging > Web Push certificates, generate a key pair.
4. **Razorpay:** copy the key ID and key secret (test mode first). Make up a long random webhook secret.
5. **In Cloud Shell:**
   ```bash
   git clone https://github.com/justvarad123/ekagrata_study_room && cd ekagrata_study_room
   npx firebase login --no-localhost
   ./scripts/setup.sh PROJECT_ID
   ```
   It asks for the two Razorpay secrets and keeps them in Google Secret Manager.
6. **Fill in** `web/.env.production` and `functions/.env.PROJECT_ID`. Git ignores both files.
7. **Business details:** fill in `web/src/lib/business.ts`. The deploy refuses a live Razorpay key until it is complete.
8. **Deploy:** `./scripts/deploy.sh PROJECT_ID`. It runs the tests first and ends with the website and webhook addresses.
9. **Authorised domain:** add the website's address under Firebase Authentication > Settings > Authorised domains. Sign-in fails without it.
10. **Razorpay webhook:** add the webhook address in the Razorpay dashboard, with the same webhook secret and the event `order.paid`. Without it, payments are taken but plans never start.
11. **First admin:** sign in on the website once, run `GOOGLE_CLOUD_PROJECT=PROJECT_ID npm run make-admin -- +91XXXXXXXXXX`, then sign out and in again.
12. **Admin > Money:** set the opening hours and how many flexible months to sell. It starts at 0.
13. **Alerts:** in Google Cloud > Monitoring, add an uptime check on `/contact` and an alert on Cloud Functions errors.

To put a later change live, run `git pull` and step 8 again. If you change prices in the app, also change the defaults in `core/src/points.ts`, which the public price page shows.

**App Check (after opening):** register the site with reCAPTCHA Enterprise in Firebase App Check and set `NEXT_PUBLIC_APP_CHECK_KEY`. When the App Check page shows verified requests, set `ENFORCE_APP_CHECK=true` and deploy again.

If `gcloud builds submit` is refused, give the project's Compute Engine service account the Cloud Build Service Account role.

## Before opening to students

- [ ] On staging, with a real phone and Razorpay test mode: reserve, lend, scan, overstay, check out, earn, renew with the discount.
- [ ] Decide the refund policy, and parental consent if any student is under 18.
- [ ] Trial 10 seats for a week. Each day, compare Admin > Money with the Razorpay dashboard.
- [ ] Print the other QR codes from Admin > Seats. Codes contain the website's address, so print them from the final address.

## Everyday jobs

| Problem | What to do |
| --- | --- |
| Someone claimed a seat without sitting there | Admin > Seats > the seat > End visit. If its code was photographed, choose Replace QR code and print the new one |
| An owner needs their seat back early | Admin > Seats > the seat > Cancel, beside the lent time. This also ends the visit |
| Payment taken but the plan did not start | Check the webhook in the Razorpay dashboard and resend it. Resending is safe: each payment counts once |
| Refund | Refund in the Razorpay dashboard. Then take back any points under Admin > Students. Plan dates cannot be shortened in the app yet |
| "Payments to check" on Admin > Today | Each line says what happened. Compare it with Razorpay, then choose Done |
| New admin | Step 11 above |
| Restore a backup | See below |

Points and balances must only change through the app. Editing them in the Firebase console breaks the ledger.

## Restore a backup

Not tested yet. Rehearse it once on staging before opening.

1. Close the room in the app, or stop the site, so nobody writes during the change.
2. Restore into a new database: `gcloud firestore databases restore --source-backup=BACKUP --destination-database=restored --project PROJECT`. Find `BACKUP` with `gcloud firestore backups list`.
3. Use the files from go-live step 6. In `firebase.json`, add `"database": "restored"` inside `firestore`. Put `FIRESTORE_DATABASE_ID=restored` in `functions/.env.PROJECT` and `NEXT_PUBLIC_FIRESTORE_DATABASE_ID=restored` in `web/.env.production`.
4. Run `./scripts/deploy.sh PROJECT_ID`.
5. Compare payments since the backup with Razorpay, and resend their webhooks from the Razorpay dashboard.
