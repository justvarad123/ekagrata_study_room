# Runbook

Everything runs on free plans, with no card: the website, database and sign-in on Firebase (project `ekagrata-study-room`), and the server on Netlify.

## Go live

1. **Google sign-in:** in the [Firebase console](https://console.firebase.google.com/project/ekagrata-study-room/authentication), open Authentication, choose Get started, then Sign-in method > Google > Enable. Pick your support email and save.
2. **Database:** open [Firestore](https://console.firebase.google.com/project/ekagrata-study-room/firestore) and choose Create database. Standard edition, location `asia-south1 (Mumbai)`, production mode. The location cannot be changed later.
3. **Server key:** open Project settings > Service accounts > Generate new private key. This file gives full access to the database. Never put it in GitHub, a chat or an email. You need it only for the next step.
4. **Server:** in [Netlify](https://app.netlify.com), choose Add new project > Import an existing project > GitHub > `ekagrata_study_room`. Leave the package directory empty and keep the other settings it finds. Before deploying, add two environment variables:
   - `FIREBASE_SERVICE_ACCOUNT`: everything inside the key file, pasted as it is. Mark it as secret.
   - `ADMIN_EMAILS`: the Google addresses of the admins, separated by commas.

   Deploy, and note the site's address, such as `https://something.netlify.app`. Then delete the key file from your computer.
5. **Website:** in [Google Cloud Shell](https://shell.cloud.google.com):
   ```bash
   git clone https://github.com/justvarad123/ekagrata_study_room && cd ekagrata_study_room
   ./scripts/deploy.sh ekagrata-study-room https://something.netlify.app
   ```
   If it asks you to sign in, run `npx firebase login --no-localhost` and start it again.
6. **First sign-in:** open https://ekagrata-study-room.web.app and sign in with an admin address. This creates the 150 seats. Students see "Not open yet" until then.
7. **Admin > Money:** set the opening hours and how many flexible months to sell. It starts at 0.
8. **Public pages:** fill in `web/src/lib/business.ts` and repeat step 5.

Later changes: the server updates by itself when `main` changes on GitHub. For the website, run `git pull` and step 5 again. If you change prices in the app, also change the defaults in `core/src/points.ts`, which the public price page shows.

**Phone reminders (optional):** in Project settings > Cloud Messaging > Web Push certificates, generate a key pair. Put the key in `web/.env.production` as `NEXT_PUBLIC_FIREBASE_VAPID_KEY` and repeat step 5.

## Free limits to watch

| Limit | What happens when it is passed | How the app saves it |
| --- | --- | --- |
| Firestore: 50,000 reads and 20,000 writes a day | The app stops working until the next day | The seat map is one record, screens share listeners, and phones stop listening when the page is hidden |
| Netlify: 300 credits a month, shared by all sites on the same account. Each live server update uses 15 | The server stops until the next month | It only redeploys when server files change |
| Firebase Hosting: 360 MB of downloads a day | The website stops until the next day | Files are kept on the phone after the first visit |

Check Firestore > Usage and Netlify > Usage once a week in the first month. If the room outgrows a limit, moving Firebase to the Blaze plan keeps the same data.

## Before opening to students

- [ ] Download a backup once a week from Admin > Money. There are no automatic backups on the free plan.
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
| New admin | Add their address to `ADMIN_EMAILS` in Netlify, redeploy the server, and ask them to sign out and in |
| Restore a backup | See below |

Points and balances must only change through the app. Editing them in the Firebase console breaks the ledger.

## Restore a backup

A backup holds settings, seats, students, plans, points and payments, plus seats lent or in use at that moment. It leaves out finished visits, each point's history and the admin log. Rehearse this once before opening.

1. Create a new Firebase project and repeat go-live steps 1 to 3 there. The restore only works in an empty database, so it can never overwrite live data.
2. In the repo: `FIREBASE_SERVICE_ACCOUNT="$(cat key.json)" npm run restore -- ekagrata-backup-DATE.json`
3. Change `FIREBASE_SERVICE_ACCOUNT` in Netlify to the new project's key, then deploy the website to the new project.
4. Students sign in again. Their accounts are tied to the old project, so first move them with `npx firebase auth:export` and `auth:import`, which keep each person's ID.
5. Print new QR codes if the website's address changed.
