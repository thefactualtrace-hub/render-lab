// Graphic scenes: data and evidence cards drawn as SVG. Blocks are placed in a box (fractions of the content area).
import { clamp, easeOut, easeInOut, easeOutBack, tc } from './theme.mjs';
import { label, esc, FONT } from './layers.mjs';

const MONO = 'Roboto Mono';
const PAPER = '#f6f2e7', INK = '#201d17';
export const BLOCKS = ['counter', 'bars', 'line', 'timeline', 'document', 'entities', 'tree', 'sankey'];
let UID = 0;

// ---------- helpers ----------
export function fmt(n, o = {}) {
  const d = o.decimals ?? 0, sep = o.thousands === undefined ? ',' : o.thousands;
  let [i, f] = Math.abs(n).toFixed(d).split('.');
  if (sep) i = i.replace(/\B(?=(\d{3})+(?!\d))/g, sep);
  return (n < 0 ? '-' : '') + (o.prefix || '') + i + (f ? '.' + f : '') + (o.suffix || '');
}
function wrap(text, maxChars) {
  const words = String(text).split(/\s+/), lines = []; let cur = '';
  for (const w of words) { if ((cur + ' ' + w).trim().length > maxChars && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur); return lines;
}
const tx = (x, y, s, { size = 28, weight = 600, fill = '#fff', anchor = 'start', family = FONT, opacity = 1, style, spacing } = {}) =>
  `<text${family === MONO ? ' xml:space="preserve"' : ''}${style ? ` font-style="${style}"` : ''}${spacing ? ` letter-spacing="${spacing.toFixed(1)}"` : ''} x="${x.toFixed(1)}" y="${y.toFixed(1)}" font-family="${family}" font-weight="${weight}" font-size="${size.toFixed(1)}" fill="${fill}" text-anchor="${anchor}"${opacity < 1 ? ` opacity="${opacity.toFixed(3)}"` : ''}>${esc(s)}</text>`;
const niceStep = (raw) => { const p = Math.pow(10, Math.floor(Math.log10(raw))), f = raw / p; return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p; };
const initials = (n) => n.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join('');
const pillSvg = (x, y, text, th, u, size = 22, col) => {
  const w = text.length * size * u * 0.58 + 22 * u, h = size * u + 14 * u;
  return `<rect x="${(x - w / 2).toFixed(1)}" y="${(y - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(h / 2).toFixed(1)}" fill="${th.pill}" stroke="${col || th.accent}" stroke-width="${(1.5 * u).toFixed(1)}"/>` +
    tx(x, y + size * u * 0.35, text, { size: size * u, fill: th.text, anchor: 'middle' });
};

// ---------- timing ----------
function depthOf(b) {
  const ids = new Map(b.nodes.map((n) => [n.id, n])), parents = new Map(b.nodes.map((n) => [n.id, []]));
  (b.edges || b.links || []).forEach((e) => parents.get(e.to)?.push(e.from));
  const memo = new Map(), stack = new Set();
  const d = (id) => { if (memo.has(id)) return memo.get(id); if (stack.has(id)) return -1; stack.add(id);
    const ps = parents.get(id) || []; let r = 0; for (const p of ps) { const x = d(p); if (x < 0) { stack.delete(id); return -1; } r = Math.max(r, x + 1); }
    stack.delete(id); memo.set(id, r); return r; };
  const out = new Map(); for (const n of b.nodes) out.set(n.id, d(n.id)); return out;
}
export function blockEnd(b) {
  const st = b.start ?? 0;
  switch (b.kind) {
    case 'counter': return st + (b.duration || 1.6) + 0.4;
    case 'bars': return st + ((b.items || []).length - 1) * (b.stagger ?? 0.25) + (b.duration || 0.9) + 0.3;
    case 'line': return st + (b.duration || 2.5) + 0.5;
    case 'timeline': return st + (b.events || []).length * (b.stagger ?? 0.6) + 0.7;
    case 'document': return Math.max(st + 0.7 + (b.lines || []).length * 0.08, ...(b.highlights || []).map((h) => h.start + 0.7), ...(b.redact || []).map((h) => h.start + 0.7), b.stamp ? b.stamp.start + 0.6 : 0);
    case 'entities': return st + (b.cards || []).length * (b.stagger ?? 0.3) + 0.6;
    case 'tree': return st + (b.nodes || []).length * 0.4 + 0.8;
    case 'sankey': return st + (Math.max(0, ...[...depthOf({ nodes: b.nodes || [], links: b.links || [] }).values()]) + 1) * 0.8 + 1.4;
    default: return 0;
  }
}

// ---------- validation ----------
export function validateBlocks(scene, err, warn) {
  if (!Array.isArray(scene.blocks) || !scene.blocks.length) return err('"blocks" needs at least one block');
  scene.blocks.forEach((b, i) => {
    const at = `blocks[${i}]`;
    if (!BLOCKS.includes(b.kind)) return err(`${at}.kind "${b.kind}" is not one of ${BLOCKS.join(', ')}`);
    if (typeof (b.start ??= 0) !== 'number') err(`${at}.start must be seconds`);
    b.box ??= [0, 0, 1, 1];
    if (!Array.isArray(b.box) || b.box.length !== 4 || b.box.some((v) => typeof v !== 'number' || v < 0 || v > 1) || b.box[2] <= 0 || b.box[3] <= 0 || b.box[0] + b.box[2] > 1.001 || b.box[1] + b.box[3] > 1.001)
      err(`${at}.box must be [x, y, width, height] as fractions from 0 to 1 that stay inside the page`);
    const nums = (arr, f) => Array.isArray(arr) && arr.every((v) => typeof v?.[f] === 'number');
    if (b.kind === 'counter') { if (typeof b.to !== 'number') err(`${at}.to must be a number`); if (!b.label) err(`${at}.label is required: say what the number is`); }
    if (b.kind === 'bars') { if (!Array.isArray(b.items) || b.items.length < 2 || !b.items.every((x) => x.label && typeof x.value === 'number')) err(`${at}.items needs at least 2 entries like {"label": "A", "value": 10}`); else if (b.items.length > 10) warn(`${at}: more than 10 bars is hard to read`); }
    if (b.kind === 'line') {
      if (!Array.isArray(b.series) || !b.series.length) err(`${at}.series needs at least one {label, points:[[x,y],...]}`);
      else b.series.forEach((s, j) => { if (!s.label || !Array.isArray(s.points) || s.points.length < 2 || !s.points.every((p) => Array.isArray(p) && p.length === 2 && p.every((v) => typeof v === 'number'))) err(`${at}.series[${j}] needs a label and at least 2 points [x, y]`); });
    }
    if (b.kind === 'timeline') { if (!Array.isArray(b.events) || b.events.length < 2 || !b.events.every((e) => e.date && e.title)) err(`${at}.events needs at least 2 entries with date and title`); else if (b.events.length > 7) warn(`${at}: more than 7 events will crowd the timeline; split it in two scenes`); }
    if (b.kind === 'document') {
      if (!Array.isArray(b.lines) || !b.lines.length) err(`${at}.lines must be a list of text lines (already broken the way you want them)`);
      else {
        for (const key of ['highlights', 'redact']) (b[key] || []).forEach((h, j) => {
          const ln = b.lines[h.line - 1];
          if (typeof h.line !== 'number' || ln === undefined) err(`${at}.${key}[${j}].line must be a line number from 1 to ${b.lines.length}`);
          else if (!h.text || !ln.includes(h.text)) err(`${at}.${key}[${j}].text "${h.text}" is not in line ${h.line}: "${ln}"`);
          if (typeof h.start !== 'number') err(`${at}.${key}[${j}].start (seconds) is required`);
        });
        if (b.stamp && (!b.stamp.text || typeof b.stamp.start !== 'number')) err(`${at}.stamp needs text and start`);
        warn(`${at}: everything in a document block is stored in this scene file. On a public repository use codenames or text that is already published, never text you are hiding.`);
      }
    }
    if (b.kind === 'entities') {
      if (!Array.isArray(b.cards) || !b.cards.length || b.cards.length > 4) err(`${at}.cards needs 1 to 4 cards`);
      else b.cards.forEach((c, j) => { if (!c.name) err(`${at}.cards[${j}].name is required`); if (!c.status) err(`${at}.cards[${j}].status is required: say exactly what is established, e.g. "Named in the filing", "Club owner", "Denies wrongdoing". No card may imply more than the source says.`); });
    }
    if (b.kind === 'tree') {
      if (!Array.isArray(b.nodes) || b.nodes.length < 2 || !b.nodes.every((n) => n.id && n.label)) err(`${at}.nodes needs at least 2 entries with id and label`);
      else {
        const ids = new Set(b.nodes.map((n) => n.id));
        if (ids.size !== b.nodes.length) err(`${at}.nodes ids must be unique`);
        (b.edges || []).forEach((e, j) => { if (!ids.has(e.from) || !ids.has(e.to)) err(`${at}.edges[${j}] must use node ids that exist (${[...ids].join(', ')})`); });
        if ([...depthOf(b).values()].some((d) => d < 0)) err(`${at}.edges contain a loop; a tree cannot loop back`);
        if (b.nodes.length > 12) warn(`${at}: more than 12 nodes will be small; consider splitting`);
      }
    }
    if (b.kind === 'sankey') {
      if (!Array.isArray(b.nodes) || b.nodes.length < 2 || !b.nodes.every((n) => n.id && n.label)) err(`${at}.nodes needs at least 2 entries with id and label`);
      else if (!Array.isArray(b.links) || !b.links.length || !b.links.every((l) => l.from && l.to && typeof l.value === 'number' && l.value > 0)) err(`${at}.links needs entries like {"from": "a", "to": "b", "value": 5} with a value above zero`);
      else {
        const ids = new Set(b.nodes.map((n) => n.id));
        if (ids.size !== b.nodes.length) err(`${at}.nodes ids must be unique`);
        b.links.forEach((l, j) => { if (!ids.has(l.from) || !ids.has(l.to)) err(`${at}.links[${j}] must use node ids that exist (${[...ids].join(', ')})`); });
        if ([...depthOf(b).values()].some((d) => d < 0)) err(`${at}.links contain a loop; money can only flow forward in this chart`);
        if (b.nodes.length > 12) warn(`${at}: more than 12 nodes will be small; consider splitting`);
        const tin = new Map(), tout = new Map();
        b.links.forEach((l) => { tout.set(l.from, (tout.get(l.from) || 0) + l.value); tin.set(l.to, (tin.get(l.to) || 0) + l.value); });
        b.nodes.forEach((n) => { const i = tin.get(n.id) || 0, o = tout.get(n.id) || 0;
          if (i > 0 && o > 0 && Math.abs(i - o) / Math.max(i, o) > 0.01) warn(`${at}: ${n.label} receives ${i} but passes on ${o}. The ${i > o ? 'missing' : 'extra'} ${Math.abs(i - o).toFixed(2).replace(/\.?0+$/, '')} is drawn as "Not traced". Check this is what your sources show.`); });
      }
    }
  });
}

// ---------- drawing ----------
const D = {};

D.counter = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, raw = clamp((t - b.start) / (b.duration || 1.6)), p = easeOut(raw);
  const val = raw >= 1 ? b.to : (b.from ?? 0) + (b.to - (b.from ?? 0)) * p, final = fmt(b.to, b);
  const size = Math.min(c.h * 0.5, c.w / (final.length * 0.6), 300 * u), a = clamp((t - b.start) / 0.4), base = c.y + c.h * 0.5;
  const ls = Math.min(size * 0.27, 46 * u);
  let o = tx(c.x, base, fmt(val, b), { size, weight: 700, fill: th.text, opacity: a });
  o += `<rect x="${c.x.toFixed(1)}" y="${(base + size * 0.14).toFixed(1)}" width="${(Math.min(c.w, final.length * 0.6 * size) * 0.4 * p).toFixed(1)}" height="${(8 * u).toFixed(1)}" rx="${(4 * u).toFixed(1)}" fill="${th.accent}"/>`;
  const la = easeOut(clamp((t - b.start - 0.3) / 0.5));
  o += tx(c.x, base + size * 0.14 + 8 * u + ls * 1.5, b.label, { size: ls, fill: th.text, opacity: la });
  if (b.sub) o += tx(c.x, base + size * 0.14 + 8 * u + ls * 2.7, b.sub, { size: ls * 0.78, weight: 400, fill: th.sub, opacity: la });
  return o;
};

