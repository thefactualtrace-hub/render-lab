import { loadPlate, aliases, resolveRegion, loadPack, availablePacks } from './geo.mjs';
import { themes } from './theme.mjs';
import { layerEnd } from './layers.mjs';
import { fitView } from './camera.mjs';
import { resolveLocation } from './gazetteer.mjs';
import { validateBlocks, blockEnd } from './blocks.mjs';
import { geoInterpolate } from 'd3-geo';

const KINDS = ['route', 'pin', 'region', 'caption', 'flow', 'network'];
const isLonLat = (p) => Array.isArray(p) && p.length === 2 && p[0] >= -180 && p[0] <= 180 && p[1] >= -90 && p[1] <= 90;

// Returns { scene, errors[], warnings[] }. Errors stop the render; warnings are printed.
export function prepare(raw, file = 'scene') {
  const errors = [], warnings = [];
  const s = JSON.parse(JSON.stringify(raw));
  const err = (m) => errors.push(`${file}: ${m}`);

  // Lookups: any "at", "from", "to" or "center" can be "city:Durban" or "stadium:Anfield"; label:true uses the place name.
  const warnOnce = new Set();
  const lookup = (spec, where) => {
    const r = resolveLocation(spec);
    if (r.error) { err(`${where}: ${r.error}`); return null; }
    if (r.warn && !warnOnce.has(r.warn)) { warnOnce.add(r.warn); warnings.push(`${file}: ${r.warn}`); }
    return r;
  };
  const walk = (o, where) => {
    if (Array.isArray(o)) return o.forEach((x, i) => walk(x, `${where}[${i}]`));
    if (!o || typeof o !== 'object') return;
    for (const k of Object.keys(o)) {
      const v = o[k];
      if (['at', 'from', 'to', 'center'].includes(k) && typeof v === 'string') {
        const r = lookup(v, `${where}.${k}`);
        if (r) { o[k] = r.lonlat; if (k === 'at' && o.label === true) o.label = r.name; }
        else { o[k] = [0, 0]; if (o.label === true) o.label = '?'; }  // placeholder so one bad lookup gives one error
      } else if (k === 'fit' && Array.isArray(v)) {
        o[k] = v.map((x, i) => (typeof x === 'string' && /^(city|stadium):/i.test(x) ? (lookup(x, `${where}.fit[${i}]`)?.lonlat ?? x) : x));
      } else walk(v, `${where}.${k}`);
    }
  };
  walk(s.camera, 'camera'); walk(s.layers, 'layers');
  const bad = (s.layers || []).findIndex((l) => l && l.label === true);
  if (bad >= 0) err(`layers[${bad}].label is true but "at" is not a city: or stadium: lookup, so there is no name to show`);
  if (!s.id || !/^[A-Za-z0-9_-]+$/.test(s.id)) err('"id" is required (letters, numbers, _ and - only)');
  if (!['map', 'graphic'].includes(s.type)) err('"type" must be "map" or "graphic"');
  s.theme = s.theme || 'night';
  if (!themes[s.theme]) err(`unknown theme "${s.theme}" (use ${Object.keys(themes).join(', ')})`);
  s.hold_seconds = s.hold_seconds ?? 1.5;
  if (!s.source_line) err('"source_line" is required: every map carries a visible source line');
  if (s.type === 'graphic') {
    validateBlocks(s, err, (m) => warnings.push(`${file}: ${m}`));
    s.layers = [];
    s.motion = Math.max(...(Array.isArray(s.blocks) ? s.blocks : []).map(blockEnd), 0.5) + 0.2;
    return { scene: s, errors, warnings };
  }
  if (!Array.isArray(s.camera) || !s.camera.length) err('"camera" needs at least one keyframe {t, center:[lon,lat], zoom} or {t, fit:[[lon,lat],...]}');
  else s.camera.forEach((k, i) => {
    if (typeof k.t !== 'number') err(`camera[${i}].t must be a number of seconds`);
    if (k.fit) {
      const pts = [];
      (Array.isArray(k.fit) ? k.fit : []).forEach((f) => {
        if (isLonLat(f)) pts.push(f);
        else if (f === 'pins') (s.layers || []).filter((l) => l.kind === 'pin' && isLonLat(l.at)).forEach((l) => pts.push(l.at));
        else if (f === 'routes') (s.layers || []).filter((l) => l.kind === 'route' && isLonLat(l.from) && isLonLat(l.to)).forEach((l) => {
          const g = geoInterpolate(l.from, l.to); for (let j = 0; j <= 12; j++) pts.push(g(j / 12)); });
        else if (f === 'flows') (s.layers || []).filter((l) => l.kind === 'flow').forEach((l) => (l.flows || []).forEach((x) => { if (isLonLat(x.from) && isLonLat(x.to)) pts.push(x.from, x.to); }));
        else if (f === 'nodes') (s.layers || []).filter((l) => l.kind === 'network').forEach((l) => (l.nodes || []).forEach((n) => { if (isLonLat(n.at)) pts.push(n.at); }));
        else err(`camera[${i}].fit items must be [longitude, latitude], "pins", "routes", "flows" or "nodes"`);
      });
      if (!pts.length) err(`camera[${i}].fit found no points`);
      else Object.assign(k, fitView(pts, 16 / 9, k.pad ?? 0.18));
    } else {
      if (!isLonLat(k.center)) err(`camera[${i}].center must be [longitude, latitude] (longitude first)`);
      if (typeof k.zoom !== 'number' || k.zoom < 0 || k.zoom > 9) err(`camera[${i}].zoom must be 0 to 9 (0 = whole world)`);
    }
    const lim = s.detail?.length ? 7.5 : 5.6;
    if (typeof k.zoom === 'number' && k.zoom > lim) warnings.push(`${file}: camera[${i}] zoom ${k.zoom.toFixed(1)} is deeper than the data supports (limit ${lim}${s.detail?.length ? '' : '; add a country detail pack with "detail" to go deeper'})`);
  });
  const plate = loadPlate('50m');
  if (s.detail !== undefined && !Array.isArray(s.detail)) err('"detail" must be a list of 3-letter country codes, for example ["ZAF", "GBR"]');
  const packs = (Array.isArray(s.detail) ? s.detail : []).map((c) => {
    const p = loadPack(c);
    if (!p) err(`detail pack "${c}" not found. Available: ${availablePacks().join(', ') || 'none (if you expected some, the packs folder is missing: upload it from the latest render-lab.zip)'}. Ask Claude to build a new one.`);
    return p;
  }).filter(Boolean);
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
      else l.names.forEach((n) => { if (!resolveRegion(plate, packs, n)) err(`${at}: "${n}" not found. Countries use the dataset spelling, e.g. "S. Sudan", "Dem. Rep. Congo", "United States of America". Known short names: ${Object.keys(aliases).join(', ')}. Regions inside a country need that country in "detail" (for example England needs "GBR"); use "ZAF:Gauteng" if a name clashes with a country.`); });
    }
    if (l.kind === 'caption' && !l.text) err(`${at}.text is required`);
    if (l.state && !['before', 'after'].includes(l.state)) err(`${at}.state must be "before" or "after"`);
    if (l.kind === 'flow') {
      if (!Array.isArray(l.flows) || !l.flows.length) err(`${at}.flows must be a list of {from, to, value, label}`);
      else l.flows.forEach((f, j) => { if (!isLonLat(f.from) || !isLonLat(f.to)) err(`${at}.flows[${j}] needs from and to as [longitude, latitude]`); });
    }
    if (l.kind === 'network') {
      if (!Array.isArray(l.nodes) || l.nodes.length < 2) err(`${at}.nodes needs at least two nodes {id, at, label}`);
      else {
        const ids = new Set();
        l.nodes.forEach((n, j) => { if (!n.id || ids.has(n.id)) err(`${at}.nodes[${j}].id must be unique and present`); ids.add(n.id); if (!isLonLat(n.at)) err(`${at}.nodes[${j}].at must be [longitude, latitude]`); });
        (l.links || []).forEach((k, j) => { if (!ids.has(k.a) || !ids.has(k.b)) err(`${at}.links[${j}] must use node ids that exist (${[...ids].join(', ')})`); });
      }
    }
  });
  s.layers = s.layers || [];
  if (s.swipe) {
    if (typeof s.swipe.start !== 'number' || typeof s.swipe.end !== 'number' || s.swipe.end <= s.swipe.start) err('"swipe" needs start and end (seconds), end later than start');
    if (!s.layers.some((l) => l.state === 'before') || !s.layers.some((l) => l.state === 'after')) warnings.push(`${file}: a swipe needs layers marked "state": "before" and "state": "after"`);
  }
  s.motion = Math.max(s.camera?.[s.camera.length - 1]?.t || 0, ...s.layers.map(layerEnd), s.swipe?.end || 0, 0.5) + 0.2;
  if (s.schematic) warnings.push(`${file}: marked schematic, a "Schematic" tag will be shown on screen`);
  return { scene: s, errors, warnings };
}
