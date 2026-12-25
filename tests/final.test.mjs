import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../scripts/browser.mjs';

const root = process.cwd();
const mapUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });

const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('dialog', (d) => d.accept());
const wait = (ms) => page.waitForTimeout(ms);
await page.goto(mapUrl, { waitUntil: 'load' });
await wait(2500);

// Every place has embedded, decodable 16:9 images. No external image URL is used.
const imageInfo = await page.evaluate(async () => {
  const data = window.__IMAGE_DATA__;
  const entries = Object.values(data).flat();
  const sizes = await Promise.all(entries.map(async (entry) => {
    const img = new Image();
    img.src = entry.src;
    await img.decode();
    return { w: img.naturalWidth, h: img.naturalHeight };
  }));
  return {
    places: Object.keys(data).length,
    entries: entries.length,
    fallback: entries.filter((e) => e.fallback).length,
    multi: Object.values(data).filter((a) => a.length > 1).length,
    allData: entries.every((e) => e.src.startsWith('data:image/webp;base64,')),
    sizes,
    realSourcesOk: entries.filter((e) => !e.fallback).every((e) => e.source.startsWith('https://commons.wikimedia.org/wiki/File:') && e.credit && e.license),
    cardSrcs: [...document.querySelectorAll('.card-thumb img')].map((i) => i.getAttribute('src')),
  };
});
assert.equal(imageInfo.places, 66);
assert.equal(imageInfo.entries, 71);
assert.equal(imageInfo.fallback, 0);
assert.equal(imageInfo.multi, 5);
assert.ok(imageInfo.allData);
assert.ok(imageInfo.sizes.every((s) => s.w === 640 && s.h === 360));
assert.ok(imageInfo.realSourcesOk);
assert.equal(imageInfo.cardSrcs.length, 66);
assert.ok(imageInfo.cardSrcs.every((s) => s.startsWith('data:image/webp;base64,')));
console.log('✓ 66 places, 71 embedded 640×360 WebP images; real photo credits/sources present');

// Multi-photo gallery, caption, source link, and horizontal scroll.
await page.locator('#searchInput').fill('布达拉宫');
await wait(350);
await page.locator('.place-card[data-place-id="potala-palace"]').click();
await page.locator('.leaflet-popup-content').waitFor();
await wait(900);
assert.equal(await page.locator('.leaflet-popup .photo-slide').count(), 2);
assert.match(await page.locator('.leaflet-popup .photo-count').innerText(), /2 张/);
const gallery = await page.locator('.leaflet-popup .photo-strip').evaluate((el) => ({ scrollWidth: el.scrollWidth, clientWidth: el.clientWidth }));
assert.ok(gallery.scrollWidth > gallery.clientWidth);
const firstImg = await page.locator('.leaflet-popup .photo-slide img').first().evaluate((img) => ({ complete: img.complete, w: img.naturalWidth, prefix: img.getAttribute('src').slice(0, 23) }));
assert.deepEqual(firstImg, { complete: true, w: 640, prefix: 'data:image/webp;base64,' });
const credit = page.locator('.leaflet-popup .photo-slide figcaption a').first();
assert.ok((await credit.getAttribute('href')).startsWith('https://commons.wikimedia.org/wiki/File:'));
assert.match(await credit.innerText(), /CC|Public domain/i);
assert.equal(await credit.getAttribute('target'), '_blank');
assert.match(await page.locator('.leaflet-popup .popup-time').innerText(), /建议游玩 2–3小时/);
console.log('✓ Potala popup shows 2 photos, count, credit link and play time');

// Regional reference photos keep their source and clearly mark approximate coverage.
await page.locator('#searchInput').fill('奇林峡');
await wait(350);
await page.locator('.place-card[data-place-id="qilin-gorge"]').click();
await page.locator('.leaflet-popup-content').waitFor();
await wait(900);
assert.equal(await page.locator('.leaflet-popup .photo-slide').count(), 1);
assert.match(await page.locator('.leaflet-popup .photo-slide figcaption').innerText(), /区域示意/);
assert.equal(await page.locator('.leaflet-popup .photo-slide figcaption a').count(), 1);
assert.match(await page.locator('.leaflet-popup .photo-slide figcaption').innerText(), /CC BY/);
console.log('✓ regional reference photo keeps a source link and clear caption');
await page.keyboard.press('Escape');