D.bars = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, n = b.items.length, rowH = c.h / n, barH = Math.min(rowH * 0.58, 64 * u);
  const labelW = c.w * 0.28, valW = c.w * 0.16, x0 = c.x + labelW + 18 * u, maxW = c.w - labelW - valW - 18 * u;
  const max = b.max ?? Math.max(...b.items.map((i) => i.value)), size = Math.min(rowH * 0.42, 36 * u);
  let o = `<line x1="${x0.toFixed(1)}" y1="${c.y.toFixed(1)}" x2="${x0.toFixed(1)}" y2="${(c.y + c.h).toFixed(1)}" stroke="${th.sub}" stroke-opacity="0.5" stroke-width="${(2 * u).toFixed(1)}"/>`;
  b.items.forEach((it, i) => {
    const raw = clamp((t - (b.start + i * (b.stagger ?? 0.25))) / (b.duration || 0.9)); if (raw <= 0) return;
    const p = easeOut(raw), cy = c.y + rowH * (i + 0.5), w = maxW * (it.value / max) * p;
    const col = tc(th, it.color) || (b.highlight === it.label ? th.accent : th.accent2);
    o += tx(x0 - 18 * u, cy + size * 0.35, it.label, { size, fill: th.text, anchor: 'end', opacity: clamp(raw * 3) });
    o += `<rect x="${x0.toFixed(1)}" y="${(cy - barH / 2).toFixed(1)}" width="${Math.max(0.1, w).toFixed(1)}" height="${barH.toFixed(1)}" rx="${(6 * u).toFixed(1)}" fill="${col}"/>`;
    o += tx(x0 + w + 14 * u, cy + size * 0.35, fmt(raw >= 1 ? it.value : it.value * p, b), { size, weight: 700, fill: th.text, opacity: clamp(raw * 2) });
  });
  return o;
};

