import fs from 'fs';
import path from 'path';

export const DATA_DIR = process.env.RENDER_LAB_DATA || path.resolve('data');
export const norm = (s) => String(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
let _places = null, _stadiums = null;

function places() {
  if (_places) return _places;
  const f = path.join(DATA_DIR, 'places.json');
  const rows = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).rows : [];
  const idx = new Map();
  for (const r of rows) for (const k of new Set([norm(r[0]), norm(r[1])])) { if (!idx.has(k)) idx.set(k, []); idx.get(k).push(r); }
  return (_places = { rows, idx });
}

export function stadiums() {
  if (_stadiums) return _stadiums;
  const f = path.join(DATA_DIR, 'stadiums.json');
  const list = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')).stadiums : [];
  const idx = new Map();
  for (const s of list) for (const k of new Set([s.id, norm(s.name), ...(s.aliases || []).map(norm)])) idx.set(k, s);
  return (_stadiums = { list, idx });
}

// "city:Durban", "city:Birmingham,GBR", "stadium:Anfield"
// -> { lonlat, name, note?, warn? } or { error }
export function resolveLocation(spec) {
  if (!fs.existsSync(path.join(DATA_DIR, 'places.json'))) return { error: 'the data folder is missing from the repository (data/places.json). Upload the data folder from the latest render-lab.zip.' };
  const m = /^(city|stadium):\s*(.+)$/i.exec(spec.trim());
  if (!m) return { error: `"${spec}" is not a coordinate. Use [longitude, latitude], "city:Name" or "stadium:Name"` };
  const kind = m[1].toLowerCase(), body = m[2].trim();
  if (kind === 'stadium') {
    const { idx, list } = stadiums();
    const hit = idx.get(norm(body)) || idx.get(body);
    if (hit) return { lonlat: [hit.lon, hit.lat], name: hit.name, warn: hit.status === 'verified' ? null : `stadium "${hit.name}" position is ${hit.status === 'cross-checked' ? 'cross-checked against an independent list (within about 1.5 km)' : 'approximate (about 1 to 3 km)'}. Fine for wide views; confirm it before a close-up.` };
    const q = norm(body), lim = Math.max(2, Math.round(q.length * 0.25));
    const sug = [...new Set(list.filter((s) => norm(s.name).includes(q) || q.split(' ').every((w) => norm(s.name + ' ' + (s.aliases || []).join(' ')).includes(w)) || [s.name, ...(s.aliases || [])].some((n) => lev(norm(n), q) <= lim)).map((s) => s.name))].slice(0, 6);
    return { error: `stadium "${body}" not found.${sug.length ? ' Did you mean: ' + sug.join('; ') + '?' : ''} Ask Claude to add it.` };
  }
  const [nameRaw, countryRaw] = body.split(',').map((x) => x.trim());
  const { idx } = places();
  let hits = idx.get(norm(nameRaw)) || [];
  if (countryRaw) { const c = countryRaw.toUpperCase(); hits = hits.filter((r) => r[2] === c || r[3] === c); }
  if (!hits.length) return { error: `city "${nameRaw}"${countryRaw ? ' in ' + countryRaw : ''} not found in the populated places list (about 7,300 cities and towns). Check the spelling or give coordinates.` };
  hits = [...hits].sort((a, b) => b[6] - a[6]);
  const pick = hits[0];
  let warn = null;
  const sameCountry = hits.every((h) => h[2] === hits[0][2]);
  if (hits.length > 1 && sameCountry) warn = `"${nameRaw}" matches ${hits.length} places in ${pick[2]}; using the most populous (${pick[6].toLocaleString('en')}, ${pick[7] || 'no region listed'}). Give coordinates to choose another.`;
  else if (hits.length > 1) warn = `"${nameRaw}" matches ${hits.length} places; using ${pick[0]}, ${pick[2]} (${hits.map((h) => h[2] + ' ' + h[6].toLocaleString('en')).join('; ')}). Add the country, for example city:${nameRaw},${hits[1][2]}, to choose another.`;
  return { lonlat: [pick[5], pick[4]], name: pick[0], warn };
}

const lev = (a, b) => { const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); return d[a.length][b.length]; };

export function distKm(a, b) {
  const R = 6371, rad = (x) => (x * Math.PI) / 180;
  const dLat = rad(b[1] - a[1]), dLon = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
export const placeIndex = () => places();
