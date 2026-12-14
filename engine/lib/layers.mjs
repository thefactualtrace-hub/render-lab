import { geoInterpolate } from 'd3-geo';
import { clamp, easeOut, easeInOut, easeOutBack, lerpHex, tc } from './theme.mjs';
import { resolveRegion } from './geo.mjs';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const FONT = 'Inter';

// Seconds a layer needs before it is fully drawn (used to size the motion part of a clip).
export function layerEnd(l) {
  if (l.kind === 'route') return l.end;
  if (l.kind === 'pin') return l.start + 0.6;
  if (l.kind === 'region') return l.start + 0.8;
  if (l.kind === 'caption') return l.start + 0.6;
  if (l.kind === 'flow') return l.start + ((l.flows || []).length - 1) * (l.stagger ?? 0.45) + (l.duration || 1.2) + 0.6;
  if (l.kind === 'network') return l.start + (l.nodes || []).length * (l.stagger ?? 0.25) + (l.links || []).length * 0.2 + 0.7;
  return 0;
}

// Label with simple collision avoidance: tries right, left, above, below.
function label(ctx, x, y, text, { size = 28, prefer = 'right', alpha = 1, gap = 20 } = {}) {
  const u = ctx.u, s = size * u;
  const w = text.length * s * 0.56 + 30 * u, h = s + 20 * u;
  const m = 24 * u;
  const spots = {
    right: [x + gap * u, y - h / 2], left: [x - gap * u - w, y - h / 2],
    above: [x - w / 2, y - gap * u - h], below: [x - w / 2, y + gap * u]
  };
  const order = [prefer, ...['right', 'left', 'above', 'below'].filter((p) => p !== prefer)];
  const fits = ([rx, ry]) => rx >= m && ry >= m && rx + w <= ctx.W - m && ry + h <= ctx.H - m &&
    !ctx.rects.some((r) => rx < r.x + r.w && rx + w > r.x && ry < r.y + r.h && ry + h > r.y);
  let pick = order.map((o) => spots[o]).find(fits);
  let ok = true;
  if (!pick) { pick = spots[prefer]; ok = false; }
  const [rx, ry] = pick;
  if (!ok) ctx.warnings.add(`label "${text}" could not be placed without overlap or leaving the safe area`);
  ctx.rects.push({ x: rx, y: ry, w, h });
  const t = ctx.theme;
  return `<g opacity="${alpha.toFixed(3)}"><rect x="${rx.toFixed(1)}" y="${ry.toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(8 * u).toFixed(1)}" fill="${t.pill}" fill-opacity="0.85" stroke="${t.accent}" stroke-opacity="0.7" stroke-width="${(1.5 * u).toFixed(1)}"/>` +
    `<text x="${(rx + 15 * u).toFixed(1)}" y="${(ry + h / 2 + s * 0.35).toFixed(1)}" font-family="${FONT}" font-weight="600" font-size="${s.toFixed(1)}" fill="${t.text}">${esc(text)}</text></g>`;
}


// Screen-space curved arc between two projected points; bulges upward on screen.
function bez(p0, p1, bulge) {
  const dx = p1[0] - p0[0], dy = p1[1] - p0[1], d = Math.hypot(dx, dy) || 1;
  let nx = -dy / d, ny = dx / d; if (ny > 0) { nx = -nx; ny = -ny; }
  const c = [(p0[0] + p1[0]) / 2 + nx * bulge * d, (p0[1] + p1[1]) / 2 + ny * bulge * d];
  return (f) => { const a = (1 - f) * (1 - f), b = 2 * (1 - f) * f, e = f * f;
    return [a * p0[0] + b * c[0] + e * p1[0], a * p0[1] + b * c[1] + e * p1[1]]; };
}
const polyline = (fn, upto, n = 64) => {
  const last = Math.max(2, Math.floor(n * upto)); const pts = [];
  for (let i = 0; i <= last; i++) pts.push(fn(i / n));
  return pts;
};
const pathOf = (pts) => 'M' + pts.map((q) => q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' L');

