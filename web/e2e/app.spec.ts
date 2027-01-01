import { expect, test, type Page } from '@playwright/test';
const be = (p: Page, id: 'bela' | 'dev' | 'asha' | 'owner') => p.getByLabel('Demo. You are').selectOption(id);
const seat = (p: Page, id: string) => p.getByRole('button', { name: new RegExp(`^Seat ${id},`) });
const scan = async (p: Page, id: string) => { await p.getByRole('link', { name: 'Seats', exact: true }).click(); await seat(p, id).click(); await p.getByRole('link', { name: 'Scan the code (demo)' }).click(); };
test.beforeEach(async ({ page }) => {
  const errors: string[] = []; page.on('pageerror', (e) => errors.push(e.message)); (page as any).errors = errors;
  await page.goto('/'); await expect(page.getByRole('heading', { level: 1 })).toContainText('you can take now');
});
test.afterEach(({ page }) => { expect((page as any).errors).toEqual([]); });

test('the map shows all 150 seats and can be searched and filtered', async ({ page }) => {
  await expect(page.locator('.seat')).toHaveCount(150);
  await expect(page.getByRole('heading', { name: '3 seats you can take now' })).toBeVisible();
  await page.getByLabel('Find a seat by number').fill('42');
  await expect(page.locator('.seat:not([data-faded])')).toHaveText(['042']);
  await page.getByLabel('Find a seat by number').fill('');
  await page.getByRole('button', { name: /^Free/ }).click();
  await expect(page.locator('.seat:not([data-faded])')).toHaveCount(3);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
test('a flexible student takes a seat, sees the countdown and checks out', async ({ page }) => {
  await scan(page, '118');
  await expect(page.getByText('Covered by your monthly plan.')).toBeVisible();
  await page.getByRole('button', { name: 'Take seat 118' }).click();
  await expect(page.getByRole('region', { name: 'Your current seat' })).toContainText('Seat 118');
  await expect(page.getByRole('timer')).toContainText('until 8:00 PM');
  await expect(seat(page, '118')).toHaveAccessibleName(/In use/);
  await page.getByRole('button', { name: 'Check out' }).click();
  await expect(seat(page, '118')).toHaveAccessibleName(/Free/);
});
test('an hourly student sees the price first and gets unused time back', async ({ page }) => {
  await be(page, 'dev'); await scan(page, '131');
  await expect(page.getByText(/Costs 50 points/)).toBeVisible();
  await page.getByRole('radio', { name: '2 hr', exact: true }).check();
  await expect(page.getByText(/Costs 100 points/)).toBeVisible();
  await page.getByRole('button', { name: 'Take seat 131' }).click();
  await page.getByRole('button', { name: 'Skip 30 min' }).click();
  await page.getByRole('button', { name: 'Check out' }).click();
  await page.getByRole('link', { name: 'Plan and points' }).click();
  await expect(page.getByText(/^(590|615) points$/)).toBeVisible();
});
test('a reserved student lends their seat in three taps and takes it back', async ({ page }) => {
  await be(page, 'asha');
  await page.getByRole('link', { name: 'My seat' }).click();
  await page.getByRole('radio', { name: '4:00 PM', exact: true }).check();
  await page.getByRole('button', { name: 'Lend until 4:00 PM' }).click();
  await expect(page.getByText('Lent until 4:00 PM. Nobody has taken it yet.')).toBeVisible();
  await page.getByRole('button', { name: 'Take it back' }).click();
  await expect(page.getByText('Kept for you.', { exact: true })).toBeVisible();
});
test('a lent seat waits for regular seats, then earns points and comes back on time', async ({ page }) => {
  await be(page, 'asha'); await page.getByRole('link', { name: 'My seat' }).click();
  await page.getByRole('radio', { name: '4:00 PM', exact: true }).check(); await page.getByRole('button', { name: 'Lend until 4:00 PM' }).click();
  await be(page, 'bela'); await scan(page, '042');
  await expect(page.getByText(/Regular seats are still free/)).toBeVisible();
  await be(page, 'owner'); await page.getByRole('link', { name: 'Admin' }).click(); await page.getByRole('navigation').getByRole('link', { name: 'Seats' }).click();
  for (const id of ['118', '131', '146']) { await seat(page, id).click(); await page.getByLabel('Reason for closing it').fill('Broken lamp'); await page.getByRole('button', { name: 'Close seat' }).click(); await expect(page.getByText('Closed for maintenance.', { exact: false })).toBeVisible(); await page.getByRole('button', { name: 'Close', exact: true }).click(); }
  await page.getByRole('link', { name: 'Student view' }).click();
  await be(page, 'bela'); await scan(page, '042'); await page.getByRole('button', { name: 'Take seat 042' }).click();
  await expect(page.getByRole('timer')).toContainText('until 4:00 PM');
  for (let i = 0; i < 4; i++) await page.getByRole('button', { name: 'Skip 30 min' }).click();
  await expect(page.getByRole('timer')).toHaveText('Your time is over. Please leave the seat.');
  await page.getByRole('button', { name: 'I have left' }).click();
  await be(page, 'asha'); await expect(seat(page, '042')).toHaveAccessibleName(/your seat, Reserved/);
  await page.getByRole('link', { name: 'Plan and points' }).click();
  await expect(page.getByText('Someone used your seat')).toBeVisible();
});
test('renewal shows the discount and where to pay', async ({ page }) => {
  await be(page, 'asha'); await page.getByRole('link', { name: 'Plan and points' }).click();
  const offer = page.locator('.offer'); await expect(offer).toContainText('₹1,400'); await expect(offer).toContainText('− ₹104'); await expect(offer).toContainText('Pay ₹1,296 at the study room.');
  await expect(page.getByRole('button', { name: /pay/i })).toHaveCount(0);
});
test('an owner back early is told when their seat is free', async ({ page }) => {
  await be(page, 'owner'); await page.getByRole('link', { name: 'Admin' }).click(); await page.getByRole('navigation').getByRole('link', { name: 'Seats' }).click();
  for (const id of ['118', '131', '146']) { await seat(page, id).click(); await page.getByLabel('Reason for closing it').fill('x'); await page.getByRole('button', { name: 'Close seat' }).click(); await expect(page.getByText('Closed for maintenance.', { exact: false })).toBeVisible(); await page.getByRole('button', { name: 'Close', exact: true }).click(); }
  await seat(page, '042').click(); await page.getByLabel('Lend for the owner until').selectOption({ label: '4:00 PM' }); await page.getByRole('button', { name: 'Lend', exact: true }).click(); await expect(page.getByText('Seat 042 is lent.')).toBeVisible(); await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Student view' }).click(); await be(page, 'bela'); await scan(page, '042'); await page.getByRole('button', { name: 'Take seat 042' }).click();
  await be(page, 'asha'); await scan(page, '042'); await page.getByRole('button', { name: 'I am here' }).click();
  await expect(page.getByText('Someone is using your seat until 4:00 PM.', { exact: false })).toBeVisible();
});
test('signing in to a scanned seat link comes back to the same seat', async ({ page }) => {
  await seat(page, '118').click(); const href = await page.getByRole('link', { name: 'Scan the code (demo)' }).getAttribute('href');
  await page.getByRole('link', { name: 'Scan the code (demo)' }).click(); await page.getByRole('button', { name: 'Sign out' }).click();
  await page.getByRole('button', { name: 'Continue with Google' }).click();
  await expect(page.getByRole('heading', { name: 'Take this seat?' })).toBeVisible(); expect(page.url()).toContain(href!);
});
test('students cannot open admin screens', async ({ page }) => {
  await page.goto('/admin'); await expect(page.getByRole('heading', { name: 'Only for the study room team' })).toBeVisible();
});
test('an admin approves, takes a payment, ends a visit and is stopped from unsafe prices', async ({ page }) => {
  await be(page, 'owner'); await page.getByRole('link', { name: 'Admin' }).click();
  await expect(page.getByRole('heading', { name: '2 things need you' })).toBeVisible();
  await page.getByRole('button', { name: 'Approve' }).first().click(); await expect(page.getByRole('heading', { name: '1 thing needs you' })).toBeVisible();
  await page.getByRole('button', { name: 'End visit' }).first().click(); await page.getByLabel('Reason').fill('Not at the desk'); await page.getByRole('dialog').getByRole('button', { name: 'End visit' }).click();
  await expect(page.getByText(/^Seat \d+ is clear\.$/)).toBeVisible();
  await page.getByRole('link', { name: 'Students' }).click(); await page.getByLabel('Find a student').fill('Asha'); await page.getByRole('button', { name: 'Asha Patil' }).click();
  await expect(page.getByText('₹1,296 to collect, after 1,040 points off')).toBeVisible(); await page.getByText('UPI', { exact: true }).locator('..').getByRole('radio').check(); await page.getByLabel('Receipt number or note').fill('R-119'); await page.getByRole('button', { name: 'Record payment' }).click(); await expect(page.getByText('₹1,296 recorded for Asha Patil.')).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click();
  await page.getByRole('link', { name: 'Money' }).click(); await page.getByLabel('One hour (points)').fill('10'); await page.getByRole('button', { name: 'Save prices and hours' }).click();
  await expect(page.getByText('The hourly price must be higher than the points an owner earns in an hour.')).toBeVisible();
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download as Excel' }).click()]); expect(file.suggestedFilename()).toBe('ekagrata-report.xlsx');
});
test('the public pages open without signing in', async ({ page }) => {
  for (const p of ['pricing', 'rules', 'contact', 'terms', 'privacy']) { await page.goto(`/${p}`); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); await expect(page.getByText('Demo. You are')).toHaveCount(0); }
  await page.goto('/nowhere'); await expect(page.getByRole('heading', { name: 'There is no page here' })).toBeVisible();
});
test('replacing a QR code asks first', async ({ page }) => {
  await be(page, 'owner'); await page.getByRole('link', { name: 'Admin' }).click(); await page.getByRole('navigation').getByRole('link', { name: 'Seats' }).click(); await seat(page, '118').click();
  await page.getByRole('button', { name: 'Replace QR code' }).click(); await page.getByRole('button', { name: 'Keep it' }).click();
  await page.getByRole('button', { name: 'Replace QR code' }).click(); await page.getByRole('button', { name: 'Replace code' }).click(); await expect(page.getByText(/^New code made/)).toBeVisible();
});
test('the seats a student can take are listed first, without searching the map', async ({ page }) => {
  const picks = page.getByRole('group', { name: 'Seats you can take now' });
  await expect(picks.getByRole('button')).toHaveText(['118', '131', '146']);
  await expect(picks.getByRole('button').first()).toBeInViewport();
  await picks.getByRole('button', { name: 'Look at seat 131' }).click();
  await expect(page.getByRole('dialog', { name: 'Seat 131' })).toBeVisible();
  await page.getByRole('button', { name: 'Close', exact: true }).click(); await be(page, 'asha');
  await expect(page.getByRole('heading', { name: 'Your seat is 042' })).toBeVisible(); await expect(picks).toHaveCount(0);
});
test('the map is one tab stop and the arrow keys move between seats', async ({ page }) => {
  await expect(page.locator('.seat[tabindex="0"]')).toHaveCount(1);
  await seat(page, '001').focus();
  await page.keyboard.press('ArrowRight'); await expect(seat(page, '002')).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(seat(page, '012')).toBeFocused();
  await page.keyboard.press('End'); await expect(seat(page, '150')).toBeFocused();
  await page.keyboard.press('ArrowDown'); await expect(seat(page, '150')).toBeFocused();
  await expect(page.locator('.seat[tabindex="0"]')).toHaveText('150');
});
test('after closing time no seat looks or reads as free to take', async ({ page }) => {
  for (let i = 0; i < 13; i++) await page.getByRole('button', { name: 'Skip 30 min' }).click();
  await expect(page.getByRole('heading', { name: 'The study room is closed' })).toBeVisible();
  await expect(page.locator('.register')).toHaveAttribute('data-closed', '');
  await expect(page.getByRole('group', { name: 'Seats you can take now' })).toHaveCount(0);
  await expect(page.getByRole('button', { name: /^Free/ })).toHaveCount(0);
  await seat(page, '118').click();
  await expect(page.getByRole('dialog')).toContainText('The study room is closed. It opens at 8:00 AM.');
  await expect(page.getByRole('dialog')).not.toContainText('Scan the code on the desk');
});
test('public pages never show unfinished wording', async ({ page }) => {
  for (const p of ['contact', 'terms', 'privacy']) { await page.goto(`/${p}`); await expect(page.locator('main')).not.toContainText('To be added'); }
});
test('on a laptop the whole room fits beside its key', async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 768 }); await page.addStyleTag({ content: '.demo { display: none !important }' });
  await expect(seat(page, '001')).toBeInViewport({ ratio: 1 }); await expect(seat(page, '150')).toBeInViewport({ ratio: 1 });
});
test('a phone shows every screen without sideways scrolling', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 640 }); await be(page, 'owner'); await page.getByRole('link', { name: 'Admin' }).click();
  for (const name of ['Today', 'Seats', 'Students', 'Money']) { await page.getByRole('navigation', { name: 'Main' }).getByRole('link', { name }).click(); await expect(page.getByRole('heading', { level: 1 })).toBeVisible(); expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), name).toBeLessThanOrEqual(0); }
});
test('the home page shows the room, lets a visitor try a seat, and signs them in', async ({ page }) => {
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page.getByRole('heading', { level: 1, name: 'एकाग्रता Study Room' })).toBeVisible();
  await expect(page.getByRole('link', { name: /93590 32001/ })).toHaveAttribute('href', 'tel:+919359032001');
  const desk = page.getByRole('button', { name: 'Desk 07, free' }); await desk.scrollIntoViewIfNeeded(); await desk.click();
  await expect(page.getByText(/^Desk 07 is free\./)).toBeVisible();
  await page.getByRole('button', { name: 'Desk 03, in use' }).press('Enter'); await expect(page.getByText(/^Someone is studying at desk 03\./)).toBeVisible();
  for (const img of await page.locator('.home img').all()) { await img.scrollIntoViewIfNeeded(); await expect.poll(() => img.evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0); }
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  await page.getByRole('button', { name: 'Continue with Google' }).click(); await expect(page.getByRole('heading', { level: 1 })).toContainText('you can take now');
});
test('the room never scrolls sideways while it is set out', async ({ page }) => {
  await page.goto('/'); await page.locator('.register[data-arrive]').waitFor();
  const wide = await page.evaluate(() => { const a = document.querySelector('.register')!.getAnimations()[0]!; a.pause(); a.currentTime = 0; return document.documentElement.scrollWidth - innerWidth; });
  expect(wide).toBeLessThanOrEqual(0);
});
test('choosing a seat shows its desk, and taking it celebrates', async ({ page }) => {
  await seat(page, '118').click(); await expect(page.getByRole('dialog').locator('.cubicle[data-status=free]')).toContainText('118');
  await page.getByRole('link', { name: 'Scan the code (demo)' }).click(); await page.getByRole('button', { name: 'Take seat 118' }).click();
  await expect(page.locator('.confetti')).toHaveCount(1); await expect(page.getByText('Seat 118 is yours until 8:00 PM.')).toBeVisible();
});
test('with less motion asked for, everything is in place at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' }); await page.getByRole('button', { name: 'Sign out' }).click();
  for (const part of await page.locator('.story .cu-part').all()) expect(await part.evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
  expect(await page.locator('.iso-desk').first().evaluate((e) => getComputedStyle(e).opacity)).toBe('1');
});
