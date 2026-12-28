import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import fs from 'node:fs';
import { launchBrowser } from '../scripts/browser.mjs';

const browser = await launchBrowser({args:['--no-sandbox', '--disable-dev-shm-usage']});
try {
  const page = await browser.newPage({viewport:{width:1280,height:800}});
  const errors = [], requests = [];
  page.setDefaultTimeout(6500);
  page.on('pageerror', error => errors.push(error.message));
  page.on('dialog', d => d.accept());
  await page.route(/^https?:/, route => {
    const url = new URL(route.request().url());
    requests.push(url.hostname);
    if (url.hostname === 'api.open-meteo.com') return route.fulfill({json:{
      current:{temperature_2m:19,weather_code:0,wind_speed_10m:8,time:'2026-12-01T10:00'},
      daily:{time:['2026-12-01'],temperature_2m_min:[12],temperature_2m_max:[21],precipitation_probability_max:[23]},
      timezone:'Asia/Shanghai'
    }});
    if (url.hostname === 'overpass-api.de') return route.fulfill({json:{
      elements:[{tags:{name:'新疆国际大巴扎',opening_hours:'Mo-Su 09:00-17:00'}}]
    }});
    return route.abort();
  });
  const click = selector => page.locator(selector).first().click();
  const read = () => page.evaluate(() => JSON.parse(localStorage.getItem(window.__APP_CONFIG__.storageKey)));
  const fill = async (selector,value) => {
    const el = page.locator(selector).first();
    await el.fill(value);
    await el.blur();
  };
  const download = async (type,name) => {
    const [d] = await Promise.all([page.waitForEvent('download'),click(`[data-export="${type}"]`)]);
    await d.saveAs('work/' + name);
  };
  fs.mkdirSync('work',{recursive:true});
  await page.goto(pathToFileURL('dist/north-xinjiang.html').href);
  await click('#theme');
  await click('.place-card');
  assert.deepEqual(requests, []);
  await click('[data-condition=weather]');
  await page.getByText(/19 °C/).first().waitFor();
  await click('[data-condition=hours]');
  await page.getByText(/Mo-Su/).first().waitFor();
  assert.deepEqual(requests, ['api.open-meteo.com','overpass-api.de']);
  await click('[data-edit-id]');
  await fill('#fHours','出发前请查公告');
  await page.setInputFiles('#fPhoto',{name:'test.png',mimeType:'image/png',
    buffer:await page.locator('#editTitle').screenshot()});
  await page.waitForSelector('#photoPreview:visible');
  await click('#editForm [type=submit]');
  assert.match((await read()).places.find(p=>p.id==='grand-bazaar').photo,/^data:image/);
  await page.reload();
  assert.equal(await page.getAttribute('html','data-theme'),'dark');
  await click('#btnHelp');
  await click('#offline');
  await click('#helpClose');
  assert.ok(await page.isDisabled('#btnRoad'));
  console.log('✓ opt-in weather and hours, photo, persistent theme, local-only mode');
  await click('.place-card [data-toggle-id="grand-bazaar"]');
  await click('#tripBar');
  await click('[data-journey]');
  await page.selectOption('#transportFromPrevious','train');
  await fill('#travelMin','90');
  await fill('#fare','80');
  await fill('#cost','40');
  await click('#pinned');
  await click('#sleep');
  await fill('#hotel','私密住宿');
  await fill('#room','300');
  await click('#journeyForm [type=submit]');
  await click('#budgetTitle');
  await fill('#people','2');
  await fill('#budget','480');
  await fill('#extras','20');
  await page.selectOption('#returnMode','bus');
  await fill('#returnMin','45');
  await fill('#returnFare','60');
  await click('#preserveOrder');
  await fill('[data-note-id]', '私密旅行信息');
  await click('#itineraryGenerate');
  await click('#tripBar');
  assert.match(await page.innerText('#budgetTitle'), /全程 ¥500 · 人均 ¥250 · 超支 ¥20/);
  const rows = await page.locator('.itinerary-day-head').allInnerTexts();
  assert.equal(rows.length,2);
  assert.match(rows[0], /08:30–12:30/);
  assert.match(rows[1], /08:30–09:15/);
  assert.equal(await page.locator('.custom-route-line').count(),2);
  assert.equal(requests.length,2);
  await page.reload();
  await click('#tripBar');
  assert.ok((await read()).itineraryPlan[0].pinned);
  assert.equal(await page.inputValue('[data-time-id]'),'10:00');
  await fill('[data-time-id]', '09:00');
  assert.match(await page.innerText('.alert-text'), /10:00/);
  await click('#undo');
  assert.equal(await page.inputValue('[data-time-id]'),'10:00');
  console.log('✓ mixed legs, day after overnight, costs, appointment conflicts and undo');
  await click('#btnExport');
  await download('json','v3-backup.json');
  const backup = JSON.parse(fs.readFileSync('work/v3-backup.json'));
  assert.equal(backup.version,3);
  assert.equal(backup.itineraryPlan[0].hotel,'私密住宿');
  await click('#lightShare');
  await download('html','v3-share.html');
  const share = fs.readFileSync('work/v3-share.html','utf8');
  assert.doesNotMatch(share,/私密旅行信息|私密住宿/);
  assert.ok(!share.includes(backup.places.find(p=>p.id==='grand-bazaar').photo));
  await page.goto(pathToFileURL('work/v3-share.html').href);
  await click('#tripBar');
  assert.equal(await page.inputValue('[data-note-id]'),'');
  assert.match(await page.innerText('#budgetTitle'), /全程 ¥0/);
  await click('#btnImport');
  await page.setInputFiles('#importFile','work/v3-backup.json');
  await click('#importReplace');
  await click('#importSubmit');
  await page.locator('#importDialog').waitFor({state:'hidden'});
  await page.reload();
  await page.setViewportSize({width:360,height:760});
  await click('button[data-mode=plan]');
  assert.match(await page.innerText('#budgetTitle'),/¥500/);
  assert.equal(await page.inputValue('[data-note-id]'),'私密旅行信息');
  await click('[data-journey]');
  assert.equal(await page.inputValue('#hotel'),'私密住宿');
  assert.ok(await page.evaluate(()=>[document.documentElement,...document.querySelectorAll('dialog[open] .dialog-body')].every(el=>el.scrollWidth<=el.clientWidth+1)));
  assert.equal(requests.length,2);
  assert.deepEqual(errors,[]);
  console.log('✓ JSON restore, reduced share, offline requests and mobile layout');
} finally {
  await browser.close();
}
