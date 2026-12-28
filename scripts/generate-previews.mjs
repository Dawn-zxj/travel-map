import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from './browser.mjs';

const root = process.cwd();
const url = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const exportsDir = path.join(root, 'examples', 'exports');
const imagesDir = path.join(root, 'docs', 'images');
fs.mkdirSync(imagesDir, { recursive: true });
const wait = (page, ms) => page.waitForTimeout(ms);

// Clean exports and desktop previews.
let ctx = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
let page = await ctx.newPage();
const logs = [];
page.on('pageerror', (e) => logs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
await wait(page, 4000);
const tripPlaces = await page.evaluate(() => window.__TRIP_DATA__ || []);
const firstPlaceId = (predicate = () => true) => tripPlaces.find((place) => predicate(place))?.id || tripPlaces.find((place) => place.category !== 'hub')?.id || tripPlaces[0]?.id;
const previewArea = await page.evaluate(() => {
  const areas = [...document.querySelectorAll('[data-area]')].map((button) => button.dataset.area).filter((area) => area !== '全部');
  return areas[1] || areas[0] || '';
});
const detailPlaceId = firstPlaceId((place) => place.category === 'must');
const mobilePlaceId = firstPlaceId((place) => place.category === 'photo');
const routePlaceIds = ['suosong-village', 'basum-tso', 'potala-palace', 'jokhang-barkhor', 'namtso-tashi']
  .filter(id => tripPlaces.some(place => place.id === id));
if (!routePlaceIds.length) routePlaceIds.push(...tripPlaces.filter(p => p.category !== 'hub').slice(0, 5).map(p => p.id));
await page.screenshot({ path: path.join(imagesDir, 'preview.png') });

await page.locator('#btnExport').click();
await page.locator('#exportDialog[open]').waitFor();
for (const kind of ['json', 'kml', 'geojson', 'gpx', 'csv']) {
  const [download] = await Promise.all([page.waitForEvent('download'), page.locator(`[data-export="${kind}"]`).click()]);
  const name = download.suggestedFilename();
  const target = path.join(exportsDir, name);
  await download.saveAs(target);
  console.log('exported', name, fs.statSync(target).size);
}
await page.locator('#exportClose').click();
// Let the export toast disappear so it does not appear in the next screenshot.
await wait(page, 3200);

if (previewArea) await page.locator(`[data-area="${previewArea}"]`).click();
await wait(page, 1400);
await page.screenshot({ path: path.join(imagesDir, 'preview-shigatse.png') });
await ctx.close();

// Lhasa satellite preview without overlays.
ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
page = await ctx.newPage();
page.on('pageerror', (e) => logs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
await wait(page, 2800);
await page.locator('#searchInput').fill(detailPlaceId ? (tripPlaces.find((place) => place.id === detailPlaceId)?.name || '') : '');
await wait(page, 300);
if (detailPlaceId) {
  await page.locator(`.place-card[data-place-id="${detailPlaceId}"]`).click();
  await page.locator('.leaflet-popup-content').waitFor();
  await wait(page, 800);
  await page.keyboard.press('Escape');
  await wait(page, 250);
}
await page.locator('#btnSat').click();
await page.waitForFunction(() => document.querySelectorAll('.leaflet-tile-loaded').length > 20, null, { timeout: 20000 }).catch(() => {});
await wait(page, 3000);
await page.screenshot({ path: path.join(imagesDir, 'preview-satellite.png') });
await ctx.close();

// Mobile bottom sheet (with embedded photo).
ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
page = await ctx.newPage();
page.on('pageerror', (e) => logs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
await page.goto(url, { waitUntil: 'load' });
await wait(page, 2800);
await page.locator('#searchInput').fill(mobilePlaceId ? (tripPlaces.find((place) => place.id === mobilePlaceId)?.name || '') : '');
await wait(page, 300);
if (mobilePlaceId) {
  await page.locator(`.place-card[data-place-id="${mobilePlaceId}"]`).click();
  await page.locator('#mobileSheet').waitFor({ state: 'visible' });
  await wait(page, 1200);
}
await page.screenshot({ path: path.join(imagesDir, 'preview-mobile.png') });
await ctx.close();

// Self-selected route preview.
ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
page = await ctx.newPage();
page.on('pageerror', (e) => logs.push(e.message));
page.on('console', (m) => { if (m.type() === 'error') logs.push(m.text()); });
page.on('dialog', (d) => d.accept());
await page.goto(url, { waitUntil: 'load' });
await wait(page, 2800);
for (const id of routePlaceIds) {
  const place = tripPlaces.find((item) => item.id === id);
  await page.locator('#searchInput').fill(place?.name || '');
  await wait(page, 280);
  await page.locator(`.place-card [data-toggle-id="${id}"]`).click();
  await wait(page, 220);
}
await page.locator('#tripBar').click();
await page.locator('#itineraryDialog[open]').waitFor();
await wait(page, 400);
await page.locator('#itineraryGenerate').click();
await page.waitForFunction(() => !document.querySelector('#tripBarHint').textContent.includes('路线匹配中'), null, {timeout: 55000}).catch(() => {});
await wait(page, 3200);
await page.screenshot({ path: path.join(imagesDir, 'preview-route-map.png') });
await page.locator('#tripBar').click();
await wait(page, 700);
await page.screenshot({ path: path.join(imagesDir, 'preview-route.png') });
const north = path.join(root, 'dist', 'north-xinjiang.html');
if (fs.existsSync(north)) {
  await page.goto(pathToFileURL(north).href);
  await wait(page, 1100);
  await page.screenshot({ path: path.join(imagesDir, 'preview-north-xinjiang.png') });
  await page.click('#theme');
  await wait(page, 450);
  await page.screenshot({ path: path.join(imagesDir, 'preview-dark.png') });
}
await ctx.close();

console.log('page errors', logs);
await browser.close();
