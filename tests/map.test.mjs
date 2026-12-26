import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../scripts/browser.mjs';

const root = process.cwd();
const mapUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const outDir = path.join(root, 'work', 'downloads');
fs.mkdirSync(outDir, { recursive: true });
const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const context = await browser.newContext({ viewport: { width: 1440, height: 950 }, acceptDownloads: true });
const page = await context.newPage();
const logs = [];
page.on('console', (msg) => { if (['error', 'warning'].includes(msg.type())) logs.push(`${msg.type()}: ${msg.text()}`); });
page.on('pageerror', (err) => logs.push(`PAGEERROR: ${err.message}`));
page.on('dialog', async (dialog) => { await dialog.accept(); });
const wait = (ms) => page.waitForTimeout(ms);
const countCards = () => page.locator('.place-card').count();
const getStore = async () => JSON.parse(await page.evaluate(() => localStorage.getItem(window.__APP_CONFIG__.storageKey)));

await page.goto(mapUrl, { waitUntil: 'load' });
await wait(2200);
assert.equal(await page.title(), '西藏冬游 · 可编辑旅行地图');
assert.equal(await countCards(), 66);
assert.equal(await page.locator('.trip-pin').count() > 0, true);
assert.equal(await page.locator('#btnArt').isVisible(), true);
assert.equal(await page.locator('#btnArt').getAttribute('aria-pressed'), 'true');
assert.ok(await page.locator('.leaflet-image-layer').count() > 0);
console.log('✓ initial 66 places and markers rendered');

// A browser offline event should switch an online basemap back to the embedded layer.
await page.locator('#btnRoad').click();
await page.evaluate(() => window.dispatchEvent(new Event('offline')));
await wait(300);
assert.equal(await page.locator('#btnArt').getAttribute('aria-pressed'), 'true');
assert.ok(await page.locator('.leaflet-image-layer').count() > 0);
console.log('✓ offline event falls back to embedded basemap');

await page.locator('#btnRoad').click();
await page.evaluate(() => document.querySelector('.leaflet-tile')?.dispatchEvent(new Event('error')));
await wait(300);
assert.equal(await page.locator('#btnArt').getAttribute('aria-pressed'), 'true');
console.log('✓ tile error falls back to embedded basemap');

// Area filter
await page.locator('button[data-area="拉萨"]').click();
await wait(900);
assert.equal(await countCards(), 20);
assert.equal(await page.locator('#resultCount').innerText(), '20 / 66 个地点');
console.log('✓ area filter: Lhasa = 20');

// Search + popup + edit + reload persistence
await page.locator('#clearFilters').click();
await wait(500);
await page.locator('#searchInput').fill('南迦巴瓦');
await wait(350);
assert.ok(await countCards() > 0);
await page.locator('.place-card', { hasText: '索松村' }).first().click();
await page.locator('.leaflet-popup .popup-card h3', { hasText: '索松村' }).waitFor({ timeout: 5000 });
await wait(500);
await page.screenshot({ path: path.join(root, 'work', 'screenshot-popup.png') });
await page.locator('[data-edit-id]').first().click();
await page.locator('#editDialog[open]').waitFor();
await wait(260);
assert.equal(await page.locator('#fName').inputValue(), '索松村');
await page.locator('#fName').fill('索松村·测试');
await page.locator('#fStay').fill('住1晚 / 测试');
await page.locator('#editForm button[type="submit"]').click();
await wait(500);
assert.equal(await page.locator('#editDialog[open]').count(), 0);
let stored = await getStore();
assert.equal(stored.places.find((p) => p.id === 'suosong-village').name, '索松村·测试');
console.log('✓ popup opened and edit saved to localStorage');
await page.reload({ waitUntil: 'load' });
await wait(1800);
stored = await getStore();
assert.equal(stored.places.find((p) => p.id === 'suosong-village').name, '索松村·测试');
assert.match(await page.locator('#saveStatus').innerText(), /已载入上次修改/);
console.log('✓ changes persist after reload');

// Add a new place by clicking the map
await page.locator('#btnHome').click();
await wait(700);
await page.locator('#btnAdd').click();
assert.equal(await page.locator('#addBanner').isVisible(), true);
const mapBox = await page.locator('#map').boundingBox();
await page.mouse.click(mapBox.x + mapBox.width * 0.64, mapBox.y + mapBox.height * 0.32);
await page.locator('#editDialog[open]').waitFor({ timeout: 5000 });
await wait(260);
assert.equal(await page.locator('#editTitle').innerText(), '添加地点');
await page.locator('#fName').fill('测试机位');
await page.locator('#fArea').selectOption('林芝');
await page.locator('#fCategory').selectOption('photo');
await page.locator('#fPriority').selectOption('首选');
await page.locator('#fStay').fill('30分钟');
await page.locator('#fRoute').fill('测试位置，距离参照点约1km');
await page.locator('#fDesc').fill('这是自动化测试添加的地点。');
await page.locator('#fWinter').fill('测试冬季提示。');
await page.locator('#editForm button[type="submit"]').click();
await wait(700);
assert.equal(await page.locator('#editDialog[open]').count(), 0);
stored = await getStore();
const added = stored.places.find((p) => p.name === '测试机位');
assert.ok(added);
assert.equal(added.category, 'photo');
assert.equal(stored.places.length, 67);
console.log('✓ add place by map click:', added.lat, added.lng);

