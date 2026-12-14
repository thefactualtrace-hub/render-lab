#!/usr/bin/env node
// render-lab lean renderer: scene JSON -> SVG frames (d3-geo) -> resvg -> FFmpeg -> MP4
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { spawn } from 'child_process';
import { createRequire } from 'module';
import { geoPath } from 'd3-geo';
import { Resvg } from '@resvg/resvg-js';
import { themes, quality, clamp, easeInOut } from './lib/theme.mjs';
import { loadPlate, loadPack } from './lib/geo.mjs';
import { makeCamera } from './lib/camera.mjs';
import { drawLayer, esc, FONT } from './lib/layers.mjs';
import { prepare } from './lib/scene.mjs';
import { drawBlocks } from './lib/blocks.mjs';

const ENGINE_VERSION = '0.7.0';
const require = createRequire(import.meta.url);
const args = process.argv.slice(2);
const opt = (name, def) => { const i = args.indexOf('--' + name); return i < 0 ? def : (args[i + 1]?.startsWith('--') || args[i + 1] === undefined ? true : args[i + 1]); };
const sceneArg = opt('scene', 'all');
const qName = opt('quality', 'draft');
const scenesDir = opt('scenes', 'scenes');
const outDir = opt('out', 'out');
const wantStills = args.includes('--stills');
const lintOnly = args.includes('--lint');
const previewOnly = args.includes('--preview');
const themeOverride = opt('theme', null);
if (!quality[qName]) { console.error(`Unknown quality "${qName}". Use draft or final.`); process.exit(1); }
const Q = quality[qName];

// Guard: a repository whose package.json is older than the engine will miss dependencies. Say so plainly.
try {
  const pkgVersion = JSON.parse(fs.readFileSync('package.json', 'utf8')).version;
  if (pkgVersion !== ENGINE_VERSION) {
    console.error(`\nSETUP PROBLEM: package.json is version ${pkgVersion} but the engine is version ${ENGINE_VERSION}.\nUpload package.json and package-lock.json from the latest render-lab.zip (Add file > Upload files, same names replace the old ones), plus the data, packs, engine, scenes, recipes and tools folders.\n`);
    process.exit(1);
  }
} catch (e) { console.error('Could not read package.json in the repository root: ' + e.message); process.exit(1); }

const fontDir = path.dirname(require.resolve('@expo-google-fonts/inter/package.json'));
const fontFiles = ['400Regular', '600SemiBold', '700Bold'].map((w) => path.join(fontDir, w, `Inter_${w}.ttf`)).filter(fs.existsSync);
const monoDir = path.dirname(require.resolve('@expo-google-fonts/roboto-mono/package.json'));
const serifDir = path.dirname(require.resolve('@expo-google-fonts/newsreader/package.json'));
for (const w of ['400Regular', '600SemiBold', '600SemiBold_Italic']) { const f = path.join(serifDir, w, `Newsreader_${w}.ttf`); if (fs.existsSync(f)) fontFiles.push(f); }
const xb = path.join(fontDir, '800ExtraBold', 'Inter_800ExtraBold.ttf'); if (fs.existsSync(xb)) fontFiles.push(xb);
for (const w of ['400Regular', '700Bold']) { const f = path.join(monoDir, w, `RobotoMono_${w}.ttf`); if (fs.existsSync(f)) fontFiles.push(f); }

