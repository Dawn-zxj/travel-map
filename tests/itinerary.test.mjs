import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { launchBrowser } from '../scripts/browser.mjs';

const root = process.cwd();
const mapUrl = pathToFileURL(path.join(root, 'dist', 'index.html')).href;
const browser = await launchBrowser({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 950 } });
const page = await ctx.newPage();
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`${m.type()}: ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`PAGEERROR: ${e.message}`));
page.on('dialog', async (d) => d.accept());
const wait = (ms) => page.waitForTimeout(ms);
const store = async () => JSON.parse(await page.evaluate(() => localStorage.getItem(window.__APP_CONFIG__.storageKey)));
const searchAndToggle = async (query, id) => {
  await page.locator('#searchInput').fill(query);
  await wait(250);
  const btn = page.locator(`.place-card [data-toggle-id="${id}"]`);
  await btn.waitFor({ state: 'visible' });
  await btn.click();
  await wait(200);
};

await page.goto(mapUrl, { waitUntil: 'load' });
await wait(2200);
assert.equal(await page.locator('.place-card').count(), 66);
assert.equal(await page.locator('#tripCount').innerText(), '0 站');

for (const [query, id] of [['索松村', 'suosong-village'], ['巴松措', 'basum-tso'], ['布达拉宫', 'potala-palace'], ['纳木措 · 扎西半岛', 'namtso-tashi'], ['扎什伦布寺', 'tashilhunpo']]) {
  await searchAndToggle(query, id);
}
let saved = await store();
assert.deepEqual(saved.itinerary, ['suosong-village', 'basum-tso', 'potala-palace', 'namtso-tashi', 'tashilhunpo']);
assert.equal(await page.locator('#tripCount').innerText(), '5 站');
assert.match(await page.locator('#tripBarHint').innerText(), /已选好景点/);
console.log('✓ select 5 places from cards; persisted in selection order');

await page.locator('#tripBar').click();
await page.locator('#itineraryDialog[open]').waitFor();
await wait(250);
assert.equal(await page.locator('.itinerary-item').count(), 5);
assert.equal(await page.locator('#tripStart').inputValue(), 'airport-lzy');
assert.equal(await page.locator('#tripEnd').inputValue(), 'lhasa-station');
console.log('✓ itinerary dialog lists selected stops with default start/end');

await page.locator('#itineraryGenerate').click();
await wait(950);
assert.equal(await page.locator('#itineraryDialog[open]').count(), 0);
saved = await store();
assert.equal(saved.routeGenerated, true);
assert.equal(saved.itinerary.length, 5);
assert.notDeepEqual(saved.itinerary, ['suosong-village', 'basum-tso', 'potala-palace', 'namtso-tashi', 'tashilhunpo']);
assert.equal(await page.locator('#btnRoutes').getAttribute('aria-pressed'), 'false');
assert.ok(await page.locator('.custom-route-line').count() > 0);
assert.equal(await page.locator('#customLegend').isVisible(), true);
assert.match(await page.locator('#tripBarHint').innerText(), /路线已生成/);
console.log('✓ generated optimized order:', saved.itinerary.join(' → '));

// Manual reorder + reopen summary.
await page.locator('#tripBar').click();
await page.locator('#itineraryDialog[open]').waitFor();
await wait(250);
assert.equal(await page.locator('.itinerary-item').count(), 5);
assert.equal(await page.locator('#itinerarySummary').isVisible(), true);
const routeLine = await page.locator('#itineraryRouteLine').innerText();
assert.match(routeLine, /林芝米林机场/);
assert.match(routeLine, /拉萨站/);
const beforeMove = (await store()).itinerary.slice();
await page.locator('.itinerary-item').nth(1).locator('[data-move="-1"]').click();
await wait(350);
const afterMove = (await store()).itinerary;
assert.equal(afterMove[0], beforeMove[1]);
assert.equal(afterMove[1], beforeMove[0]);
console.log('✓ manual ↑↓ reorder is saved and summary updates');
await page.locator('#itineraryClose').click();
await wait(250);

// Reload persistence
await page.reload({ waitUntil: 'load' });
await wait(2000);
saved = await store();
assert.equal(saved.routeGenerated, true);
assert.equal(saved.itinerary.length, 5);
assert.ok(await page.locator('.custom-route-line').count() > 0);
assert.equal(await page.locator('#btnRoutes').getAttribute('aria-pressed'), 'false');
assert.equal(await page.locator('#tripCount').innerText(), '5 站');
console.log('✓ selected itinerary + generated route persist after reload');

// Only selected filter
await page.locator('#selectedOnly').check();
await wait(500);
assert.equal(await page.locator('.place-card').count(), 5);
console.log('✓ selectedOnly filter shows exactly the 5 selected places');
await page.locator('#selectedOnly').uncheck();
await wait(400);

// Popup toggle before generation: select a new place from popup, popup stays usable.
await page.locator('#itineraryDialog').evaluate((d) => d.close());
await page.locator('#searchInput').fill('宗山古堡');
await wait(300);
await page.locator('.place-card', { hasText: '宗山古堡' }).first().click();
await page.locator('.leaflet-popup-content').waitFor({ timeout: 5000 });
await wait(700);
const popupToggle = page.locator('.leaflet-popup [data-toggle-id="gyantse-dzong"]');
assert.equal(await popupToggle.innerText(), '＋ 加入行程');
await popupToggle.click();
await wait(400);
saved = await store();
assert.ok(saved.itinerary.includes('gyantse-dzong'));
assert.equal(saved.itinerary.length, 6);
console.log('✓ adding from popup updates saved itinerary');
await page.keyboard.press('Escape');

// JSON export includes itinerary; clear restores default routes.
await page.locator('#tripBar').click();
await page.locator('#itineraryDialog[open]').waitFor();
await wait(250);
await page.locator('#itineraryClear').click();
await wait(800);
saved = await store();
assert.equal(saved.itinerary.length, 0);
assert.equal(saved.routeGenerated, false);
assert.equal(await page.locator('.custom-route-line').count(), 0);
assert.equal(await page.locator('#btnRoutes').getAttribute('aria-pressed'), 'true');
assert.equal(await page.locator('.itinerary-item').count(), 0);
assert.equal(await page.locator('#itineraryEmpty').isVisible(), true);
console.log('✓ clear itinerary removes custom route and restores default routes');
await page.locator('#itineraryBrowse').click();
await wait(250);
assert.deepEqual(logs, []);
console.log('✓ no console errors');
await ctx.close();
await browser.close();
console.log('ITINERARY TESTS PASSED');