// Fully offline: the file-only page still has all embedded images decodable.
const offlineCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, offline: true });
const offlinePage = await offlineCtx.newPage();
await offlinePage.goto(mapUrl, { waitUntil: 'load' });
await offlinePage.waitForTimeout(1500);
const offlineInfo = await offlinePage.evaluate(async () => {
  const entries = Object.values(window.__IMAGE_DATA__).flat();
  const decoded = await Promise.all(entries.map(async (e) => { const i = new Image(); i.src = e.src; await i.decode(); return i.naturalWidth; }));
  return { cards: document.querySelectorAll('.place-card').length, total: entries.length, allDecoded: decoded.every((w) => w === 640) };
});
assert.deepEqual(offlineInfo, { cards: 66, total: 71, allDecoded: true });
console.log('✓ file-only offline load decodes all 71 embedded images');
await offlineCtx.close();

// Select two places, generate a route, export a JSON backup that includes trip state.
for (const [query, id] of [['布达拉宫', 'potala-palace'], ['纳木措', 'namtso-tashi']]) {
  await page.locator('#searchInput').fill(query);
  await wait(300);
  await page.locator(`.place-card [data-toggle-id="${id}"]`).click();
  await wait(250);
}
await page.locator('#tripBar').click();
await page.locator('#itineraryDialog[open]').waitFor();
assert.equal(await page.locator('#itineraryRouteLine').isVisible(), false);
assert.match(await page.locator('.itinerary-item').first().innerText(), /建议游玩/);
await page.locator('#itineraryGenerate').click();
await wait(900);
assert.equal((await page.evaluate(() => JSON.parse(localStorage.getItem(window.__APP_CONFIG__.storageKey)))).routeGenerated, true);
await page.locator('#btnExport').click();
await page.locator('#exportDialog[open]').waitFor();
const [download] = await Promise.all([page.waitForEvent('download'), page.locator('[data-export="json"]').click()]);
const backupFile = path.join(root, 'work', 'final-backup-test.json');
fs.mkdirSync(path.dirname(backupFile), { recursive: true });
await download.saveAs(backupFile);
const backup = JSON.parse(fs.readFileSync(backupFile, 'utf8'));
assert.equal(backup.itinerary.length, 2);
assert.deepEqual(new Set(backup.itinerary), new Set(['potala-palace', 'namtso-tashi']));
assert.equal(backup.routeGenerated, true);
assert.equal(backup.tripStart, 'airport-lzy');
assert.equal(backup.tripEnd, 'lhasa-station');
await page.locator('#exportClose').click();
console.log('✓ JSON backup carries itinerary, endpoints and routeGenerated');

// Reset, then import that backup: the generated route should be restored.
await page.locator('#btnReset').click();
await wait(700);
assert.equal(await page.locator('.custom-route-line').count(), 0);
await page.locator('#btnImport').click();
await page.locator('#importDialog[open]').waitFor();
await page.locator('#importFile').setInputFiles(backupFile);
await page.locator('#importReplace').check();
await page.locator('#importSubmit').click();
await wait(1100);
let restored = await page.evaluate(() => JSON.parse(localStorage.getItem(window.__APP_CONFIG__.storageKey)));
assert.equal(restored.routeGenerated, true);
assert.deepEqual(restored.itinerary, backup.itinerary);
assert.ok(await page.locator('.custom-route-line').count() > 0);
assert.equal(await page.locator('#btnRoutes').getAttribute('aria-pressed'), 'false');
console.log('✓ JSON import restores the generated custom route and hidden defaults');
await page.reload({ waitUntil: 'load' });
await wait(2000);
restored = await page.evaluate(() => JSON.parse(localStorage.getItem(window.__APP_CONFIG__.storageKey)));
assert.equal(restored.routeGenerated, true);
assert.ok(await page.locator('.custom-route-line').count() > 0);
console.log('✓ imported route survives reload');

assert.deepEqual(logs, []);
await ctx.close();
await browser.close();
console.log('FINAL TESTS PASSED');
