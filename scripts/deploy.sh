#!/usr/bin/env bash
# Tests, then puts the server, database rules and website live.  Usage: ./scripts/deploy.sh PROJECT_ID
set -euo pipefail
cd "$(dirname "$0")/.."
P=${1:?Give the Firebase project ID}; R=asia-south1; IMAGE="$R-docker.pkg.dev/$P/web/site:$(git rev-parse --short HEAD)-$(date +%s)"
npm ci
npm run check:production -- "$P"
npm test
npm run build -w functions
npx firebase deploy --only firestore,functions --project "$P"
GOOGLE_CLOUD_PROJECT="$P" npm run seed
gcloud builds submit --config cloudbuild.yaml --substitutions="_IMAGE=$IMAGE" --project "$P"
gcloud run deploy web --image "$IMAGE" --region "$R" --allow-unauthenticated --max-instances 5 --project "$P"
echo; echo "Website:  $(gcloud run services describe web --region "$R" --project "$P" --format='value(status.url)')"
echo "If this is the first deploy, add that address in Firebase > Authentication > Settings > Authorised domains."
