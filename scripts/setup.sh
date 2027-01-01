#!/usr/bin/env bash
# One-time setup of a Firebase project. Safe to run again.  Usage: ./scripts/setup.sh PROJECT_ID
set -euo pipefail
cd "$(dirname "$0")/.."
P=${1:?Give the Firebase project ID}; R=asia-south1
if [ "$(gcloud billing projects describe "$P" --format='value(billingEnabled)')" != True ]; then
  echo "Billing is off for $P. Move it to the Blaze plan first: https://console.firebase.google.com/project/$P/usage/details"; exit 1
fi
echo "Turning on Google services for $P (a few minutes)"
gcloud services enable firestore.googleapis.com cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  cloudtasks.googleapis.com cloudscheduler.googleapis.com eventarc.googleapis.com identitytoolkit.googleapis.com fcm.googleapis.com --project "$P"
L=$(gcloud firestore databases list --project "$P" --filter="name~/databases/\(default\)$" --format='value(locationId)')
if [ -z "$L" ]; then gcloud firestore databases create --location="$R" --project "$P"
elif [ "$L" != "$R" ]; then echo "Note: this project's database is in $L, not Mumbai ($R). It works, but is slower."; fi
gcloud artifacts repositories describe web --location="$R" --project "$P" >/dev/null 2>&1 || gcloud artifacts repositories create web --repository-format=docker --location="$R" --project "$P"
gcloud firestore backups schedules list --database='(default)' --project "$P" --format='value(name)' | grep -q . || gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=7d --project "$P"
npm ci
npx firebase apps:sdkconfig WEB --project "$P" --json | npx tsx scripts/write-web-env.ts
[ -f "functions/.env.$P" ] || cp functions/.env.example "functions/.env.$P"
echo "Setup is done. Next: ./scripts/deploy.sh $P"