D.line = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, padL = 140 * u, padB = 96 * u, padT = 20 * u, padR = 230 * u;
  const px = c.x + padL, py = c.y + padT, pw = c.w - padL - padR, ph = c.h - padT - padB;
  const all = b.series.flatMap((s) => s.points), xs = all.map((p) => p[0]), ys = all.map((p) => p[1]);
  const xmin = b.xmin ?? Math.min(...xs), xmax = b.xmax ?? Math.max(...xs), dmin = Math.min(...ys), dmax = Math.max(...ys);
  let ymin = b.ymin ?? (b.y_zero === false ? Math.floor(dmin - 0.1 * (dmax - dmin)) : Math.min(0, dmin));
  const step = niceStep((( b.ymax ?? dmax * 1.08) - ymin) / 5);
  ymin = Math.floor(ymin / step) * step; const ymax = b.ymax ?? Math.ceil((dmax * 1.04) / step) * step;
  const X = (x) => px + ((x - xmin) / (xmax - xmin)) * pw, Y = (y) => py + ph - ((y - ymin) / (ymax - ymin)) * ph;
  const fo = { prefix: b.prefix, suffix: b.suffix, decimals: b.decimals ?? (step < 1 ? 1 : 0), thousands: b.thousands };
  let o = '';
  for (let v = ymin; v <= ymax + step / 2; v += step) {
    o += `<line x1="${px.toFixed(1)}" y1="${Y(v).toFixed(1)}" x2="${(px + pw).toFixed(1)}" y2="${Y(v).toFixed(1)}" stroke="${th.sub}" stroke-opacity="0.22" stroke-width="${(1.5 * u).toFixed(1)}"/>`;
    o += tx(px - 16 * u, Y(v) + 8 * u, fmt(v, fo), { size: 24 * u, weight: 400, fill: th.sub, anchor: 'end' });
  }
  const xt = b.x_ticks ?? Array.from({ length: Math.min(6, Math.round(xmax - xmin) + 1) }, (_, i, a) => Math.round(xmin + ((xmax - xmin) * i) / (a.length - 1 || 1)));
  xt.forEach((v) => { o += tx(X(v), py + ph + 44 * u, String(v), { size: 24 * u, weight: 400, fill: th.sub, anchor: 'middle' }); });
  if (ymin > 0) {
    const yb = py + ph - 26 * u;
    o += `<path d="M${(px - 14 * u).toFixed(1)} ${(yb + 6 * u).toFixed(1)} L${(px + 14 * u).toFixed(1)} ${(yb - 6 * u).toFixed(1)} M${(px - 14 * u).toFixed(1)} ${(yb + 18 * u).toFixed(1)} L${(px + 14 * u).toFixed(1)} ${(yb + 6 * u).toFixed(1)}" stroke="${th.accent}" stroke-width="${(3 * u).toFixed(1)}" fill="none"/>`;
    o += tx(px, py + ph + 84 * u, `Vertical axis starts at ${fmt(ymin, fo)}, not zero`, { size: 21 * u, weight: 400, fill: th.accent });
  }
  const p = easeInOut(clamp((t - b.start) / (b.duration || 2.5))), xc = xmin + (xmax - xmin) * p;
  const cols = [th.accent, th.accent2, th.accent3, th.text];
  b.series.forEach((s, si) => {
    const pts = [...s.points].sort((a, z) => a[0] - z[0]), vis = [];
    for (let i = 0; i < pts.length; i++) {
      if (pts[i][0] <= xc) vis.push(pts[i]);
      else { if (i > 0 && pts[i - 1][0] < xc) { const f = (xc - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0]); vis.push([xc, pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1])]); } break; }
    }
    if (vis.length < 2) return;
    const col = tc(th, s.color) || cols[si % cols.length], d = 'M' + vis.map((q) => `${X(q[0]).toFixed(1)} ${Y(q[1]).toFixed(1)}`).join(' L');
    o += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="0.2" stroke-width="${(14 * u).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${col}" stroke-width="${(5 * u).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>`;
    const e = vis[vis.length - 1];
    o += `<circle cx="${X(e[0]).toFixed(1)}" cy="${Y(e[1]).toFixed(1)}" r="${(8 * u).toFixed(1)}" fill="${col}" stroke="${th.pill}" stroke-width="${(2 * u).toFixed(1)}"/>`;
    if (p >= 0.98) o += tx(X(e[0]) + 18 * u, Y(e[1]) + 8 * u, s.label, { size: 26 * u, fill: col });
    (s.annotations || b.annotations || []).filter(() => si === 0 || s.annotations).forEach((an) => {
      if (xc < an.x) return;
      let yy = an.y; if (yy === undefined) { for (let i = 1; i < pts.length; i++) if (pts[i][0] >= an.x) { const f = (an.x - pts[i - 1][0]) / (pts[i][0] - pts[i - 1][0] || 1); yy = pts[i - 1][1] + f * (pts[i][1] - pts[i - 1][1]); break; } }
      const ax = X(an.x), ay = Y(yy), al = easeOut(clamp((xc - an.x) / ((xmax - xmin) * 0.06)));
      o += `<circle cx="${ax.toFixed(1)}" cy="${ay.toFixed(1)}" r="${(11 * u).toFixed(1)}" fill="none" stroke="${th.text}" stroke-width="${(3 * u).toFixed(1)}" opacity="${al.toFixed(2)}"/>`;
      ctx.labels.push(() => label(ctx, ax, ay, an.text, { size: 24, prefer: an.prefer || 'above', alpha: al, gap: 18 }));
    });
  });
  return o;
};

