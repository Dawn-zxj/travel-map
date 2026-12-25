import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const config = path.join(root, 'examples', 'starter', 'trip.json');
const tibetConfig = path.join(root, 'examples', 'tibet-2027', 'trip.json');
const outputDir = fs.mkdtempSync(path.join(os.tmpdir(), 'travel-map-framework-'));
const output = path.join(outputDir, 'starter.html');
const tibetOutput = path.join(outputDir, 'tibet.html');
const run = (script, ...args) => execFileSync(process.execPath, [script, ...args], { cwd: root, encoding: 'utf8' });

assert.match(run('scripts/validate-data.mjs', config), /VALID .*4 places/);
run('scripts/build.mjs', output, config);
assert.ok(fs.statSync(output).size > 100_000);
const html = fs.readFileSync(output, 'utf8');
assert.match(html, /我的旅行地图/);
assert.match(html, /TravelMapRoutePlanner/);
assert.match(html, /tile\.openstreetmap\.org/);
assert.match(html, /ArcGIS\/rest\/services\/World_Imagery/);
assert.match(html, /"coordinateSystem":"wgs84"/);

assert.match(run('scripts/validate-data.mjs', tibetConfig), /VALID .*66 places/);
run('scripts/build.mjs', tibetOutput, tibetConfig);
const tibetHtml = fs.readFileSync(tibetOutput, 'utf8');
assert.match(tibetHtml, /西藏冬游/);
assert.match(tibetHtml, /autonavi\.com/);
assert.match(tibetHtml, /"coordinateSystem":"gcj02"/);
assert.match(tibetHtml, /在高德搜索/);
console.log('FRAMEWORK TESTS PASSED');
