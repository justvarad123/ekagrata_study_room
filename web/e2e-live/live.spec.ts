// The real website, server, sign-in, database and security rules, on the Firebase emulators.
import { expect, test, type Page } from '@playwright/test';
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
const db = getFirestore(initializeApp({ projectId: 'demo-ekagrata' }));
async function signIn(page: Page, email: string) {
  await page.evaluate((e) => localStorage.setItem('testEmail', e), email); await page.getByRole('button', { name: 'Continue with Google' }).click();
}
test('an admin sets up the room, and a student joins, pays, takes a seat and checks out', async ({ browser }) => {
  const student = await (await browser.newContext()).newPage(), admin = await (await browser.newContext()).newPage();
  for (const [n, p] of [['student', student], ['admin', admin]] as const) { p.on('pageerror', (e) => console.log(n, 'page error', e.message)); p.on('console', (m) => m.type() === 'error' && console.log(n, m.text())); }
  await student.goto('/'); await signIn(student, 'mira@example.com'); await expect(student.getByRole('heading', { name: 'Not open yet' })).toBeVisible();

  await admin.goto('/admin'); await signIn(admin, 'owner@example.com'); await expect(admin.getByRole('heading', { name: 'Nothing needs you right now' })).toBeVisible();
  // Open all day, so the test does not depend on when it runs.
  await admin.getByRole('link', { name: 'Money' }).click(); await admin.getByLabel('Opens').selectOption('0'); await admin.getByLabel('Closes').selectOption('1440'); await admin.getByLabel('Most flexible months to sell').fill('5');
  await admin.getByRole('button', { name: 'Save prices and hours' }).click(); await expect(admin.getByText('Prices and hours are saved.')).toBeVisible();

  await student.getByLabel('Your full name').fill('Mira Test'); await student.getByLabel('Mobile number').fill('9812345678'); await student.getByRole('button', { name: 'Ask to join' }).click();
  await expect(student.getByText('The study room still needs to approve your account.', { exact: false })).toBeVisible(); await expect(student.locator('.seat')).toHaveCount(150);
  await admin.getByRole('link', { name: 'Today' }).click(); await admin.getByRole('button', { name: 'Approve' }).click(); await expect(admin.getByText('Mira Test is approved.')).toBeVisible();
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
  const [file] = await Promise.all([admin.waitForEvent('download'), admin.getByRole('button', { name: 'Download a backup' }).click()]); expect(file.suggestedFilename()).toMatch(/^ekagrata-backup-.*\.json$/);
});
