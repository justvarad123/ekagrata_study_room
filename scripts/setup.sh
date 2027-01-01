#!/usr/bin/env bash
# One-time setup of a Firebase project. Safe to run again.  Usage: ./scripts/setup.sh PROJECT_ID
set -euo pipefail
P=${1:?Give the Firebase project ID}; R=asia-south1
echo "Turning on Google services for $P"
gcloud services enable firestore.googleapis.com cloudfunctions.googleapis.com run.googleapis.com cloudbuild.googleapis.com artifactregistry.googleapis.com \
  cloudtasks.googleapis.com cloudscheduler.googleapis.com secretmanager.googleapis.com eventarc.googleapis.com identitytoolkit.googleapis.com fcm.googleapis.com --project "$P"
gcloud firestore databases describe --database='(default)' --project "$P" >/dev/null 2>&1 || gcloud firestore databases create --location="$R" --project "$P"
gcloud artifacts repositories describe web --location="$R" --project "$P" >/dev/null 2>&1 || gcloud artifacts repositories create web --repository-format=docker --location="$R" --project "$P"
gcloud firestore backups schedules list --database='(default)' --project "$P" --format='value(name)' | grep -q . || gcloud firestore backups schedules create --database='(default)' --recurrence=daily --retention=7d --project "$P"
for S in RAZORPAY_KEY_SECRET RAZORPAY_WEBHOOK_SECRET; do
  gcloud secrets describe "$S" --project "$P" >/dev/null 2>&1 && continue
  read -rsp "Paste $S (it stays hidden): " V; echo
  printf %s "$V" | gcloud secrets create "$S" --data-file=- --replication-policy=user-managed --locations="$R" --project "$P"
done
[ -f "functions/.env.$P" ] || cp functions/.env.example "functions/.env.$P"
[ -f web/.env.production ] || cp web/.env.example web/.env.production
echo "Done. Now fill in functions/.env.$P and web/.env.production, then run ./scripts/deploy.sh $P"
