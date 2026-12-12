#!/usr/bin/env node
// render-lab lean renderer: scene JSON -> SVG frames (d3-geo) -> resvg -> FFmpeg -> MP4
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { geoPath } from 'd3-geo';
import { Resvg } from '@resvg/resvg-js';
import { themes, quality } from './lib/theme.mjs';
import { loadPlate } from './lib/geo.mjs';
import { makeCamera } from './lib/camera.mjs';
import { drawLayer, esc, FONT } from './lib/layers.mjs';
import { prepare } from './lib/scene.mjs';

const ENGINE_VERSION = '0.1.0';
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : (args[i + 1]?.startsWith('--') || args[i + 1] === undefined ? true : args[i + 1]); };
const sceneArg = opt('scene', 'all');
const qName = opt('quality', 'draft');
const scenesDir = opt('scenes', 'scenes');
const outDir = opt('out', 'out');
const wantStills = args.includes('--stills');
const lintOnly = args.includes('--lint');
if (!quality[qName]) { console.error(`Unknown quality "${qName}". Use draft or final.`); process.exit(1); }
const Q = quality[qName];

const fontDir = path.dirname(require.resolve('@expo-google-fonts/inter/package.json'));
const fontFiles = ['400Regular', '600SemiBold', '700Bold'].map((w) => path.join(fontDir, w, `Inter_${w}.ttf`)).filter(fs.existsSync);

function frameSvg(scene, camera, t, W, H, settled) {
  const theme = themes[scene.theme], u = W / 1920;
  const proj = camera.at(t);
  const plate = loadPlate('50m');
  const p = geoPath(proj);
  const ctx = { W, H, u, theme, proj, path: p, plate, rects: [], labels: [], warnings: new Set() };
  // reserve the source line so nothing is placed on top of it
  const src = scene.source_line + (scene.schematic ? '  |  Schematic' : '');
  ctx.rects.push({ x: W - (src.length * 17 * u * 0.56) - 60 * u, y: H - 56 * u, w: src.length * 17 * u * 0.56 + 40 * u, h: 40 * u });
  const regionP = scene.layers.filter((l) => l.kind === 'region').reduce((m, l) => Math.max(m, Math.min(1, Math.max(0, (t - l.start) / 0.8))), 0);
  const landFill = regionP > 0 ? mix(theme.land, theme.landDim, regionP) : theme.land;
  let body = '';
  body += `<path d="${p(plate.land)}" fill="${landFill}"/>`;
  body += `<path d="${p(plate.borders)}" fill="none" stroke="${theme.border}" stroke-width="${(1.1 * u).toFixed(2)}"/>`;
  for (const l of scene.layers) body += drawLayer(l, ctx, t);
  for (const fn of ctx.labels) body += fn();
  body += `<text x="${(W - 36 * u).toFixed(1)}" y="${(H - 30 * u).toFixed(1)}" text-anchor="end" font-family="${FONT}" font-size="${(17 * u).toFixed(1)}" fill="${theme.sub}">${esc(src)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><radialGradient id="g" cx="50%" cy="50%" r="80%"><stop offset="0" stop-color="${theme.bg0}"/><stop offset="1" stop-color="${theme.bg1}"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`;
  return { svg, warnings: settled ? ctx.warnings : new Set() };
}
function mix(a, b, t) {
  const h = (x) => [1, 3, 5].map((i) => parseInt(x.slice(i, i + 2), 16));
  const A = h(a), B = h(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const rasterise = (svg, W) => new Resvg(svg, { fitTo: { mode: 'width', value: W },
  font: { fontFiles, loadSystemFonts: false, defaultFontFamily: FONT } }).render().asPng();

async function renderScene(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const { scene, errors, warnings } = prepare(raw, path.basename(file));
  warnings.forEach((w) => console.log('  warning:', w));
  if (errors.length) { errors.forEach((e) => console.error('  ERROR:', e)); return false; }
  if (lintOnly) { console.log(`  ok  ${scene.id}`); return true; }

  const hash = crypto.createHash('sha1').update(JSON.stringify([scene, qName, ENGINE_VERSION])).digest('hex').slice(0, 12);
  const mp4 = path.join(outDir, `${scene.id}.${qName}.mp4`), hashFile = mp4 + '.hash';
  if (fs.existsSync(mp4) && fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') === hash && !wantStills) {
    console.log(`  cached  ${scene.id}`); return true;
  }
  fs.mkdirSync(outDir, { recursive: true });
  const { w: W, h: H, fps } = Q;
  const camera = makeCamera(scene.camera, W, H);
  const n = Math.ceil(scene.motion * fps) + 1;
  const hold = scene.hold_seconds;
  const t0 = Date.now();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-vf', `tpad=stop_mode=clone:stop_duration=${hold},vignette=PI/6,noise=alls=${Q.grain}:allf=t,format=yuv420p`,
    '-c:v', 'libx264', '-preset', Q.preset, '-crf', String(Q.crf), ...Q.rate, '-movflags', '+faststart', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => { ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg failed ' + c)))); ff.on('error', rej); });
  const stillAt = new Set(wantStills ? [Math.floor(n * 0.25), Math.floor(n * 0.6), n - 1] : []);
  const allWarn = new Set();
  for (let i = 0; i < n; i++) {
    const t = Math.min(i / fps, scene.motion);
    const { svg, warnings: fw } = frameSvg(scene, camera, t, W, H, i === n - 1);
    fw.forEach((x) => allWarn.add(x));
    const png = rasterise(svg, W);
    if (stillAt.has(i)) { fs.mkdirSync(path.join(outDir, 'stills'), { recursive: true }); fs.writeFileSync(path.join(outDir, 'stills', `${scene.id}_${i}.png`), png); }
    if (!ff.stdin.write(png)) await new Promise((r) => ff.stdin.once('drain', r));
  }
  ff.stdin.end();
  await done;
  fs.writeFileSync(hashFile, hash);
  const sec = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`  rendered ${scene.id}: ${n} motion frames + ${hold}s hold, ${W}x${H}@${fps}, ${sec}s (${(n / sec).toFixed(1)} fps)`);
  allWarn.forEach((x) => console.log('  warning:', x));
  return true;
}

const files = fs.readdirSync(scenesDir).filter((f) => f.endsWith('.json')).sort()
  .filter((f) => sceneArg === 'all' || f === sceneArg + '.json' || f === sceneArg);
if (!files.length) { console.error(`No scene found for "${sceneArg}" in ${scenesDir}/`); process.exit(1); }
console.log(`render-lab ${ENGINE_VERSION}  quality=${qName}  scenes=${files.length}${lintOnly ? '  (lint only)' : ''}`);
let ok = true;
for (const f of files) { console.log(f); ok = (await renderScene(path.join(scenesDir, f))) && ok; }
process.exit(ok ? 0 : 1);
