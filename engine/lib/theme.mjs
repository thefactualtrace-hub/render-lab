// One theme object. Never inline a colour in a layer.
export const themes = {
  night: { bg0: '#16202c', bg1: '#0a0f16', land: '#26374a', landDim: '#1a2634', border: '#3d5570',
           accent: '#f2b134', accent2: '#5fd0c5', text: '#eef3f9', sub: '#8fa3b8', pill: '#0b121a' },
  pitch: { bg0: '#10281c', bg1: '#06120c', land: '#1f4a35', landDim: '#153325', border: '#34795a',
           accent: '#f4efc9', accent2: '#f2b134', text: '#f4f8f2', sub: '#8fb8a2', pill: '#07140d' },
  chalk: { bg0: '#f1ecdf', bg1: '#e3dccb', land: '#cfc5ad', landDim: '#ddd4bf', border: '#a89d84',
           accent: '#b3261e', accent2: '#1d4e89', text: '#1d1a14', sub: '#6e6552', pill: '#f7f3e8' }
};

// House looks. Colours: ONE hero (accent), one secondary (accent2), one neutral-ish (accent3). Scenes may say "color": "accent2".
const TITLE_SERIF = { family: 'Newsreader', weight: 600, style: 'italic', caps: false, size: 1.12, spacing: 0 };
themes.ledger = { bg0: '#16202c', bg1: '#0a0f16', land: '#26374a', landDim: '#1a2634', border: '#3d5570',
  accent: '#f2b134', accent2: '#8fb4d9', accent3: '#b7a58a', text: '#eef3f9', sub: '#8fa3b8', pill: '#0b121a',
  title: TITLE_SERIF, grain: 1, vignette: 'PI/6' };
themes.paper = { bg0: '#f4efe3', bg1: '#e6decb', land: '#d8ceb7', landDim: '#e3dac8', border: '#aea288',
  accent: '#a4262c', accent2: '#2f5d7c', accent3: '#8a7440', text: '#1e1a13', sub: '#6f6654', pill: '#fbf8ef',
  title: TITLE_SERIF, grain: 0.6, vignette: 'PI/9' };
themes.floodlight = { bg0: '#0e1d16', bg1: '#050c08', land: '#1c3a2c', landDim: '#142a20', border: '#2f6048',
  accent: '#c9f23a', accent2: '#f2f5ee', accent3: '#6fbf8a', text: '#f3f7f0', sub: '#8fb3a0', pill: '#07120c',
  title: { family: 'Inter', weight: 800, style: 'normal', caps: true, size: 0.92, spacing: 1.5 }, grain: 1.2, vignette: 'PI/5' };
export const tc = (th, c) => (typeof c === 'string' && /^(accent[23]?|text|sub)$/.test(c) ? th[c] : c);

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
