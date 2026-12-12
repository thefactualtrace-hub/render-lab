// One theme object. Never inline a colour in a layer.
export const themes = {
  night: { bg0: '#16202c', bg1: '#0a0f16', land: '#26374a', landDim: '#1a2634', border: '#3d5570',
           accent: '#f2b134', accent2: '#5fd0c5', text: '#eef3f9', sub: '#8fa3b8', pill: '#0b121a' },
  pitch: { bg0: '#10281c', bg1: '#06120c', land: '#1f4a35', landDim: '#153325', border: '#34795a',
           accent: '#f4efc9', accent2: '#f2b134', text: '#f4f8f2', sub: '#8fb8a2', pill: '#07140d' },
  chalk: { bg0: '#f1ecdf', bg1: '#e3dccb', land: '#cfc5ad', landDim: '#ddd4bf', border: '#a89d84',
           accent: '#b3261e', accent2: '#1d4e89', text: '#1d1a14', sub: '#6e6552', pill: '#f7f3e8' }
};

export const quality = {
  draft: { w: 1280, h: 720, fps: 24, crf: 26, preset: 'veryfast', grain: 3, rate: [] },
  final: { w: 1920, h: 1080, fps: 30, crf: 20, preset: 'medium', grain: 2, rate: ['-maxrate', '14M', '-bufsize', '28M'] }
};

export function lerpHex(a, b, t) {
  const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [r1, g1, b1] = p(a), [r2, g2, b2] = p(b);
  const m = (x, y) => Math.round(x + (y - x) * t).toString(16).padStart(2, '0');
  return `#${m(r1, r2)}${m(g1, g2)}${m(b1, b2)}`;
}

export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeOutBack = (t) => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); };
