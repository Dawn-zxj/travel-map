import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../scripts/browser.mjs';

const root = process.cwd();
const mapUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });

// Mobile flow: bottom sheet, edit from sheet, close, revisit via pin.
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
  await page.goto(mapUrl, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth }));
  assert.ok(dims.sw <= dims.iw + 1, `mobile horizontal overflow: ${JSON.stringify(dims)}`);
  assert.equal(await page.locator('.place-card').count(), 66);
  console.log('✓ mobile layout has no horizontal overflow');

  await page.locator('#searchInput').fill('索松村');
  await page.waitForTimeout(350);
  await page.locator('.place-card').first().click();
  await page.locator('#mobileSheet').waitFor({ state: 'visible', timeout: 5000 });
  await page.waitForTimeout(700);
  assert.ok((await page.locator('#sheetContent h3').innerText()).includes('索松村'));
  assert.equal(await page.locator('.leaflet-popup-content').count(), 0);
  console.log('✓ mobile card opens bottom sheet instead of cramped popup');

  await page.locator('#sheetContent [data-edit-id]').click();
  await page.locator('#editDialog[open]').waitFor();
  await page.waitForTimeout(250);
  await page.locator('#fName').fill('索松村·移动测试');
  await page.locator('#editForm button[type="submit"]').click();
  await page.locator('#mobileSheet').waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
  assert.ok((await page.locator('#sheetContent h3').innerText()).includes('移动测试'));
  console.log('✓ edit from mobile sheet saves and refreshes sheet');
  await page.locator('#sheetClose').click();
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#mobileSheet').isVisible(), false);
  // Tap the isolated pin to reopen the sheet.
  await page.locator('.trip-pin').first().click();
  await page.locator('#mobileSheet').waitFor({ state: 'visible' });
  console.log('✓ closing sheet and reopening from a pin works');
  assert.deepEqual(logs, []);
  await ctx.close();
}

// 1366x768 laptop sanity: no horizontal overflow, dialog fits, no console errors.
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
  await page.goto(mapUrl, { waitUntil: 'load' });
  await page.waitForTimeout(2000);
  const dims = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, iw: innerWidth, sh: document.documentElement.scrollHeight, ih: innerHeight }));
  assert.ok(dims.sw <= dims.iw + 1 && dims.sh <= dims.ih + 1, `laptop overflow: ${JSON.stringify(dims)}`);
  await page.locator('#btnEditMode').click();
  await page.locator('.place-card').first().click();
  await page.locator('.leaflet-popup-content').waitFor({ timeout: 5000 });
  await page.waitForTimeout(700);
  await page.locator('[data-edit-id]').first().click();
  await page.locator('#editDialog[open]').waitFor();
  const dialog = await page.locator('#editDialog').evaluate((el) => { const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, height: r.height, viewport: innerHeight, bodyClient: el.querySelector('.dialog-body').clientHeight, bodyScroll: el.querySelector('.dialog-body').scrollHeight }; });
  assert.ok(dialog.top >= 0 && dialog.bottom <= dialog.viewport + 1, `dialog does not fit: ${JSON.stringify(dialog)}`);
  console.log('✓ 1366×768 layout and edit dialog fit', JSON.stringify(dialog));
  assert.deepEqual(logs, []);
  await ctx.close();
}

// v1 -> v2 migration: keep old edits, add new Shigatse points, bump dataVersion.
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await ctx.newPage();
  const logs = [];
  page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
  await page.goto(mapUrl, { waitUntil: 'load' });
  await page.waitForTimeout(1200);
  const seeded = await page.evaluate(() => {
    const key = window.__APP_CONFIG__.storageKey;
    const oldPlaces = JSON.parse(JSON.stringify(window.__TRIP_DATA__)).filter((p) => p.area !== '日喀则');
    oldPlaces.find((p) => p.id === 'suosong-village').name = '索松村·旧版编辑';
    localStorage.setItem(key, JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), places: oldPlaces }));
    return oldPlaces.length;
  });
  assert.equal(seeded, 53);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(1500);
  assert.equal(await page.locator('.place-card').count(), 66);
  const migrated = await page.evaluate(() => JSON.parse(localStorage.getItem(window.__APP_CONFIG__.storageKey)));
  assert.equal(migrated.dataVersion, 2);
  assert.equal(migrated.places.length, 66);
  assert.equal(migrated.places.find((p) => p.id === 'suosong-village').name, '索松村·旧版编辑');
  assert.ok(migrated.places.some((p) => p.id === 'tashilhunpo'));
  console.log('✓ v1 saved state migrates to v2 without losing edits');
  assert.deepEqual(logs, []);
  await ctx.close();
}

await browser.close();
console.log('EXTRA TESTS PASSED');