D.timeline = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, n = b.events.length, railY = c.y + c.h / 2, stag = b.stagger ?? 0.6;
  const slot = c.w / n, cw = Math.min(slot * 1.6, 460 * u), size = 28 * u;
  const prog = clamp((t - b.start) / (n * stag + 0.3));
  let o = `<line x1="${c.x.toFixed(1)}" y1="${railY.toFixed(1)}" x2="${(c.x + c.w * easeInOut(prog)).toFixed(1)}" y2="${railY.toFixed(1)}" stroke="${th.sub}" stroke-width="${(4 * u).toFixed(1)}" stroke-linecap="round"/>`;
  b.events.forEach((e, i) => {
    const raw = clamp((t - (b.start + i * stag)) / 0.5); if (raw <= 0) return;
    const cx = c.x + slot * (i + 0.5), up = i % 2 === 0, a = easeOut(raw);
    const tl = wrap(e.title, Math.floor((cw - 36 * u) / (size * 0.56))), nl = e.note ? wrap(e.note, Math.floor((cw - 36 * u) / (size * 0.78 * 0.56))) : [];
    const h = 20 * u + 30 * u + tl.length * size * 1.25 + nl.length * size * 0.78 * 1.3 + 16 * u;
    const x = clamp(cx - cw / 2, c.x, c.x + c.w - cw), y = up ? railY - 46 * u - h : railY + 46 * u;
    o += `<g opacity="${a.toFixed(3)}"><line x1="${cx.toFixed(1)}" y1="${railY.toFixed(1)}" x2="${cx.toFixed(1)}" y2="${(up ? y + h : y).toFixed(1)}" stroke="${th.accent}" stroke-width="${(2.5 * u).toFixed(1)}"/>` +
      `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${cw.toFixed(1)}" height="${h.toFixed(1)}" rx="${(10 * u).toFixed(1)}" fill="${th.pill}" fill-opacity="0.9" stroke="${th.accent}" stroke-opacity="0.7" stroke-width="${(1.5 * u).toFixed(1)}"/>` +
      tx(x + 18 * u, y + 20 * u + 22 * u, e.date, { size: 22 * u, fill: th.accent });
    tl.forEach((l, k) => { o += tx(x + 18 * u, y + 20 * u + 30 * u + size * 1.25 * (k + 0.85), l, { size, fill: th.text }); });
    nl.forEach((l, k) => { o += tx(x + 18 * u, y + 20 * u + 30 * u + tl.length * size * 1.25 + size * 0.78 * 1.3 * (k + 0.85), l, { size: size * 0.78, weight: 400, fill: th.sub }); });
    o += `</g><circle cx="${cx.toFixed(1)}" cy="${railY.toFixed(1)}" r="${(12 * u * easeOutBack(raw)).toFixed(1)}" fill="${th.accent}" stroke="${th.pill}" stroke-width="${(3 * u).toFixed(1)}"/>`;
  });
  return o;
};

