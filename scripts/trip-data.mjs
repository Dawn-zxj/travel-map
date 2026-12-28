import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

export function readText(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
}

export function readJson(filePath) {
  try {
    return JSON.parse(readText(filePath));
  } catch (error) {
    throw new Error(`无法读取 JSON 文件 ${filePath}: ${error.message}`);
  }
}

function resolvePath(inputPath, baseDir) {
  return path.isAbsolute(inputPath) ? inputPath : path.resolve(baseDir, inputPath);
}

export function resolveTripPackage(configArg, projectRoot = root, overrides = {}) {
  const configPath = resolvePath(configArg, projectRoot);
  const config = readJson(configPath);
  const configDir = path.dirname(configPath);
  const dataDir = resolvePath(overrides.dataDir || config.dataDir || '.', configDir);
  const assetsDir = resolvePath(overrides.assetsDir || config.assetDir || 'assets', configDir);
  const dataFile = (name) => path.join(dataDir, config.files?.[name] || `${name}.json`);
  return { configPath, config, configDir, dataDir, assetsDir, dataFile };
}

function readOptionalJson(filePath, fallback) {
  return fs.existsSync(filePath) ? readJson(filePath) : fallback;
}

function ensure(condition, message) {
  if (!condition) throw new Error(message);
}

function ensurePlaceId(value, label, placeIds) {
  if (value === undefined || value === null || value === '') return;
  ensure(typeof value === 'string' && placeIds.has(value), `${label} 引用了不存在的地点 id：${value}`);
}

function ensurePlaceIdList(values, label, placeIds) {
  if (values === undefined) return;
  ensure(Array.isArray(values), `${label} 必须是数组`);
  values.forEach((value, index) => ensurePlaceId(value, `${label}[${index}]`, placeIds));
}

function ensureAssetPath(assetPath, assetsDir, label) {
  ensure(typeof assetPath === 'string' && assetPath.trim(), `${label}.src 必须是非空字符串`);
  const resolved = path.resolve(assetsDir, assetPath);
  const relative = path.relative(assetsDir, resolved);
  ensure(relative && !relative.startsWith('..') && !path.isAbsolute(relative), `${label}.src 不能跳出 assets 目录：${assetPath}`);
  ensure(fs.existsSync(resolved), `${label}.src 找不到图片文件：${resolved}`);
}

function validateMapConfig(config) {
  const map = config.map;
  if (map === undefined) return;
  ensure(map && typeof map === 'object' && !Array.isArray(map), 'trip.json.map 必须是对象');
  if (map.provider !== undefined) {
    ensure(typeof map.provider === 'string' && map.provider.trim(), 'trip.json.map.provider 必须是非空字符串');
  }
  if (map.coordinateSystem !== undefined) {
    ensure(['wgs84', 'gcj02'].includes(String(map.coordinateSystem).toLowerCase()), 'trip.json.map.coordinateSystem 只支持 wgs84 或 gcj02');
  }
  if (map.center !== undefined) {
    ensure(Array.isArray(map.center) && map.center.length >= 2, 'trip.json.map.center 必须是 [纬度, 经度]');
    ensure(Number.isFinite(Number(map.center[0])) && Number(map.center[0]) >= -90 && Number(map.center[0]) <= 90, 'trip.json.map.center 纬度无效');
    ensure(Number.isFinite(Number(map.center[1])) && Number(map.center[1]) >= -180 && Number(map.center[1]) <= 180, 'trip.json.map.center 经度无效');
  }
  const baseLayers = map.baseLayers;
  if (baseLayers !== undefined) {
    ensure(baseLayers && typeof baseLayers === 'object' && !Array.isArray(baseLayers), 'trip.json.map.baseLayers 必须是对象');
    for (const kind of ['road', 'satellite']) {
      const definition = baseLayers[kind];
      if (definition === undefined) continue;
      ensure(definition && typeof definition === 'object' && !Array.isArray(definition), `trip.json.map.baseLayers.${kind} 必须是对象`);
      const layers = Array.isArray(definition.layers) ? definition.layers : [definition];
      ensure(layers.length > 0, `trip.json.map.baseLayers.${kind}.layers 不能为空`);
      layers.forEach((layer, index) => {
        ensure(layer && typeof layer === 'object' && typeof layer.url === 'string' && layer.url.trim(), `trip.json.map.baseLayers.${kind}${Array.isArray(definition.layers) ? `.layers[${index}]` : ''}.url 必须是非空字符串`);
        if (layer.subdomains !== undefined) {
          ensure(Array.isArray(layer.subdomains) || typeof layer.subdomains === 'string', `trip.json.map.baseLayers.${kind}.subdomains 必须是数组或字符串`);
        }
      });
    }
  }
  const search = map.search;
  if (search !== undefined) {
    ensure(search && typeof search === 'object' && !Array.isArray(search), 'trip.json.map.search 必须是对象');
    if (search.urlTemplate !== undefined) ensure(typeof search.urlTemplate === 'string' && search.urlTemplate.trim(), 'trip.json.map.search.urlTemplate 必须是非空字符串');
    if (search.label !== undefined) ensure(typeof search.label === 'string', 'trip.json.map.search.label 必须是字符串');
  }
  const geocoder = map.geocoder || map.geocoding;
  if (geocoder !== undefined) {
    ensure(geocoder && typeof geocoder === 'object' && !Array.isArray(geocoder), 'trip.json.map.geocoder 必须是对象');
    if (geocoder.provider !== undefined) ensure(typeof geocoder.provider === 'string' && geocoder.provider.trim(), 'trip.json.map.geocoder.provider 必须是非空字符串');
    if (geocoder.urlTemplate !== undefined) ensure(typeof geocoder.urlTemplate === 'string' && geocoder.urlTemplate.trim(), 'trip.json.map.geocoder.urlTemplate 必须是非空字符串');
    if (geocoder.attribution !== undefined) ensure(typeof geocoder.attribution === 'string', 'trip.json.map.geocoder.attribution 必须是字符串');
  }
}

