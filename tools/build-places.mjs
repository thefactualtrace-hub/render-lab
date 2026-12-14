#!/usr/bin/env node
// Builds data/places.json from Natural Earth "populated places simple" (public domain).
// Usage: node tools/build-places.mjs --in places.geojson [--out data/places.json]
import fs from 'fs';
const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const gj = JSON.parse(fs.readFileSync(opt('in'), 'utf8'));
// compact rows: [name, asciiName, ISO3, ISO2, lat, lon, population, region]
const rows = gj.features.map((f) => {
  const p = f.properties;
  return [p.name, p.nameascii, p.adm0_a3, p.iso_a2, +p.latitude.toFixed(4), +p.longitude.toFixed(4), p.pop_max || 0, p.adm1name || ''];
});
const out = opt('out', 'data/places.json');
fs.writeFileSync(out, JSON.stringify({ source: 'Natural Earth 10m populated places simple (public domain)', fields: ['name', 'ascii', 'iso3', 'iso2', 'lat', 'lon', 'pop', 'region'], rows }));
console.log(`${rows.length} places, ${(fs.statSync(out).size / 1024).toFixed(0)} KB -> ${out}`);
