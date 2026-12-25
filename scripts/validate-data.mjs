import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadTripPackage, validateTripPackage } from './trip-data.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultConfig = path.join(root, 'examples', 'tibet-2027', 'trip.json');
const configArg = process.argv[2] || defaultConfig;
const pkg = loadTripPackage(configArg, root, {
  dataDir: process.argv[3],
  assetsDir: process.argv[4]
});
const summary = validateTripPackage(pkg);
console.log(`VALID ${path.relative(root, pkg.configPath)} · ${summary.places} places · ${summary.routes} route legs · ${summary.images} images`);
