# Runbook

## Set up a project (do this once for staging, then again for production)

1. **Firebase:** create a project, move it to the Blaze plan and set a budget alert. Create a Firestore database in `asia-south1`.
2. **Sign-in:** under Authentication, turn on Phone. Under Settings > SMS region policy, allow only India.
3. **Website keys:** add a web app in Project settings. Copy `web/.env.example` to `web/.env.production` and fill it in.
4. **Razorpay:** start with test mode keys. Set them for the server:
   ```bash
   npx firebase login
   npx firebase functions:secrets:set RAZORPAY_KEY_SECRET --project PROJECT
   npx firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --project PROJECT
   npm run build -w functions
   npx firebase deploy --only firestore,functions --project PROJECT
   ```
   Before the deploy, put `RAZORPAY_KEY_ID=your key ID` in `functions/.env.PROJECT`.
5. **Razorpay webhook:** in the Razorpay dashboard, add the address of the `razorpayWebhook` function shown after the deploy. Use the same webhook secret and choose the event `order.paid`. Without this, payments are taken but plans never start.
6. **Seats:** `gcloud auth application-default login`, then `GOOGLE_CLOUD_PROJECT=PROJECT npm run seed`.
7. **Website:**
   ```bash
   gcloud artifacts repositories create web --repository-format=docker --location=asia-south1 --project PROJECT
   gcloud builds submit --project PROJECT
   gcloud run deploy web --image asia-south1-docker.pkg.dev/PROJECT/web/site:BUILD_ID --region asia-south1 --allow-unauthenticated --project PROJECT
   ```
8. Add the Cloud Run address under Authorised domains in Firebase Authentication. If step 6 complains about a quota project, run `gcloud auth application-default set-quota-project PROJECT`.
9. **First admin:** sign in to the site once, then run `GOOGLE_CLOUD_PROJECT=PROJECT npm run make-admin -- +91XXXXXXXXXX`. Sign out and in again.
10. In Admin > Money, set opening hours and how many flexible months you will sell. It starts at 0, which sells none.
11. Turn on daily backups: `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=7d --project PROJECT`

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
| New admin | Step 9 above |
| Restore a backup | See below |

Points and balances must only change through the app. Editing them in the Firebase console breaks the ledger.

## Restore a backup

Not tested yet. Rehearse it once on staging before opening.

1. Close the room in the app, or stop the site, so nobody writes during the change.
2. Restore into a new database: `gcloud firestore databases restore --source-backup=BACKUP --destination-database=restored --project PROJECT`. Find `BACKUP` with `gcloud firestore backups list`.
3. In `firebase.json`, add `"database": "restored"` inside `firestore`. Put `FIRESTORE_DATABASE_ID=restored` in `functions/.env.PROJECT` and `NEXT_PUBLIC_FIRESTORE_DATABASE_ID=restored` in `web/.env.production`.
4. Run `npm run build -w functions`, deploy Firestore and functions, then repeat step 7 of the setup for the website.
5. Compare payments since the backup with Razorpay, and resend their webhooks from the Razorpay dashboard.
