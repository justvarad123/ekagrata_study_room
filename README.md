# Ekagrata Study Room

Seat management for a 150-seat study room. Reserved students lend their seat while they are away, flexible students take it by scanning a QR code, and lenders earn points off next month's fee.

| Folder | What it holds |
| --- | --- |
| `core/` | All rules: seats, points, prices, payments. No Firebase code, so the same rules run on the server, in tests and in the demo |
| `server/` | The only code that writes to the database. Runs on Netlify's free plan |
| `web/` | Next.js website for students and admins, as plain files on Firebase Hosting |

## Try it without any accounts

```bash
npm install
npm run dev:demo -w web      # http://localhost:3000, with invented people
npm run build:demo -w web    # the same demo as one file, web/demo/dist/index.html
```

## Tests

```bash
npm test                     # rules, in memory
npm run test:emulator        # the same tests and the security rules on the Firestore emulator (needs Java 25)
npm run e2e -w web           # the screens, in a browser
npm run test:live            # real website, server, sign-in, database and rules on the Firebase emulators (needs Java 25)
```

GitHub Actions runs all of them on every push.

Going live: [docs/runbook.md](docs/runbook.md). Design decisions: [build plan](docs/superpowers/plans/2026-12-29-study-room-seat-management.md).
