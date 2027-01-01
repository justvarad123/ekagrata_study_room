#!/usr/bin/env bash
# Tests, then puts the website and database rules live on Firebase's free plan.
# Usage: ./scripts/deploy.sh PROJECT_ID https://YOUR-SERVER.netlify.app
set -euo pipefail
cd "$(dirname "$0")/.."
P=${1:?Give the Firebase project ID}; SERVER=${2:-}
npm ci
npx firebase apps:sdkconfig WEB --project "$P" --json | npx tsx scripts/write-web-env.ts "$SERVER"
npm run check:production -- "$P"
API=$(grep '^NEXT_PUBLIC_API_URL=' web/.env.production | cut -d= -f2-)
STATUS=$(curl -s -o /dev/null -w '%{http_code}' -X POST "$API" || true)
if [ "$STATUS" != 401 ]; then echo "The server at $API did not answer as expected (got $STATUS, wanted 401). Check that it is deployed on Netlify and that FIREBASE_SERVICE_ACCOUNT is set."; exit 1; fi
npm test
rm -rf web/out && npm run build -w web
npx firebase deploy --only firestore,hosting --project "$P"
echo; echo "Live at https://$P.web.app"
