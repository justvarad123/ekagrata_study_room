# Runbook

## Set up a project (do this once for staging, then again for production)

1. **Firebase:** create a project, move it to the Blaze plan and set a budget alert. Create a Firestore database in `asia-south1`.
2. **Sign-in:** under Authentication, turn on Phone. Under Settings > SMS region policy, allow only India. Add your website's address under Authorised domains.
3. **Website keys:** add a web app in Project settings. Copy `web/.env.example` to `web/.env.production` and fill it in.
4. **Razorpay:** start with test mode keys. Set them for the server:
   ```bash
   npx firebase login
   npx firebase functions:secrets:set RAZORPAY_KEY_SECRET --project PROJECT
   npx firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET --project PROJECT
   npm run build -w functions
   npx firebase deploy --only firestore,functions --project PROJECT
   ```
   The deploy asks for `RAZORPAY_KEY_ID`.
5. **Razorpay webhook:** in the Razorpay dashboard, add the address of the `razorpayWebhook` function shown after the deploy. Use the same webhook secret and choose the event `order.paid`. Without this, payments are taken but plans never start.
6. **Seats:** `gcloud auth application-default login`, then `GOOGLE_CLOUD_PROJECT=PROJECT npm run seed`.
7. **Website:**
   ```bash
   gcloud artifacts repositories create web --repository-format=docker --location=asia-south1 --project PROJECT
   gcloud builds submit --project PROJECT
   gcloud run deploy web --image asia-south1-docker.pkg.dev/PROJECT/web/site:BUILD_ID --region asia-south1 --allow-unauthenticated --project PROJECT
   ```
8. **First admin:** sign in to the site once, then run `GOOGLE_CLOUD_PROJECT=PROJECT npm run make-admin -- +91XXXXXXXXXX`. Sign out and in again.
9. In Admin > Money, set opening hours and how many flexible months you will sell. It starts at 0, which sells none.
10. Turn on daily backups: `gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=7d --project PROJECT`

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
| Refund | Refund in the Razorpay dashboard. Then take back points under Admin > Students. Plan dates cannot be shortened in the app yet |
| New admin | Step 8 above |
| Restore a backup | `gcloud firestore databases restore` into a new database, check it, then switch over. Never restore over live data |

Points and balances must only change through the app. Editing them in the Firebase console breaks the ledger.