export function validateTripPackage(pkg) {
  const { config, places, routes, imageManifest, assetsDir, configPath } = pkg;
  ensure(config && typeof config === 'object' && !Array.isArray(config), `${configPath} 必须是 JSON 对象`);
  ensure(typeof config.id === 'string' && config.id.trim(), 'trip.json 缺少非空 id');
  ensure(typeof config.title === 'string' && config.title.trim(), 'trip.json 缺少非空 title');
  validateMapConfig(config);
  ensure(Array.isArray(places) && places.length > 0, 'places.json 必须是至少包含一个地点的数组');
  ensure(Array.isArray(routes), 'routes.json 必须是数组');
  ensure(imageManifest && typeof imageManifest === 'object' && !Array.isArray(imageManifest), 'images.json 必须是对象');

  const placeIds = new Set();
  places.forEach((place, index) => {
    const label = `places.json[${index}]`;
    ensure(place && typeof place === 'object', `${label} 必须是对象`);
    ensure(typeof place.id === 'string' && place.id.trim(), `${label}.id 必须是非空字符串`);
    ensure(!placeIds.has(place.id), `地点 id 重复：${place.id}`);
    ensure(typeof place.name === 'string' && place.name.trim(), `${label}.name 必须是非空字符串`);
    ensure(typeof place.area === 'string' && place.area.trim(), `${label}.area 必须是非空字符串`);
    ensure(Number.isFinite(Number(place.lat)) && Number(place.lat) >= -90 && Number(place.lat) <= 90, `${label}.lat 必须在 -90 到 90 之间`);
    ensure(Number.isFinite(Number(place.lng)) && Number(place.lng) >= -180 && Number(place.lng) <= 180, `${label}.lng 必须在 -180 到 180 之间`);
    for (const field of ['stayMin', 'stayMax', 'recommendedStay']) {
      if (place[field] !== undefined) ensure(Number.isFinite(place[field]) && place[field] >= 15 && place[field] <= 1440,
        `${label}.${field} 应为 15 到 1440 分钟`);
    }
    if (place.stayMin && place.stayMax) ensure(place.stayMin <= place.stayMax, `${label} 的停留范围无效`);
    if (place.hours !== undefined) ensure(typeof place.hours === 'string' && place.hours.length <= 180, `${label}.hours 应为 180 字内的文本`);
    for (const field of ['hoursUrl', 'statusUrl']) {
      if (!place[field]) continue;
      ensure(URL.canParse(place[field]) && new URL(place[field]).protocol === 'https:', `${label}.${field} 需要有效的 HTTPS 链接`);
    }
    placeIds.add(place.id);
  });

  ensurePlaceId(config.defaultStart, 'trip.json.defaultStart', placeIds);
  ensurePlaceId(config.defaultEnd, 'trip.json.defaultEnd', placeIds);
  ensurePlaceIdList(config.endpointOrder, 'trip.json.endpointOrder', placeIds);
  if (config.offlineBase !== undefined) {
    ensure(config.offlineBase && typeof config.offlineBase === 'object' && !Array.isArray(config.offlineBase), 'trip.json.offlineBase 必须是对象');
    ensureAssetPath(config.offlineBase.src, assetsDir, 'trip.json.offlineBase');
    const bounds = config.offlineBase.bounds;
    ensure(Array.isArray(bounds) && bounds.length === 2
      && bounds.every((point) => Array.isArray(point) && point.length === 2 && point.every((value) => Number.isFinite(Number(value)))),
    'trip.json.offlineBase.bounds 必须是 [[南纬, 西经], [北纬, 东经]]');
  }

  for (const [placeId, entries] of Object.entries(imageManifest)) {
    ensure(placeIds.has(placeId), `images.json 包含不存在的地点 id：${placeId}`);
    ensure(Array.isArray(entries), `images.json.${placeId} 必须是数组`);
    entries.forEach((entry, index) => ensureAssetPath(entry?.src, assetsDir, `images.json.${placeId}[${index}]`));
  }

  const planner = config.planner && typeof config.planner === 'object' ? config.planner : {};
  const clusterRules = planner.clusterRules && typeof planner.clusterRules === 'object' ? planner.clusterRules : {};
  Object.entries(clusterRules).forEach(([area, rule]) => ensurePlaceId(rule?.anchorId, `planner.clusterRules.${area}.anchorId`, placeIds));
  const areaProfiles = planner.areaProfiles && typeof planner.areaProfiles === 'object' ? planner.areaProfiles : {};
  Object.entries(areaProfiles).forEach(([area, profile]) => {
    ensurePlaceId(profile?.entryAnchorId, `planner.areaProfiles.${area}.entryAnchorId`, placeIds);
    ensurePlaceId(profile?.exitAnchorId, `planner.areaProfiles.${area}.exitAnchorId`, placeIds);
    const startEntries = profile?.startAreaEntryAnchorIds && typeof profile.startAreaEntryAnchorIds === 'object'
      ? profile.startAreaEntryAnchorIds : {};
    Object.entries(startEntries).forEach(([startArea, id]) => ensurePlaceId(id, `planner.areaProfiles.${area}.startAreaEntryAnchorIds.${startArea}`, placeIds));
    for (const field of ['beforeWaypoints', 'beforeWaypointsIfStartArea', 'beforeWaypointsIfStartAreaDifferent', 'routeWaypoints', 'afterWaypoints']) {
      ensurePlaceIdList(profile?.[field], `planner.areaProfiles.${area}.${field}`, placeIds);
    }
  });
  return { places: places.length, routes: routes.length, images: Object.values(imageManifest).reduce((sum, entries) => sum + entries.length, 0) };
}

export function loadTripPackage(configArg, projectRoot = root, overrides = {}) {
  const resolved = resolveTripPackage(configArg, projectRoot, overrides);
  const placesPath = resolved.dataFile('places');
  ensure(fs.existsSync(placesPath), `找不到 places.json：${placesPath}`);
  const pkg = {
    ...resolved,
    places: readJson(placesPath),
    routes: readOptionalJson(resolved.dataFile('routes'), []),
    imageManifest: readOptionalJson(resolved.dataFile('images'), {})
  };
  validateTripPackage(pkg);
  return pkg;
}

const invokedPath = process.argv[1] && pathToFileURL(path.resolve(process.argv[1])).href;
if (invokedPath === import.meta.url) {
  const defaultConfig = path.join(root, 'examples', 'tibet-2027', 'trip.json');
  const configArg = process.argv[2] || defaultConfig;
  const pkg = loadTripPackage(configArg, root);
  const summary = validateTripPackage(pkg);
  console.log(`VALID ${path.relative(root, pkg.configPath)} · ${summary.places} places · ${summary.routes} route legs · ${summary.images} images`);
}