D.document = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, pad = 40 * u, maxCh = Math.max(...b.lines.map((l) => l.length), 10);
  const size = Math.min(46 * u, (Math.min(c.w, 1500 * u) - 2 * pad) / (maxCh * 0.6)), lh = size * 1.6, headH = b.title ? size * 2.2 : 0;
  const pw = maxCh * 0.6 * size + 2 * pad, ph = pad + headH + b.lines.length * lh + pad;
  const sc = Math.min(1, c.h / ph), s2 = size * sc; // shrink to fit if too tall
  const W2 = pw * sc, H2 = ph * sc, x0 = c.x + (c.w - W2) / 2, y0 = c.y + (c.h - H2) / 2;
  const a = easeOut(clamp((t - b.start) / 0.6)), dy = (1 - a) * 40 * u;
  const lx = x0 + pad * sc, cw = 0.6 * s2;
  let o = `<g transform="translate(0 ${dy.toFixed(1)})" opacity="${a.toFixed(3)}">` +
    `<rect x="${(x0 + 10 * u).toFixed(1)}" y="${(y0 + 12 * u).toFixed(1)}" width="${W2.toFixed(1)}" height="${H2.toFixed(1)}" rx="${(6 * u).toFixed(1)}" fill="#000" fill-opacity="0.35"/>` +
    `<rect x="${x0.toFixed(1)}" y="${y0.toFixed(1)}" width="${W2.toFixed(1)}" height="${H2.toFixed(1)}" rx="${(6 * u).toFixed(1)}" fill="${PAPER}"/>`;
  if (b.title) o += tx(lx, y0 + pad * sc + s2 * 0.9, b.title.toUpperCase(), { size: s2 * 0.8, weight: 700, fill: '#6b6558', family: MONO }) + `<rect x="${lx.toFixed(1)}" y="${(y0 + pad * sc + s2 * 1.35).toFixed(1)}" width="${(W2 - 2 * pad * sc).toFixed(1)}" height="${(2 * u).toFixed(1)}" fill="#bdb6a2"/>`;
  const ly = (i) => y0 + (pad + headH) * sc + lh * sc * (i + 0.8);
  (b.highlights || []).forEach((h) => {
    const k = clamp((t - h.start) / 0.5); if (k <= 0) return; const i = b.lines[h.line - 1].indexOf(h.text);
    o += `<rect x="${(lx + i * cw).toFixed(1)}" y="${(ly(h.line - 1) - s2 * 0.95).toFixed(1)}" width="${(h.text.length * cw * easeOut(k)).toFixed(1)}" height="${(s2 * 1.3).toFixed(1)}" fill="${h.color || '#ffd54a'}" fill-opacity="0.8"/>`;
  });
  b.lines.forEach((l, i) => { const k = easeOut(clamp((t - (b.start + 0.3 + i * 0.08)) / 0.3)); if (k > 0) o += tx(lx, ly(i), l, { size: s2, weight: 400, fill: INK, family: MONO, opacity: k }); });
  (b.redact || []).forEach((h) => {
    const k = clamp((t - h.start) / 0.4); if (k <= 0) return; const i = b.lines[h.line - 1].indexOf(h.text);
    o += `<rect x="${(lx + i * cw - 3 * u).toFixed(1)}" y="${(ly(h.line - 1) - s2 * 0.95).toFixed(1)}" width="${(h.text.length * cw * easeOut(k) + 6 * u).toFixed(1)}" height="${(s2 * 1.3).toFixed(1)}" fill="#0b0b0b"/>`;
  });
  if (b.page_note) o += tx(x0 + W2 - pad * sc, y0 + H2 - 16 * u, b.page_note, { size: s2 * 0.62, weight: 400, fill: '#6b6558', anchor: 'end', family: MONO });
  if (b.stamp) {
    const k = clamp((t - b.stamp.start) / 0.35); if (k > 0) { const ss = s2 * 1.5, w = b.stamp.text.length * ss * 0.62 + 40 * u, cx = x0 + W2 * (b.stamp.at?.[0] ?? 0.72), cy = y0 + H2 * (b.stamp.at?.[1] ?? 0.62), sc2 = 1.6 - 0.6 * easeOut(k);
      o += `<g transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) rotate(${b.stamp.angle ?? -9}) scale(${sc2.toFixed(3)})" opacity="${(0.9 * k).toFixed(3)}"><rect x="${(-w / 2).toFixed(1)}" y="${(-ss * 0.95).toFixed(1)}" width="${w.toFixed(1)}" height="${(ss * 1.5).toFixed(1)}" rx="${(8 * u).toFixed(1)}" fill="none" stroke="#b3261e" stroke-width="${(6 * u).toFixed(1)}"/>${tx(0, ss * 0.12, b.stamp.text.toUpperCase(), { size: ss, weight: 700, fill: '#b3261e', anchor: 'middle', family: MONO })}</g>`; }
  }
  return o + '</g>';
};

