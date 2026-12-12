import { geoNaturalEarth1, geoPath } from 'd3-geo';
import { interpolateZoom } from 'd3-interpolate';
import { clamp, easeInOut } from './theme.mjs';

// Reference plane: Natural Earth at scale 1. A "view" is [cx, cy, width] in that plane.
const ref = geoNaturalEarth1().scale(1).translate([0, 0]);
const bounds = geoPath(ref).bounds({ type: 'Sphere' });
export const WORLD_W = bounds[1][0] - bounds[0][0];

// Frame a set of [lon,lat] points: returns { center, zoom } with padding (fraction of the view).
export function fitView(points, aspect = 16 / 9, pad = 0.18) {
  const xy = points.map((p) => ref(p));
  const xs = xy.map((q) => q[0]), ys = xy.map((q) => q[1]);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const w = Math.max((x1 - x0) * (1 + 2 * pad), (y1 - y0) * (1 + 2 * pad) * aspect, WORLD_W / 2 ** 7);
  return { center: ref.invert([(x0 + x1) / 2, (y0 + y1) / 2]), zoom: clamp(Math.log2(WORLD_W / w), 0, 9) };
}

export function makeCamera(keys, W, H) {
  const ks = [...keys].sort((a, b) => a.t - b.t);
  const views = ks.map((k) => {
    const [x, y] = ref(k.center);
    return { t: k.t, v: [x, y, WORLD_W / Math.pow(2, k.zoom)] };
  });
  const segs = [];
  for (let i = 0; i < views.length - 1; i++) {
    segs.push({ t0: views[i].t, t1: views[i + 1].t, f: interpolateZoom(views[i].v, views[i + 1].v) });
  }
  const viewAt = (t) => {
    if (!segs.length || t <= views[0].t) return views[0].v;
    if (t >= views[views.length - 1].t) return views[views.length - 1].v;
    const s = segs.find((g) => t >= g.t0 && t <= g.t1);
    return s.f(easeInOut(clamp((t - s.t0) / (s.t1 - s.t0))));
  };
  return {
    end: views[views.length - 1].t,
    at(t) {
      const [cx, cy, w] = viewAt(t);
      const k = W / w;
      const proj = geoNaturalEarth1().scale(k).translate([W / 2 - k * cx, H / 2 - k * cy])
        .clipExtent([[-40, -40], [W + 40, H + 40]]).precision(1);
      proj.worldPx = k * WORLD_W;
      proj.zoom = Math.log2(WORLD_W / w);
      return proj;
    }
  };
}
