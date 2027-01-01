// The real website, sign-in, server functions, database and security rules, on the Firebase emulators.
import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
const P = 'demo-ekagrata', app = initializeApp({ projectId: P }), db = getFirestore(app);
const ADMIN = '9800000001', STUDENT = '9800000002';
test.beforeAll(async () => {
  execFileSync('npm', ['run', 'seed'], { cwd: path.join(process.cwd(), '..'), env: { ...process.env, GOOGLE_CLOUD_PROJECT: P }, stdio: 'inherit' });
  // Open all day, so the test does not depend on when it runs.
  await db.doc('settings/current').update({ openMinute: 0, closeMinute: 1440, flexiblePassCap: 5 });
  const u = await getAuth(app).createUser({ phoneNumber: `+91${ADMIN}` }); await getAuth(app).setCustomUserClaims(u.uid, { admin: true });
});
async function signIn(page: Page, phone: string) {
  await page.getByLabel('Mobile number').fill(phone); await page.getByRole('button', { name: 'Text me a code' }).click();
  await page.getByLabel('Code from the text message').waitFor();
  const { verificationCodes } = await (await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${P}/verificationCodes`)).json();
  await page.getByLabel('Code from the text message').fill(verificationCodes.findLast((c: { phoneNumber: string }) => c.phoneNumber === `+91${phone}`).code);
  await page.getByRole('button', { name: 'Sign in' }).click();
}
test('a student joins, is approved, pays cash, takes a seat and checks out', async ({ browser }) => {
  const student = await (await browser.newContext()).newPage(), admin = await (await browser.newContext()).newPage();
  for (const [n, p] of [['student', student], ['admin', admin]] as const) { p.on('pageerror', (e) => console.log(n, 'page error', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(n, m.text())); }
  await student.goto('/'); await signIn(student, STUDENT);
  await student.getByLabel('Your full name').fill('Mira Test'); await student.getByRole('button', { name: 'Ask to join' }).click();
  await expect(student.getByText('The study room still needs to approve your account.', { exact: false })).toBeVisible();
  await expect(student.locator('.seat')).toHaveCount(150);

  await admin.goto('/admin'); await signIn(admin, ADMIN);
  await admin.getByRole('button', { name: 'Approve' }).click(); await expect(admin.getByText('Mira Test is approved.')).toBeVisible();
  await expect(student.getByText('The study room still needs to approve your account.', { exact: false })).toBeHidden();

  const { qrToken } = (await db.doc('seats/005').get()).data()!;
  await student.goto(`/s/005?t=${qrToken}`); await expect(student.getByText('You need an active plan, a day pass or points for this.')).toBeVisible();
  await admin.getByRole('link', { name: 'Students' }).click(); await admin.getByRole('button', { name: 'Mira Test' }).click();
  await admin.getByLabel('Receipt number or note').fill('R1'); await admin.getByRole('button', { name: 'Record payment' }).click(); await expect(admin.getByText('₹1,000 recorded for Mira Test.')).toBeVisible();

  await student.reload(); await student.getByRole('button', { name: 'Take seat 005' }).click();
  await expect(student.getByRole('region', { name: 'Your current seat' })).toContainText('Seat 005');
  await admin.getByRole('button', { name: 'Close', exact: true }).click(); await admin.getByRole('link', { name: 'Today' }).click(); await expect(admin.getByRole('cell', { name: 'Mira Test' })).toBeVisible();
  await student.getByRole('button', { name: 'Check out' }).click(); await expect(student.getByText('You have checked out of seat 005.')).toBeVisible();
  await expect(admin.getByRole('cell', { name: 'Mira Test' })).toBeHidden();
  await student.getByRole('link', { name: 'Plan and points' }).click(); await expect(student.getByText('Your last visits')).toBeVisible();
  await admin.getByRole('link', { name: 'Money' }).click(); await expect(admin.getByRole('heading', { name: '₹1,000 received' })).toBeVisible();
});