D.entities = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, n = b.cards.length, gap = 36 * u, cw = Math.min((c.w - gap * (n - 1)) / n, 560 * u), ch = Math.min(c.h, 420 * u);
  const total = cw * n + gap * (n - 1), x0 = c.x + (c.w - total) / 2, y0 = c.y + (c.h - ch) / 2;
  let o = '';
  b.cards.forEach((cd, i) => {
    const raw = clamp((t - (b.start + i * (b.stagger ?? 0.3))) / 0.5); if (raw <= 0) return;
    const a = easeOut(raw), x = x0 + i * (cw + gap), s = 0.92 + 0.08 * easeOutBack(raw), cx = x + cw / 2, cy = y0 + ch / 2;
    const nl = wrap(cd.name, Math.floor((cw - 48 * u) / (40 * u * 0.56))), col = tc(th, cd.color) || th.accent;
    o += `<g opacity="${a.toFixed(3)}" transform="translate(${cx.toFixed(1)} ${cy.toFixed(1)}) scale(${s.toFixed(3)}) translate(${(-cx).toFixed(1)} ${(-cy).toFixed(1)})">` +
      `<rect x="${x.toFixed(1)}" y="${y0.toFixed(1)}" width="${cw.toFixed(1)}" height="${ch.toFixed(1)}" rx="${(16 * u).toFixed(1)}" fill="${th.pill}" fill-opacity="0.92" stroke="${col}" stroke-opacity="0.6" stroke-width="${(2 * u).toFixed(1)}"/>` +
      `<circle cx="${(x + 24 * u + 44 * u).toFixed(1)}" cy="${(y0 + 24 * u + 44 * u).toFixed(1)}" r="${(44 * u).toFixed(1)}" fill="${col}" fill-opacity="0.18" stroke="${col}" stroke-width="${(3 * u).toFixed(1)}"/>` +
      tx(x + 24 * u + 44 * u, y0 + 24 * u + 44 * u + 14 * u, cd.initials || initials(cd.name), { size: 40 * u, weight: 700, fill: col, anchor: 'middle' });
    nl.slice(0, 2).forEach((l, k) => { o += tx(x + 24 * u, y0 + 24 * u + 88 * u + 56 * u + k * 46 * u, l, { size: 40 * u, weight: 700, fill: th.text }); });
    const ry = y0 + 24 * u + 88 * u + 56 * u + Math.min(nl.length, 2) * 46 * u;
    if (cd.role) o += tx(x + 24 * u, ry + 6 * u, cd.role, { size: 27 * u, weight: 400, fill: th.sub });
    if (cd.note) wrap(cd.note, Math.floor((cw - 48 * u) / (23 * u * 0.56))).slice(0, 2).forEach((l, k) => { o += tx(x + 24 * u, ry + 46 * u + k * 30 * u, l, { size: 23 * u, weight: 400, fill: th.sub }); });
    const sw = cd.status.length * 21 * u * 0.76 + 40 * u;
    o += `<rect x="${(x + 24 * u).toFixed(1)}" y="${(y0 + ch - 24 * u - 42 * u).toFixed(1)}" width="${Math.min(sw, cw - 48 * u).toFixed(1)}" height="${(42 * u).toFixed(1)}" rx="${(21 * u).toFixed(1)}" fill="${col}" fill-opacity="0.16" stroke="${col}" stroke-width="${(2 * u).toFixed(1)}"/>` +
      tx(x + 24 * u + 17 * u, y0 + ch - 24 * u - 14 * u, cd.status.toUpperCase(), { size: 21 * u, weight: 700, fill: col }) + '</g>';
  });
  return o;
};

D.tree = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, depth = depthOf(b), maxD = Math.max(...depth.values());
  const layers = Array.from({ length: maxD + 1 }, () => []); b.nodes.forEach((n) => layers[depth.get(n.id)].push(n));
  const pos = new Map(), rowH = c.h / (maxD + 1), nh = Math.min(116 * u, rowH * 0.58);
  layers.forEach((L, d) => {
    if (d > 0) L.sort((p, q) => bary(p) - bary(q));
    function bary(n) { const ps = (b.edges || []).filter((e) => e.to === n.id).map((e) => pos.get(e.from)?.cx ?? 0); return ps.length ? ps.reduce((s, v) => s + v, 0) / ps.length : 0; }
    const lane = c.w / L.length, nw = Math.min(340 * u, lane * 0.88);
    L.forEach((n, i) => pos.set(n.id, { cx: c.x + lane * (i + 0.5), y: c.y + rowH * d + (rowH - nh) / 2, w: nw, h: nh, d, i }));
  });
  const start = (n) => b.start + pos.get(n.id).d * 0.7 + pos.get(n.id).i * 0.12;
  let o = '';
  (b.edges || []).forEach((e) => {
    const p = pos.get(e.from), q = pos.get(e.to), tgt = b.nodes.find((n) => n.id === e.to), raw = clamp((t - (start(tgt) - 0.35)) / 0.5); if (raw <= 0) return;
    const x1 = p.cx, y1 = p.y + p.h, x2 = q.cx, y2 = q.y, k = easeInOut(raw), ym = (y1 + y2) / 2;
    const d = `M${x1.toFixed(1)} ${y1.toFixed(1)} C${x1.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${ym.toFixed(1)} ${x2.toFixed(1)} ${y2.toFixed(1)}`;
    o += `<path d="${d}" fill="none" stroke="${th.accent2}" stroke-width="${(3 * u).toFixed(1)}" stroke-dasharray="${(1000).toFixed(0)}" stroke-dashoffset="${(1000 * (1 - k)).toFixed(0)}" pathLength="1000"/>`;
    if (e.pct !== undefined && raw >= 1) o += pillSvg((x1 + x2) / 2, ym, String(e.pct), th, u, 22, th.accent2);
  });
  b.nodes.forEach((n) => {
    const raw = clamp((t - start(n)) / 0.45); if (raw <= 0) return; const q = pos.get(n.id), a = easeOut(raw), s = 0.9 + 0.1 * easeOutBack(raw), cy = q.y + q.h / 2;
    const root = q.d === 0, col = tc(th, n.color) || (root ? th.accent : th.accent2), ll = wrap(n.label, Math.floor((q.w - 28 * u) / (30 * u * 0.56)));
    o += `<g opacity="${a.toFixed(3)}" transform="translate(${q.cx.toFixed(1)} ${cy.toFixed(1)}) scale(${s.toFixed(3)}) translate(${(-q.cx).toFixed(1)} ${(-cy).toFixed(1)})">` +
      `<rect x="${(q.cx - q.w / 2).toFixed(1)}" y="${q.y.toFixed(1)}" width="${q.w.toFixed(1)}" height="${q.h.toFixed(1)}" rx="${(12 * u).toFixed(1)}" fill="${th.pill}" fill-opacity="0.94" stroke="${col}" stroke-width="${(root ? 3.5 : 2.5) * u}"/>`;
    const lines = ll.slice(0, 2), total = lines.length * 34 * u + (n.sub ? 28 * u : 0), top = cy - total / 2;
    lines.forEach((l, k) => { o += tx(q.cx, top + 28 * u + k * 34 * u, l, { size: 30 * u, weight: 700, fill: th.text, anchor: 'middle' }); });
    if (n.sub) o += tx(q.cx, top + lines.length * 34 * u + 22 * u, n.sub, { size: 22 * u, weight: 400, fill: th.sub, anchor: 'middle' });
    o += '</g>';
  });
  return o;
};