function drawState(scene, state, proj, t, W, H, settled) {
  const theme = themes[scene.theme], u = W / 1920, plate = loadPlate('50m'), p = geoPath(proj);
  const packs = (scene.detail || []).map(loadPack).filter(Boolean);
  const ctx = { W, H, u, theme, proj, path: p, plate, packs, rects: [], labels: [], warnings: new Set() };
  const src = sourceText(scene);
  // reserve the source line so nothing is placed on top of it
  ctx.rects.push({ x: W - (src.length * 17 * u * 0.56) - 60 * u, y: H - 56 * u, w: src.length * 17 * u * 0.56 + 40 * u, h: 40 * u });
  const layers = scene.layers.filter((l) => !state || !l.state || l.state === state);
  const regionP = layers.filter((l) => l.kind === 'region').reduce((m, l) => Math.max(m, Math.min(1, Math.max(0, (t - l.start) / 0.8))), 0);
  const landFill = regionP > 0 ? mix(theme.land, theme.landDim, regionP) : theme.land;
  let body = `<path d="${p(plate.land)}" fill="${landFill}"/>`;
  body += `<path d="${p(plate.borders)}" fill="none" stroke="${theme.border}" stroke-width="${(1.1 * u).toFixed(2)}"/>`;
  const da = clamp((proj.zoom - (scene.detail_from_zoom ?? 2.6)) / 1.4);
  if (da > 0) for (const pk of packs) body += `<path d="${p(pk.internal)}" fill="none" stroke="${theme.border}" stroke-opacity="${(0.9 * da).toFixed(3)}" stroke-width="${(1.0 * u).toFixed(2)}" stroke-linejoin="round"/>`;
  for (const l of layers) body += drawLayer(l, ctx, t);
  for (const fn of ctx.labels) body += fn();
  return { body, warnings: settled ? ctx.warnings : new Set() };
}
const sourceText = (scene) => scene.source_line + (scene.schematic ? '  |  Schematic' : '');
const pill = (x, y, text, theme, u, anchor = 'start') => {
  const w = text.length * 24 * u * 0.58 + 28 * u, h = 44 * u, rx = anchor === 'end' ? x - w : x;
  return `<rect x="${rx.toFixed(1)}" y="${y.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(8 * u).toFixed(1)}" fill="${theme.pill}" fill-opacity="0.88" stroke="${theme.accent}" stroke-opacity="0.7" stroke-width="${(1.5 * u).toFixed(1)}"/>` +
    `<text x="${(rx + 14 * u).toFixed(1)}" y="${(y + h / 2 + 8.5 * u).toFixed(1)}" font-family="${FONT}" font-weight="600" font-size="${(24 * u).toFixed(1)}" fill="${theme.text}">${esc(text)}</text>`;
};

function graphicSvg(scene, t, W, H, settled) {
  const theme = themes[scene.theme], u = W / 1920;
  const ctx = { W, H, u, theme, rects: [], labels: [], warnings: new Set() };
  const src = sourceText(scene);
  ctx.rects.push({ x: W - (src.length * 17 * u * 0.56) - 60 * u, y: H - 56 * u, w: src.length * 17 * u * 0.56 + 40 * u, h: 40 * u });
  let body = drawBlocks(scene, ctx, t);
  for (const fn of ctx.labels) body += fn();
  body += `<text x="${(W - 36 * u).toFixed(1)}" y="${(H - 30 * u).toFixed(1)}" text-anchor="end" font-family="${FONT}" font-size="${(17 * u).toFixed(1)}" fill="${theme.sub}">${esc(src)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><radialGradient id="g" cx="50%" cy="50%" r="80%"><stop offset="0" stop-color="${theme.bg0}"/><stop offset="1" stop-color="${theme.bg1}"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`;
  return { svg, warnings: settled ? ctx.warnings : new Set() };
}

