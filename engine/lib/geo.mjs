import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import { feature, mesh } from 'topojson-client';
const require = createRequire(import.meta.url);
const cache = {};

export function loadPlate(res = '50m') {
  if (cache[res]) return cache[res];
  const topo = require(`world-atlas/countries-${res}.json`);
  const countries = feature(topo, topo.objects.countries).features;
  const borders = mesh(topo, topo.objects.countries, (a, b) => a !== b);
  const land = feature(topo, topo.objects.land);
  const byName = new Map(countries.map((c) => [c.properties.name, c]));
  return (cache[res] = { countries, borders, land, byName });
}

// Common names -> the names used by the Natural Earth based dataset.
export const aliases = {
  'USA': 'United States of America', 'United States': 'United States of America', 'US': 'United States of America',
  'UK': 'United Kingdom', 'DR Congo': 'Dem. Rep. Congo', 'DRC': 'Dem. Rep. Congo',
  'Democratic Republic of the Congo': 'Dem. Rep. Congo', 'Ivory Coast': "Côte d'Ivoire",
  'Czech Republic': 'Czechia', 'South Sudan': 'S. Sudan', 'Central African Republic': 'Central African Rep.',
  'Bosnia and Herzegovina': 'Bosnia and Herz.', 'Dominican Republic': 'Dominican Rep.',
  'Eswatini': 'eSwatini', 'Swaziland': 'eSwatini', 'Equatorial Guinea': 'Eq. Guinea',
  'North Macedonia': 'Macedonia', 'Western Sahara': 'W. Sahara', 'Russia': 'Russia'
};

// ---- country detail packs (packs/<ISO3>.json, built by tools/make-pack.mjs) ----
export const PACK_DIR = process.env.RENDER_LAB_PACKS || path.resolve('packs');
export function availablePacks() {
  try { return fs.readdirSync(PACK_DIR).filter((f) => f.endsWith('.json')).map((f) => f.slice(0, -5)).sort(); } catch { return []; }
}
const packCache = {};
export function loadPack(code) {
  if (packCache[code]) return packCache[code];
  const file = path.join(PACK_DIR, `${code}.json`);
  if (!fs.existsSync(file)) return null;
  const topo = JSON.parse(fs.readFileSync(file, 'utf8'));
  const features = new Map();
  for (const key of ['units', 'admin1']) if (topo.objects[key]) feature(topo, topo.objects[key]).features.forEach((f) => features.set(f.properties.name, f));
  const inner = topo.objects.units || topo.objects.admin1;
  return (packCache[code] = { code, features, internal: mesh(topo, inner, (a, b) => a !== b) });
}

// Countries first, then sub-national units from loaded packs. "ZAF:Gauteng" forces a pack lookup.
export function resolveRegion(plate, packs, name) {
  if (name.includes(':')) {
    const [code, n] = name.split(':');
    const pack = packs.find((p) => p.code === code);
    return pack?.features.get(n) || null;
  }
  return resolveCountry(plate, name) || packs.map((p) => p.features.get(name)).find(Boolean) || null;
}

export function resolveCountry(plate, name) {
  const n = aliases[name] || name;
  return plate.byName.get(n) || null;
}
