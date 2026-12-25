import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = process.cwd();
const plannerSource = fs.readFileSync(path.join(root, 'src', 'route-planner.js'), 'utf8');
const context = { window: {} };
vm.runInNewContext(plannerSource, context);
const buildPlan = context.window.TibetRoutePlanner.buildPlan;

const places = [
  { id: 'start', name: '起点', area: 'North', lat: 30, lng: 100, category: 'hub' },
  { id: 'a', name: 'A', area: 'North', lat: 30.01, lng: 100.01 },
  { id: 'b', name: 'B', area: 'North', lat: 30.02, lng: 100.02 },
  { id: 'south-hub', name: '南部交通节点', area: 'South', lat: 31, lng: 101, category: 'hub' },
  { id: 'c', name: 'C', area: 'South', lat: 31.01, lng: 101.01 },
  { id: 'end', name: '终点', area: 'South', lat: 31.02, lng: 101.02, category: 'hub' }
];

const generic = buildPlan({
  selectedIds: ['a', 'b', 'c'],
  startId: 'start',
  endId: 'end',
  places,
  config: { planner: { areaOrder: ['North', 'South'], defaultClusterRadiusKm: 5 } }
});
assert.equal(generic.orderedIds.length, 3);
assert.equal(generic.groups.length, 2);
assert.ok(generic.groups.some((group) => group.grouped && group.ids.length === 2));
assert.equal(generic.path[0].id, 'start');
assert.equal(generic.path.at(-1).id, 'end');

const configured = buildPlan({
  selectedIds: ['a', 'c'],
  startId: 'start',
  endId: 'end',
  places,
  config: {
    planner: {
      areaOrder: ['North', 'South'],
      areaProfiles: {
        South: {
          entryAnchorId: 'south-hub',
          beforeWaypointsIfStartAreaDifferent: ['south-hub'],
          afterWaypoints: ['south-hub']
        }
      }
    }
  }
});
assert.deepEqual(Array.from(configured.orderedIds), ['a', 'c']);
assert.deepEqual(Array.from(configured.path, (place) => place.id), ['start', 'a', 'south-hub', 'c', 'south-hub', 'end']);

console.log('CONFIG TESTS PASSED');

