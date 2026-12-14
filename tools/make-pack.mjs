#!/usr/bin/env node
// Builds a small country detail pack from Natural Earth (public domain) GeoJSON files.
// Usage: node tools/make-pack.mjs --admin1 admin1.geojson --units units.geojson --codes ZAF,GBR [--weight 3e-6] [--out packs]
import fs from 'fs';
import path from 'path';
import { topology } from 'topojson-server';
import { presimplify, simplify } from 'topojson-simplify';
import { quantize } from 'topojson-client';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const admin1 = JSON.parse(fs.readFileSync(opt('admin1'), 'utf8'));
const units = JSON.parse(fs.readFileSync(opt('units'), 'utf8'));
const codes = opt('codes', '').split(',').filter(Boolean);
const weight = Number(opt('weight', '2e-6'));
const outDir = opt('out', 'packs');
// Countries whose football-relevant sub-units come from the map-units file, not admin-1 (for example England, Scotland, Wales).
const USE_UNITS = new Set(['GBR']);
fs.mkdirSync(outDir, { recursive: true });

const slim = (f, kind) => ({ type: 'Feature', geometry: f.geometry, properties: { name: kind === 'unit' ? (f.properties.NAME_LONG || f.properties.NAME) : f.properties.name, kind } });

for (const code of codes) {
  const unitF = units.features.filter((f) => f.properties.ADM0_A3 === code && USE_UNITS.has(code)).map((f) => slim(f, 'unit'));
  const admF = USE_UNITS.has(code) ? [] : admin1.features.filter((f) => f.properties.adm0_a3 === code).map((f) => slim(f, 'admin1'));
  if (!unitF.length && !admF.length) { console.log(`${code}: nothing found, skipped`); continue; }
  const objects = {};
  if (unitF.length) objects.units = { type: 'FeatureCollection', features: unitF };
  if (admF.length) objects.admin1 = { type: 'FeatureCollection', features: admF };
  let topo = topology(objects);          // unquantized: weights below are in square degrees
  topo = presimplify(topo);
  topo = simplify(topo, weight);
  topo = quantize(topo, 1e5);
  topo.meta = { code, source: 'Natural Earth 10m admin-1 states and provinces, and admin-0 map units (public domain)', weight };
  const file = path.join(outDir, `${code}.json`);
  fs.writeFileSync(file, JSON.stringify(topo));
  console.log(`${code}: ${(unitF.length + admF.length)} features, ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
}