function frameSvg(scene, camera, t, W, H, settled) {
  const theme = themes[scene.theme], u = W / 1920;
  const proj = camera.at(t);
  const warnings = new Set();
  let body;
  if (scene.swipe) {
    const sw = scene.swipe, p = easeInOut(clamp((t - sw.start) / (sw.end - sw.start)));
    const x = Math.max(0.01, W * p);
    const b = drawState(scene, 'before', proj, t, W, H, settled), a = drawState(scene, 'after', proj, t, W, H, settled);
    b.warnings.forEach((m) => warnings.add(m)); a.warnings.forEach((m) => warnings.add(m));
    body = `<defs><clipPath id="cb"><rect x="${x.toFixed(1)}" y="0" width="${(W - x + 1).toFixed(1)}" height="${H}"/></clipPath><clipPath id="ca"><rect x="0" y="0" width="${x.toFixed(1)}" height="${H}"/></clipPath></defs>` +
      `<g clip-path="url(#cb)">${b.body}</g><g clip-path="url(#ca)">${a.body}</g>`;
    if (p > 0.003 && p < 0.997) {
      body += `<line x1="${x.toFixed(1)}" y1="0" x2="${x.toFixed(1)}" y2="${H}" stroke="${theme.text}" stroke-width="${(3 * u).toFixed(1)}"/>` +
        `<circle cx="${x.toFixed(1)}" cy="${(H / 2).toFixed(1)}" r="${(22 * u).toFixed(1)}" fill="${theme.pill}" stroke="${theme.text}" stroke-width="${(3 * u).toFixed(1)}"/>` +
        `<path d="M${(x - 9 * u).toFixed(1)} ${(H / 2).toFixed(1)} l${(6 * u).toFixed(1)} ${(-7 * u).toFixed(1)} v${(14 * u).toFixed(1)} z M${(x + 9 * u).toFixed(1)} ${(H / 2).toFixed(1)} l${(-6 * u).toFixed(1)} ${(-7 * u).toFixed(1)} v${(14 * u).toFixed(1)} z" fill="${theme.text}"/>`;
    }
    if (sw.labels) body += pill(40 * u, 36 * u, sw.labels[0], theme, u) + pill(W - 40 * u, 36 * u, sw.labels[1], theme, u, 'end');
  } else {
    const d = drawState(scene, null, proj, t, W, H, settled); body = d.body; d.warnings.forEach((m) => warnings.add(m));
  }
  const src = sourceText(scene);
  body += `<text x="${(W - 36 * u).toFixed(1)}" y="${(H - 30 * u).toFixed(1)}" text-anchor="end" font-family="${FONT}" font-size="${(17 * u).toFixed(1)}" fill="${theme.sub}">${esc(src)}</text>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">` +
    `<defs><radialGradient id="g" cx="50%" cy="50%" r="80%"><stop offset="0" stop-color="${theme.bg0}"/><stop offset="1" stop-color="${theme.bg1}"/></radialGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#g)"/>${body}</svg>`;
  return { svg, warnings };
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
  if (themeOverride) raw.theme = themeOverride;
  const { scene, errors, warnings } = prepare(raw, path.basename(file));
  warnings.forEach((w) => console.log('  warning:', w));
  if (errors.length) { errors.forEach((e) => console.error('  ERROR:', e)); return false; }
  if (lintOnly) { console.log(`  ok  ${scene.id}`); return true; }
  if (previewOnly) {  // one settled frame, no video: fast look comparison
    const { w: PW, h: PH } = Q, cam = scene.type === 'map' ? makeCamera(scene.camera, PW, PH) : null, tEnd = scene.motion;
    const { svg } = scene.type === 'graphic' ? graphicSvg(scene, tEnd, PW, PH, true) : frameSvg(scene, cam, tEnd, PW, PH, true);
    fs.mkdirSync(path.join(outDir, 'preview'), { recursive: true });
    fs.writeFileSync(path.join(outDir, 'preview', `${scene.id}.${scene.theme}.png`), rasterise(svg, PW));
    console.log(`  preview ${scene.id} [${scene.theme}]`); return true;
  }

  const hash = crypto.createHash('sha1').update(JSON.stringify([scene, qName, ENGINE_VERSION])).digest('hex').slice(0, 12);
  const mp4 = path.join(outDir, `${scene.id}.${qName}.mp4`), hashFile = mp4 + '.hash';
  if (fs.existsSync(mp4) && fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') === hash && !wantStills) {
    console.log(`  cached  ${scene.id}`); return true;
  }
  fs.mkdirSync(outDir, { recursive: true });
  const { w: W, h: H, fps } = Q;
  const theme = themes[scene.theme];
  const camera = scene.type === 'map' ? makeCamera(scene.camera, W, H) : null;
  const n = Math.ceil(scene.motion * fps) + 1;
  const hold = scene.hold_seconds;
  const t0 = Date.now();
  const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-vf', `tpad=stop_mode=clone:stop_duration=${hold},vignette=${theme.vignette || 'PI/6'},noise=alls=${Math.max(0, Math.round(Q.grain * (theme.grain ?? 1)))}:allf=t,format=yuv420p`,
    '-c:v', 'libx264', '-preset', Q.preset, '-crf', String(Q.crf), ...Q.rate, '-movflags', '+faststart', mp4], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((res, rej) => { ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg failed ' + c)))); ff.on('error', rej); });
  const stillAt = new Set(wantStills ? [Math.floor(n * 0.25), Math.floor(n * 0.6), n - 1] : []);
  const allWarn = new Set();
  for (let i = 0; i < n; i++) {
    const t = Math.min(i / fps, scene.motion);
    const { svg, warnings: fw } = scene.type === 'graphic' ? graphicSvg(scene, t, W, H, i === n - 1) : frameSvg(scene, camera, t, W, H, i === n - 1);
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