const drawers = {
  region(l, ctx, t) {
    const p = easeOut(clamp((t - l.start) / 0.8));
    let out = '';
    for (const name of l.names) {
      const f = resolveRegion(ctx.plate, ctx.packs, name);
      if (!f) continue;
      const d = ctx.path(f);
      if (d) out += `<path d="${d}" fill="${tc(ctx.theme, l.color) || ctx.theme.accent}" fill-opacity="${(0.62 * p).toFixed(3)}" stroke="${tc(ctx.theme, l.color) || ctx.theme.accent}" stroke-width="${(2 * ctx.u).toFixed(1)}" stroke-opacity="${p.toFixed(3)}"/>`;
    }
    return out;
  },

  route(l, ctx, t) {
    const raw = clamp((t - l.start) / (l.end - l.start));
    if (raw <= 0) return '';
    const p = easeInOut(raw);
    const interp = geoInterpolate(l.from, l.to);
    const n = 220, last = Math.max(2, Math.floor(n * p));
    const straight = l.arc === 'straight';
    const pts = [];
    for (let i = 0; i <= last; i++) {
      const f = (i / n);
      const g = straight ? [l.from[0] + (l.to[0] - l.from[0]) * f, l.from[1] + (l.to[1] - l.from[1]) * f] : interp(f);
      pts.push(ctx.proj(g));
    }
    // break the line where it would streak across the whole map (antimeridian)
    const jump = ctx.proj.worldPx / 2;
    let d = '', pen = false;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      const broke = i > 0 && Math.abs(q[0] - pts[i - 1][0]) > jump;
      d += (!pen || broke ? 'M' : 'L') + q[0].toFixed(1) + ' ' + q[1].toFixed(1) + ' ';
      pen = true;
    }
    const col = tc(ctx.theme, l.color) || ctx.theme.accent, w = (l.width || 4) * ctx.u;
    const head = pts[pts.length - 1];
    return `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="0.22" stroke-width="${(w * 3).toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>` +
      `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-linecap="round" stroke-linejoin="round"/>` +
      (raw < 1 ? `<circle cx="${head[0].toFixed(1)}" cy="${head[1].toFixed(1)}" r="${(w * 1.7).toFixed(1)}" fill="#ffffff"/>` : '');
  },

  pin(l, ctx, t) {
    const raw = clamp((t - l.start) / 0.6);
    if (raw <= 0) return '';
    const [x, y] = ctx.proj(l.at);
    if (x < -50 || y < -50 || x > ctx.W + 50 || y > ctx.H + 50) return '';
    const u = ctx.u, col = tc(ctx.theme, l.color) || ctx.theme.accent;
    const r = Math.max(0.01, 10 * u * easeOutBack(raw));
    const ph = ((t - l.start) * 0.8) % 1;
    const ring = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r + ph * 30 * u).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${(2 * u).toFixed(1)}" stroke-opacity="${(0.75 * (1 - ph)).toFixed(3)}"/>`;
    const dot = `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" stroke="${ctx.theme.pill}" stroke-width="${(2 * u).toFixed(1)}"/>`;
    ctx.labels.push(() => (l.label ? label(ctx, x, y, l.label, { size: 30, prefer: l.prefer || 'right', alpha: easeOut(raw) }) : ''));
    return ring + dot;
  },


  flow(l, ctx, t) {
    const u = ctx.u, dur = l.duration || 1.2, stag = l.stagger ?? 0.45;
    const max = Math.max(...l.flows.map((f) => f.value || 1));
    let out = '';
    l.flows.forEach((f, i) => {
      const s = l.start + i * stag, raw = clamp((t - s) / dur);
      if (raw <= 0) return;
      const p0 = ctx.proj(f.from), p1 = ctx.proj(f.to), fn = bez(p0, p1, l.bulge ?? 0.18);
      const w = (2.5 + 7.5 * Math.sqrt((f.value || 1) / max)) * u;
      const col = tc(ctx.theme, f.color || l.color) || ctx.theme.accent, p = easeInOut(raw);
      const d = pathOf(polyline(fn, p));
      out += `<path d="${d}" fill="none" stroke="${col}" stroke-opacity="0.22" stroke-width="${(w * 2.6).toFixed(1)}" stroke-linecap="round"/>` +
             `<path d="${d}" fill="none" stroke="${col}" stroke-width="${w.toFixed(1)}" stroke-linecap="round"/>`;
      out += `<circle cx="${p0[0].toFixed(1)}" cy="${p0[1].toFixed(1)}" r="${(w * 0.9 + 3 * u).toFixed(1)}" fill="${col}" stroke="${ctx.theme.pill}" stroke-width="${(1.5 * u).toFixed(1)}"/>`;
      if (raw < 1) { const h = fn(p); out += `<circle cx="${h[0].toFixed(1)}" cy="${h[1].toFixed(1)}" r="${(w * 0.8).toFixed(1)}" fill="#ffffff"/>`; }
      else {
        for (let k = 0; k < 2; k++) { const ph = (((t - s - dur) * 0.45) + k / 2) % 1, q = fn(ph);
          out += `<circle cx="${q[0].toFixed(1)}" cy="${q[1].toFixed(1)}" r="${(w * 0.55).toFixed(1)}" fill="#ffffff" fill-opacity="0.9"/>`; }
        if (f.label) { const m = fn(0.5), a = easeOut(clamp((t - s - dur) / 0.4));
          ctx.labels.push(() => label(ctx, m[0], m[1], f.label, { size: 24, prefer: 'above', alpha: a, gap: 10 })); }
      }
    });
    return out;
  },

  network(l, ctx, t) {
    const u = ctx.u, step = l.stagger ?? 0.25, nodes = l.nodes, linkStart = l.start + nodes.length * step;
    const idx = new Map(nodes.map((n) => [n.id, n]));
    let out = '';
    (l.links || []).forEach((k, i) => {
      const raw = clamp((t - (linkStart + i * 0.2)) / 0.6);
      if (raw <= 0) return;
      const a = idx.get(k.a), b = idx.get(k.b);
      const fn = bez(ctx.proj(a.at), ctx.proj(b.at), 0.1), d = pathOf(polyline(fn, easeInOut(raw)));
      out += `<path d="${d}" fill="none" stroke="${tc(ctx.theme, l.color) || ctx.theme.accent2}" stroke-opacity="0.9" stroke-width="${(2.6 * u).toFixed(1)}" stroke-linecap="round"/>`;
    });
    nodes.forEach((n, i) => {
      const raw = clamp((t - (l.start + i * step)) / 0.5);
      if (raw <= 0) return;
      const [x, y] = ctx.proj(n.at);
      const col = n.hub ? ctx.theme.accent : (tc(ctx.theme, l.color) || ctx.theme.accent2);
      const r = Math.max(0.01, (n.hub ? 14 : 9) * u * easeOutBack(raw));
      if (n.hub) { const ph = ((t - l.start) * 0.7) % 1;
        out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${(r + ph * 34 * u).toFixed(1)}" fill="none" stroke="${col}" stroke-width="${(2 * u).toFixed(1)}" stroke-opacity="${(0.7 * (1 - ph)).toFixed(3)}"/>`; }
      out += `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="${col}" stroke="${ctx.theme.pill}" stroke-width="${(2 * u).toFixed(1)}"/>`;
      if (n.label) ctx.labels.push(() => label(ctx, x, y, n.label, { size: 28, prefer: n.prefer || 'right', alpha: easeOut(raw) }));
    });
    return out;
  },

  caption(l, ctx, t) {
    const raw = clamp((t - l.start) / 0.6);
    if (raw <= 0) return '';
    const u = ctx.u, a = easeOut(raw), T = ctx.theme.title || { family: FONT, weight: 600, style: 'normal', caps: false, size: 1, spacing: 0 }, s = (l.size || 40) * u * T.size;
    const x = (l.at?.[0] ?? 0.06) * ctx.W, y = (l.at?.[1] ?? 0.9) * ctx.H;
    ctx.rects.push({ x, y: y - s, w: l.text.length * s * 0.56, h: s * 1.4 });
    return `<g opacity="${a.toFixed(3)}"><rect x="${x.toFixed(1)}" y="${(y - s * 1.05).toFixed(1)}" width="${(6 * u).toFixed(1)}" height="${(s * 1.35).toFixed(1)}" fill="${ctx.theme.accent}"/>` +
      `<text x="${(x + 20 * u).toFixed(1)}" y="${y.toFixed(1)}" font-family="${T.family}" font-weight="${T.weight}" font-style="${T.style}" letter-spacing="${(T.spacing * u).toFixed(1)}" font-size="${s.toFixed(1)}" fill="${ctx.theme.text}">${esc(T.caps ? l.text.toUpperCase() : l.text)}</text></g>`;
  }
};

export function drawLayer(l, ctx, t) {
  return drawers[l.kind](l, ctx, t);
}

export { lerpHex, esc, FONT, label };