// Search only the new place, zoom to it, close popup, then drag marker
await page.locator('#searchInput').fill('测试机位');
await wait(350);
await page.locator('.place-card', { hasText: '测试机位' }).click();
await wait(1100);
await page.keyboard.press('Escape');
await wait(250);
const pin = page.locator('.trip-pin').first();
await pin.waitFor({ state: 'visible', timeout: 5000 });
const before = stored.places.find((p) => p.name === '测试机位');
const pinBox = await pin.boundingBox();
assert.ok(pinBox);
const dragWorked = await (async () => {
  await page.mouse.move(pinBox.x + pinBox.width / 2, pinBox.y + pinBox.height / 2);
  await page.mouse.down();
  await page.mouse.move(pinBox.x + pinBox.width / 2 + 45, pinBox.y + pinBox.height / 2 + 22, { steps: 8 });
  await page.mouse.up();
  await wait(700);
  return true;
})();
stored = await getStore();
const moved = stored.places.find((p) => p.name === '测试机位');
const movedDistance = Math.hypot(moved.lat - before.lat, moved.lng - before.lng);
console.log(`drag check: moved=${dragWorked}, lat/lng delta=${movedDistance.toExponential(2)}`);
assert.ok(movedDistance > 1e-5, 'marker should have moved after drag');
console.log('✓ marker drag updates and saves coordinates');

// Export all formats
await page.locator('#btnExport').click();
await page.locator('#exportDialog[open]').waitFor();
const exported = {};
for (const kind of ['json', 'kml', 'geojson', 'gpx', 'csv']) {
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.locator(`[data-export="${kind}"]`).click()
  ]);
  const name = download.suggestedFilename();
  const target = path.join(outDir, name);
  await download.saveAs(target);
  exported[kind] = target;
  assert.ok(fs.statSync(target).size > 100);
  console.log(`  exported ${kind}: ${name} (${fs.statSync(target).size} bytes)`);
}
await page.locator('#exportClose').click();
const backup = JSON.parse(fs.readFileSync(exported.json, 'utf8'));
assert.equal(backup.places.length, 67);
assert.equal(backup.places.find((p) => p.id === 'suosong-village').name, '索松村·测试');
assert.ok(fs.readFileSync(exported.kml, 'utf8').includes('<kml'));
assert.ok(fs.readFileSync(exported.gpx, 'utf8').includes('<gpx'));
assert.ok(fs.readFileSync(exported.geojson, 'utf8').includes('FeatureCollection'));
assert.ok(fs.readFileSync(exported.csv, 'utf8').includes('测试机位'));
console.log('✓ export JSON/KML/GeoJSON/GPX/CSV');

// Reset -> import KML replace -> verify -> import JSON append (should remain 54 if replace chosen; use replace for both)
await page.locator('#btnReset').click();
await wait(400);
assert.equal(await countCards(), 66);
console.log('✓ reset back to 66');
await page.locator('#btnImport').click();
await page.locator('#importDialog[open]').waitFor();
await page.locator('#importFile').setInputFiles(exported.kml);
await page.locator('#importReplace').check();
await page.locator('#importSubmit').click();
await wait(700);
assert.equal(await page.locator('#importDialog[open]').count(), 0);
assert.equal(await countCards(), 67);
stored = await getStore();
assert.equal(stored.places.find((p) => p.name === '测试机位')?.category, 'photo');
assert.equal(stored.places.find((p) => p.id === 'suosong-village')?.name, '索松村·测试');
console.log('✓ KML export can be re-imported with fields preserved');

// Import JSON backup with replace (should also be 54)
await page.locator('#btnImport').click();
await page.locator('#importFile').setInputFiles(exported.json);
await page.locator('#importReplace').check();
await page.locator('#importSubmit').click();
await wait(700);
assert.equal(await countCards(), 67);
console.log('✓ JSON backup import works');

// Satellite base switch
await page.locator('#btnSat').click();
await wait(3000);
assert.equal(await page.locator('#btnSat').getAttribute('aria-pressed'), 'true');
assert.ok(await page.locator('.leaflet-tile-loaded').count() > 0);
const satelliteSources = await page.locator('.leaflet-tile-loaded').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') || ''));
assert.ok(satelliteSources.some((src) => src.includes('autonavi.com')), 'satellite layer should use the configured AMap tile service');
await page.screenshot({ path: path.join(root, 'work', 'screenshot-satellite.png') });
console.log('✓ satellite base layer loaded');

// Help opens
await page.locator('#btnHelp').click();
await page.locator('#helpDialog[open]').waitFor();
await page.locator('#helpStart').click();
assert.equal(await page.locator('#helpDialog[open]').count(), 0);
console.log('✓ help dialog works');

assert.deepEqual(logs, []);
console.log('✓ no browser console errors or page errors');
await context.close();
await browser.close();
console.log('ALL TESTS PASSED');
