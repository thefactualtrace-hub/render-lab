#!/usr/bin/env node
// Sanity-checks data/stadiums.json.
//  1. the stadium must sit near its stated city (Natural Earth populated places)
//  2. optional: compare with independent lists (CSV with a name column and lat/lon columns)
// Writes status/checks back into data/stadiums.json and prints a report. Never upgrades to "verified": that is manual.
// Usage: node tools/check-stadiums.mjs [--ext listA.csv,listB.csv] [--write]
import fs from 'fs';
import { norm, distKm, placeIndex } from '../engine/lib/gazetteer.mjs';

const args = process.argv.slice(2);
const opt = (n, d) => { const i = args.indexOf('--' + n); return i < 0 ? d : args[i + 1]; };
const file = 'data/stadiums.json';
const db = JSON.parse(fs.readFileSync(file, 'utf8'));
const { idx } = placeIndex();

function parseCsv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (const ch of text.replace(/\r/g, '')) {
    if (ch === '"') q = !q; else if (ch === ',' && !q) { row.push(cur); cur = ''; } else if (ch === '\n' && !q) { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch;
  }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  const head = rows.shift().map((h) => h.trim().toLowerCase());
  return rows.filter((r) => r.length === head.length).map((r) => Object.fromEntries(r.map((v, i) => [head[i], v.trim()])));
}
const STOP = new Set(['stadium', 'stade', 'estadio', 'estadi', 'arena', 'park', 'de', 'del', 'da', 'do', 'the', 'fc', 'cf', 'stadion']);
const key = (s) => norm(s).split(' ').filter((w) => w && !STOP.has(w)).join(' ');

const ext = [];
for (const f of (opt('ext', '') || '').split(',').filter(Boolean)) {
  for (const r of parseCsv(fs.readFileSync(f, 'utf8'))) {
    const lat = parseFloat(r.latitude ?? r.lat), lon = parseFloat(r.longitude ?? r.lon);
    const name = r.stadium ?? r.name; if (!name || isNaN(lat) || isNaN(lon)) continue;
    ext.push({ list: f.split('/').pop(), key: key(name), name, lat, lon });
  }
}

const flags = [], report = [];
for (const s of db.stadiums) {
  s.checks = [];
  // 1. city sanity
  const cands = (idx.get(norm(s.city)) || []).filter((r) => r[2] === s.country || r[3] === s.country);
  if (!cands.length) { s.checks.push('city-not-found'); flags.push(`${s.name}: city "${s.city}" not in places list`); }
  else {
    const d = Math.min(...cands.map((c) => distKm([s.lon, s.lat], [c[5], c[4]])));
    if (d > 45) { s.checks.push(`far-from-city:${d.toFixed(0)}km`); flags.push(`${s.name}: ${d.toFixed(0)} km from ${s.city}`); } else s.checks.push(`near-city:${d.toFixed(0)}km`);
  }
  // 2. independent lists
  const myKeys = [s.name, ...(s.aliases || [])].map(key).filter(Boolean);
  const matches = ext.filter((e) => myKeys.some((k) => k === e.key) && distKm([s.lon, s.lat], [e.lon, e.lat]) < 80);
  for (const m of matches) {
    const d = distKm([s.lon, s.lat], [m.lon, m.lat]);
    s.checks.push(`${m.list}:${d.toFixed(2)}km`);
    if (d > 2.5) flags.push(`${s.name}: differs ${d.toFixed(1)} km from ${m.list} (${m.name})`);
  }
  const ok = !s.checks.some((c) => c.startsWith('far-') || c === 'city-not-found');
  const agree = matches.some((m) => distKm([s.lon, s.lat], [m.lon, m.lat]) <= 1.5);
  if (s.status !== 'verified') s.status = ok && agree ? 'cross-checked' : 'approximate';
  report.push(`${s.status.padEnd(14)} ${s.name}  [${s.checks.join(', ')}]`);
}
const n = (st) => db.stadiums.filter((s) => s.status === st).length;
console.log(report.join('\n'));
console.log(`\n${db.stadiums.length} stadiums: ${n('verified')} verified, ${n('cross-checked')} cross-checked, ${n('approximate')} approximate`);
console.log(flags.length ? '\nFLAGS TO REVIEW:\n' + flags.join('\n') : '\nNo flags.');
if (args.includes('--write')) { fs.writeFileSync(file, JSON.stringify(db, null, 1)); console.log('\nwritten to ' + file); }