D.sankey = (b, c, ctx, t) => {
  const { u, theme: th } = ctx, nodeW = 26 * u, gap = 66 * u, uid = UID++;
  const nodes = b.nodes.map((n) => ({ ...n, in: 0, out: 0 })), by = new Map(nodes.map((n) => [n.id, n]));
  b.links.forEach((l) => { by.get(l.from).out += l.value; by.get(l.to).in += l.value; });
  const depth = depthOf({ nodes: b.nodes, links: b.links });
  nodes.forEach((n) => { n.col = n.column ?? depth.get(n.id); n.v = Math.max(n.in, n.out); });
  const nc = Math.max(...nodes.map((n) => n.col)) + 1, cols = Array.from({ length: nc }, (_, i) => nodes.filter((n) => n.col === i));
  const room = 340 * u, xs = (i) => c.x + (nc === 1 ? 0 : (i * (c.w - nodeW - room)) / (nc - 1));
  const k = Math.min(...cols.map((L) => (c.h - gap * (L.length - 1)) / (L.reduce((s2, n) => s2 + n.v, 0) || 1)));
  const place = () => cols.forEach((L) => { const tot = L.reduce((s2, n) => s2 + n.v * k, 0) + gap * (L.length - 1); let y = c.y + (c.h - tot) / 2; L.forEach((n) => { n.y = y; n.h = Math.max(n.v * k, 3 * u); y += n.h + gap; }); });
  place();
  const mid = (n) => n.y + n.h / 2;
  for (let it = 0; it < 4; it++) {
    for (let i = 1; i < nc; i++) { cols[i].sort((p, q) => bar(p, 'in') - bar(q, 'in')); place(); }
    for (let i = nc - 2; i >= 0; i--) { cols[i].sort((p, q) => bar(p, 'out') - bar(q, 'out')); place(); }
  }
  function bar(n, dir) { const ls = b.links.filter((l) => (dir === 'in' ? l.to === n.id : l.from === n.id)); return ls.length ? ls.reduce((s2, l) => s2 + mid(by.get(dir === 'in' ? l.from : l.to)), 0) / ls.length : mid(n); }
  nodes.forEach((n) => { n.x = xs(n.col); n.oo = 0; n.io = 0; });
  const links = b.links.map((l, i) => ({ ...l, i, s: by.get(l.from), d: by.get(l.to), w: l.value * k }));
  [...links].sort((p, q) => mid(p.d) - mid(q.d) || p.i - q.i).forEach((l) => { l.sy = l.s.y + l.s.oo; l.s.oo += l.w; });
  [...links].sort((p, q) => mid(p.s) - mid(q.s) || p.i - q.i).forEach((l) => { l.ty = l.d.y + l.d.io; l.d.io += l.w; });
  const pal = [th.accent, th.accent2, th.accent3, th.sub, th.text], colOf = new Map(nodes.map((n, i) => [n.id, tc(th, n.color) || pal[i % pal.length]]));
  const colStart = (i) => b.start + i * 0.8;
  let defs = '', o = '';
  links.forEach((l) => {
    const raw = clamp((t - (colStart(l.s.col) + 0.35)) / 1.0); if (raw <= 0) return;
    const x0 = l.s.x + nodeW, x1 = l.d.x, xm = (x0 + x1) / 2, col = tc(th, l.color) || colOf.get(l.from), w = l.w;
    defs += `<clipPath id="sk${uid}_${l.i}"><rect x="${(x0 - 2).toFixed(1)}" y="${(c.y - 30 * u).toFixed(1)}" width="${((x1 - x0 + 4) * easeInOut(raw)).toFixed(1)}" height="${(c.h + 60 * u).toFixed(1)}"/></clipPath>`;
    o += `<path clip-path="url(#sk${uid}_${l.i})" d="M${x0.toFixed(1)} ${l.sy.toFixed(1)} C${xm.toFixed(1)} ${l.sy.toFixed(1)} ${xm.toFixed(1)} ${l.ty.toFixed(1)} ${x1.toFixed(1)} ${l.ty.toFixed(1)} L${x1.toFixed(1)} ${(l.ty + w).toFixed(1)} C${xm.toFixed(1)} ${(l.ty + w).toFixed(1)} ${xm.toFixed(1)} ${(l.sy + w).toFixed(1)} ${x0.toFixed(1)} ${(l.sy + w).toFixed(1)} Z" fill="${col}" fill-opacity="0.42" stroke="${col}" stroke-opacity="0.6" stroke-width="${(1.2 * u).toFixed(1)}"/>`;
    if (raw >= 1 && (w >= 24 * u || l.label)) o += pillSvg((x0 + x1) / 2, (l.sy + l.ty + w) / 2, l.label || fmt(l.value, b), th, u, 21, col);
  });
  // untraced remainder: grey fading stubs
  nodes.forEach((n, ni) => {
    const raw = clamp((t - (colStart(n.col) + 0.6)) / 0.6); if (raw <= 0) return;
    const outMiss = n.in > 0 && n.out > 0 ? Math.max(0, n.in - n.out) : 0, inMiss = n.in > 0 && n.out > 0 ? Math.max(0, n.out - n.in) : 0;
    if (outMiss > n.in * 0.01) { const h = outMiss * k, y = n.y + n.out * k, x = n.x + nodeW;
      defs += `<linearGradient id="sg${uid}_${ni}o" x1="0" x2="1"><stop offset="0" stop-color="#9aa6b2" stop-opacity="0.6"/><stop offset="1" stop-color="#9aa6b2" stop-opacity="0"/></linearGradient>`;
      o += `<rect x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${(150 * u * easeOut(raw)).toFixed(1)}" height="${h.toFixed(1)}" fill="url(#sg${uid}_${ni}o)"/>` + tx(x + 12 * u, y + h / 2 + 8 * u + 30 * u, `Not traced ${fmt(outMiss, b)}`, { size: 20 * u, weight: 600, fill: th.sub, opacity: raw }); }
    if (inMiss > n.out * 0.01) { const h = inMiss * k, y = n.y + n.in * k, x = n.x;
      defs += `<linearGradient id="sg${uid}_${ni}i" x1="1" x2="0"><stop offset="0" stop-color="#9aa6b2" stop-opacity="0.6"/><stop offset="1" stop-color="#9aa6b2" stop-opacity="0"/></linearGradient>`;
      o += `<rect x="${(x - 150 * u * easeOut(raw)).toFixed(1)}" y="${y.toFixed(1)}" width="${(150 * u * easeOut(raw)).toFixed(1)}" height="${h.toFixed(1)}" fill="url(#sg${uid}_${ni}i)"/>` + tx(x - 12 * u, y + h / 2 + 8 * u + 30 * u, `Not traced ${fmt(inMiss, b)}`, { size: 20 * u, weight: 600, fill: th.sub, anchor: 'end', opacity: raw }); }
  });
  nodes.forEach((n) => {
    const raw = clamp((t - colStart(n.col)) / 0.5); if (raw <= 0) return; const a = easeOut(raw), col = colOf.get(n.id);
    o += `<rect x="${n.x.toFixed(1)}" y="${n.y.toFixed(1)}" width="${nodeW.toFixed(1)}" height="${(n.h * a).toFixed(1)}" rx="${(4 * u).toFixed(1)}" fill="${col}"/>`;
    const val = fmt(n.v, b), sz = 26 * u, text = `${n.label}  ${val}`, w = text.length * sz * 0.56 + 28 * u, h = sz + 20 * u, px2 = n.x + nodeW + 14 * u, py2 = mid(n) - h / 2;
    o += `<g opacity="${a.toFixed(3)}"><rect x="${px2.toFixed(1)}" y="${py2.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(8 * u).toFixed(1)}" fill="${th.pill}" fill-opacity="0.9" stroke="${col}" stroke-opacity="0.8" stroke-width="${(1.5 * u).toFixed(1)}"/>` +
      `<text x="${(px2 + 14 * u).toFixed(1)}" y="${(py2 + h / 2 + sz * 0.35).toFixed(1)}" font-family="${FONT}" font-size="${sz.toFixed(1)}" fill="${th.text}"><tspan font-weight="700">${esc(n.label)}</tspan><tspan font-weight="400" fill="${th.sub}" xml:space="preserve">  ${esc(val)}</tspan></text></g>`;
  });
  return `<defs>${defs}</defs>` + o;
};

