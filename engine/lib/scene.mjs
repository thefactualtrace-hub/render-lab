import { loadPlate, aliases, resolveCountry } from './geo.mjs';
import { themes } from './theme.mjs';
import { layerEnd } from './layers.mjs';
import { fitView } from './camera.mjs';
import { geoInterpolate } from 'd3-geo';

const KINDS = ['route', 'pin', 'region', 'caption'];
const isLonLat = (p) => Array.isArray(p) && p.length === 2 && p[0] >= -180 && p[0] <= 180 && p[1] >= -90 && p[1] <= 90;

// Returns { scene, errors[], warnings[] }. Errors stop the render; warnings are printed.
export function prepare(raw, file = 'scene') {
  const errors = [], warnings = [];
  const s = JSON.parse(JSON.stringify(raw));
  const err = (m) => errors.push(`${file}: ${m}`);
  if (!s.id || !/^[A-Za-z0-9_-]+$/.test(s.id)) err('"id" is required (letters, numbers, _ and - only)');
  if (s.type !== 'map') err('"type" must be "map" (only map scenes exist so far)');
  s.theme = s.theme || 'night';
  if (!themes[s.theme]) err(`unknown theme "${s.theme}" (use ${Object.keys(themes).join(', ')})`);
  s.hold_seconds = s.hold_seconds ?? 1.5;
  if (!s.source_line) err('"source_line" is required: every map carries a visible source line');
  if (!Array.isArray(s.camera) || !s.camera.length) err('"camera" needs at least one keyframe {t, center:[lon,lat], zoom} or {t, fit:[[lon,lat],...]}');
  else s.camera.forEach((k, i) => {
    if (typeof k.t !== 'number') err(`camera[${i}].t must be a number of seconds`);
    if (k.fit) {
      const pts = [];
      (Array.isArray(k.fit) ? k.fit : []).forEach((f) => {
        if (isLonLat(f)) pts.push(f);
        else if (f === 'pins') (raw.layers || []).filter((l) => l.kind === 'pin' && isLonLat(l.at)).forEach((l) => pts.push(l.at));
        else if (f === 'routes') (raw.layers || []).filter((l) => l.kind === 'route' && isLonLat(l.from) && isLonLat(l.to)).forEach((l) => {
          const g = geoInterpolate(l.from, l.to); for (let j = 0; j <= 12; j++) pts.push(g(j / 12)); });
        else err(`camera[${i}].fit items must be [longitude, latitude], "pins" or "routes"`);
      });
      if (!pts.length) err(`camera[${i}].fit found no points`);
      else Object.assign(k, fitView(pts, 16 / 9, k.pad ?? 0.18));
    } else {
      if (!isLonLat(k.center)) err(`camera[${i}].center must be [longitude, latitude] (longitude first)`);
      if (typeof k.zoom !== 'number' || k.zoom < 0 || k.zoom > 9) err(`camera[${i}].zoom must be 0 to 9 (0 = whole world)`);
    }
    if (typeof k.zoom === 'number' && k.zoom > 5.6) warnings.push(`${file}: camera[${i}] zoom ${k.zoom.toFixed(1)} is deeper than country-level data supports; borders inside countries will be missing until a country detail pack exists`);
  });
  const plate = loadPlate('50m');
  (s.layers || []).forEach((l, i) => {
    const at = `layers[${i}]`;
    if (!KINDS.includes(l.kind)) return err(`${at}.kind "${l.kind}" is not one of ${KINDS.join(', ')}`);
    if (typeof l.start !== 'number') err(`${at}.start (seconds) is required`);
    if (l.kind === 'route') {
      if (!isLonLat(l.from) || !isLonLat(l.to)) err(`${at} needs from and to as [longitude, latitude]`);
      if (typeof l.end !== 'number' || l.end <= l.start) err(`${at}.end must be later than start`);
    }
    if (l.kind === 'pin' && !isLonLat(l.at)) err(`${at}.at must be [longitude, latitude]`);
    if (l.kind === 'region') {
      if (!Array.isArray(l.names) || !l.names.length) err(`${at}.names must be a list of country names`);
      else l.names.forEach((n) => { if (!resolveCountry(plate, n)) err(`${at}: country "${n}" not found. Try the dataset spelling, e.g. "S. Sudan", "Dem. Rep. Congo", "United States of America". Known short names: ${Object.keys(aliases).join(', ')}`); });
    }
    if (l.kind === 'caption' && !l.text) err(`${at}.text is required`);
  });
  s.layers = s.layers || [];
  s.motion = Math.max(s.camera?.[s.camera.length - 1]?.t || 0, ...s.layers.map(layerEnd), 0.5) + 0.2;
  if (s.schematic) warnings.push(`${file}: marked schematic, a "Schematic" tag will be shown on screen`);
  return { scene: s, errors, warnings };
}
