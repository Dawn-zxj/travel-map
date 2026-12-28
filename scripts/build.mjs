import { Script } from 'node:vm';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTripPackage } from './trip-data.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const sourceDir = path.join(root, 'src');
const outputArg = process.argv[2] || path.join('dist', 'index.html');
const outputPath = path.isAbsolute(outputArg) ? outputArg : path.resolve(root, outputArg);
const defaultConfigPath = path.join(root, 'examples', 'tibet-2027', 'trip.json');
const configArg = process.argv[3] || defaultConfigPath;
const tripPackage = loadTripPackage(configArg, root, {
  dataDir: process.argv[4],
  assetsDir: process.argv[5]
});
const { configPath, config: tripConfig, places, routes, imageManifest, assetsDir } = tripPackage;
const read = (p) => fs.readFileSync(p, 'utf8').replace(/^\uFEFF/, '');
const stripMap = (s) => s
  .replace(/\/\/# sourceMappingURL=.*$/gm, '')
  .replace(/\/\*# sourceMappingURL=.*?\*\//g, '');
const inlineScript = (s) => s.replace(/<\/script/gi, '<\\/script');

const leafletCss = read(path.join(root, 'node_modules/leaflet/dist/leaflet.css'));
const pluginCss = read(path.join(root, 'node_modules/leaflet.markercluster/dist/MarkerCluster.css'));
const appCss = ['styles', 'atlas', 'workspace', 'theme'].map(name => read(path.join(sourceDir, `${name}.css`))).join('\n');
const leafletJs = stripMap(read(path.join(root, 'node_modules/leaflet/dist/leaflet.js')));
const pluginJs = stripMap(read(path.join(root, 'node_modules/leaflet.markercluster/dist/leaflet.markercluster.js')));
const routePlannerJs = read(path.join(sourceDir, 'route-planner.js'));
// Bundle the shared runtime once. No network imports or module loader at file://.
const runtime = [
  'state', 'coordinates', 'storage', 'map', 'places', 'markers', 'details',
  'routes', 'itinerary', 'viewport', 'geocoder', 'editor', 'export', 'import',
  'ui', 'atlas', 'journey', 'conditions', 'photos', 'workspace', 'events', 'init'
];
const source = name => read(path.join(sourceDir, `${name}.js`));
const features = runtime.map(name => `  // src/${name}.js\n${source(name)}`).join('\n');
const appJs = [source('schedule'), source('history'), source('app').replace('/*__FEATURES__*/', () => features)].join('\n');
new Script(appJs, { filename: 'travel-map.bundle.js' });
const embeddedConfig = { ...tripConfig };
if (tripConfig.offlineBase && tripConfig.offlineBase.src) {
  const artPath = path.resolve(assetsDir, tripConfig.offlineBase.src);
  const relative = path.relative(assetsDir, artPath);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new Error(`trip.json offlineBase.src 不能跳出 assets 目录：${tripConfig.offlineBase.src}`);
  }
  if (!fs.existsSync(artPath)) throw new Error(`找不到离线底图：${artPath}`);
  embeddedConfig.offlineBase = {
    ...tripConfig.offlineBase,
    dataUrl: `data:image/webp;base64,${fs.readFileSync(artPath).toString('base64')}`
  };
  delete embeddedConfig.offlineBase.src;
}
const embeddedImages = {};
for (const [id, entries] of Object.entries(imageManifest)) {
  embeddedImages[id] = entries.map((entry) => {
    const bytes = fs.readFileSync(path.join(assetsDir, entry.src));
    return { ...entry, src: `data:image/webp;base64,${bytes.toString('base64')}` };
  });
}

let html = read(path.join(sourceDir, 'template.html'));

function put(token, value) {
  if (!html.includes(token)) throw new Error(`Template token not found: ${token}`);
  html = html.replace(token, () => value);
}

put('/*__LEAFLET_CSS__*/', leafletCss);
put('/*__PLUGIN_CSS__*/', pluginCss);
put('/*__APP_CSS__*/', appCss);
put('/*__APP_CONFIG__*/null', JSON.stringify(embeddedConfig).replace(/</g, '\\u003c'));
put('/*__TRIP_DATA__*/null', JSON.stringify(places).replace(/</g, '\\u003c'));
put('/*__ROUTE_DATA__*/null', JSON.stringify(routes).replace(/</g, '\\u003c'));
put('/*__IMAGE_DATA__*/null', JSON.stringify(embeddedImages).replace(/</g, '\\u003c'));
put('/*__LEAFLET_JS__*/', inlineScript(leafletJs));
put('/*__PLUGIN_JS__*/', inlineScript(pluginJs));
put('/*__ROUTE_PLANNER_JS__*/', inlineScript(routePlannerJs));
put('/*__APP_JS__*/', inlineScript(appJs));

fs.mkdirSync(path.dirname(outputPath), { recursive: true });
fs.writeFileSync(outputPath, html, 'utf8');
console.log(`Built ${outputPath} (${(Buffer.byteLength(html) / 1024).toFixed(1)} KB; ${places.length} places; ${routes.length} route legs; config ${path.relative(root, configPath)})`);