export function drawBlocks(scene, ctx, t) {
  UID = 0;
  const { W, H, u, theme: th } = ctx;
  let o = '';
  const a = easeOut(clamp(t / 0.5));
  if (scene.title) {
    const T = th.title || { family: FONT, weight: 700, style: 'normal', caps: false, size: 1, spacing: 0 };
    o += tx(96 * u, 118 * u, T.caps ? scene.title.toUpperCase() : scene.title, { size: 56 * u * T.size, weight: T.weight, fill: th.text, opacity: a, family: T.family, style: T.style === 'italic' ? 'italic' : undefined, spacing: T.spacing * u });
    o += `<rect x="${(96 * u).toFixed(1)}" y="${(134 * u).toFixed(1)}" width="${(120 * u * a).toFixed(1)}" height="${(7 * u).toFixed(1)}" rx="${(3.5 * u).toFixed(1)}" fill="${th.accent}"/>`;
    if (scene.subtitle) o += tx(96 * u, 190 * u, scene.subtitle, { size: 30 * u, weight: 400, fill: th.sub, opacity: a });
  }
  const y0 = (scene.title ? (scene.subtitle ? 240 : 200) : 110) * u, cont = { x: 96 * u, y: y0, w: W - 192 * u, h: H - y0 - 110 * u };
  for (const b of scene.blocks) {
    const c = { x: cont.x + b.box[0] * cont.w, y: cont.y + b.box[1] * cont.h, w: b.box[2] * cont.w, h: b.box[3] * cont.h };
    if (t >= b.start) o += D[b.kind](b, c, ctx, t);
  }
  return o;
}
