import { t } from './i18n.js';
// Shared tokens, theme switching and chart helpers

// ── colour maths (OKLCH) ─────────────────────────────────────
const hex2rgb = h => { h = h.replace('#', ''); if (h.length === 3) h = h.split('').map(c => c + c).join(''); const n = parseInt(h, 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
const lin = c => { c /= 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; };
const delin = c => 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function rgb2oklch([r, g, b]) {
  r = lin(r); g = lin(g); b = lin(b);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [L, Math.hypot(A, B), (Math.atan2(B, A) * 180 / Math.PI + 360) % 360];
}
function oklch2rgbRaw(L, C, H) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s];
}
function oklch2rgb(L, C, H) {
  let c = C;
  for (let i = 0; i < 30; i++) { // reduce chroma until in sRGB gamut
    const v = oklch2rgbRaw(L, c, H);
    if (v.every(x => x >= -0.0005 && x <= 1.0005)) return v.map(x => Math.round(Math.min(255, Math.max(0, delin(Math.min(1, Math.max(0, x)))))));
    c *= 0.9;
  }
  return oklch2rgbRaw(L, 0, H).map(x => Math.round(delin(Math.min(1, Math.max(0, x)))));
}
const rgbHex = a => '#' + a.map(x => x.toString(16).padStart(2, '0')).join('');

export const DEFAULT_ACCENT = '#9184d9';
const BASE_RAMP = ['#f5f4ff', '#e7e5fe', '#d2cefd', '#b5abfc', '#968ae0', '#796cbf', '#5d5294', '#423a6a', '#2b2741'];
const BASE_LCH = BASE_RAMP.map(h => rgb2oklch(hex2rgb(h)));
const BASE_C = rgb2oklch(hex2rgb(DEFAULT_ACCENT))[1];

// Nocturne accent ramp re-generated for any colour: same lightness steps, the colour's hue and chroma
export function accentRamp(hex) {
  if (!/^#?[0-9a-f]{3,6}$/i.test(hex || '') || hex.toLowerCase() === DEFAULT_ACCENT) return BASE_RAMP.slice();
  const [, C, H] = rgb2oklch(hex2rgb(hex));
  const k = C / BASE_C;
  return BASE_LCH.map(([L, c]) => rgbHex(oklch2rgb(L, c * k, H)));
}

export const ACCENT_PRESETS = [
  ['#9184d9', 'Nocturne'], ['#6f8fe8', 'Blue'], ['#4fb3c8', 'Cyan'], ['#5fbf8f', 'Green'],
  ['#d9b45a', 'Gold'], ['#e0895e', 'Orange'], ['#e07a9b', 'Rose'], ['#8e97aa', 'Steel']
];

// Background types. `stops` are [r,g,b,a] (158° gradient); `layers` are painted on top:
//   blob   soft radial light — hue is relative to the accent, so it follows the colour you pick
//   rim    specular inner edge, brightest top-left (what makes a pane read as glass)
//   streak diagonal reflection band       grain  frosted-glass noise       shade  darker bottom
//   sheen  light falling from the top     mesh / grid / weave  pattern types
// `glass` panes let the desktop through and get a little denser when tinted.
// `lightBg` themes get dark text when the text colour is on Auto. `lift` = how far tint may raise a very dark base.
// `studio` / `daylight` are neutral canvases lit by the mood light (see ditheredBg): green on a good day, rose on a bad one.
export const THEMES = {
  studio: { label: 'Studio', stops: [[21, 22, 25, 1], [13, 14, 16, 1]], edge: '0 0 0 1px rgba(255,255,255,.09),0 18px 44px rgba(0,0,0,.5)', hairWhite: .16, ink: '#eff0f2', up: '#4cd39b', down: '#ff7b86', mood: .2,
    layers: [{ type: 'grain', a: .006 }, { type: 'rim', a: .09 }] },
  daylight: { label: 'Daylight', stops: [[250, 250, 251, 1], [238, 239, 242, 1]], lightBg: true, edge: '0 0 0 1px rgba(20,22,30,.10),0 18px 44px rgba(20,22,30,.22)', hairWhite: .8, ink: '#17191e', up: '#077648', down: '#bf2a3e', mood: .16,
    layers: [{ type: 'rim', a: .7 }] },
  system: { label: 'Like the system', system: true },
  acrylic: { label: 'Acrylic', stops: [[48, 51, 72, .88], [22, 24, 38, .94]], edge: '0 0 0 1px rgba(233,233,237,.10),0 10px 30px rgba(0,0,0,.55)', hair: .5,
    layers: [{ type: 'blob', cx: .02, cy: -.18, r: .95, hue: 0, a: .2 }, { type: 'streak', pos: .3, width: .12, a: .045 }, { type: 'grain', a: .012 },
      { type: 'shade', stop: .55, a: .18 }, { type: 'rim', a: .2 }] },
  solid: { label: 'Solid colour', custom: 'solid' },
  gradient: { label: 'Gradient', custom: 'gradient' },
  blueprint: { label: 'Blueprint', stops: [[20, 30, 60, .98], [10, 15, 34, .99]], edge: '0 0 0 1px #2a3a66,0 10px 30px rgba(0,0,0,.5)', hair: .45,
    layers: [{ type: 'grid2', minor: 12, major: 60, a: .07 }, { type: 'blob', cx: .1, cy: -.2, r: .85, hue: 0, a: .12 }, { type: 'shade', stop: .5, a: .22 }, { type: 'rim', a: .14 }] },
  carbon: { label: 'Carbon', stops: [[30, 31, 36, 1], [16, 17, 21, 1]], edge: '0 0 0 1px #2f3036,0 8px 24px rgba(0,0,0,.6)', hairWhite: .14,
    layers: [{ type: 'carbon', cell: 6, a: .06 }, { type: 'sheen', a: .05, stop: .45 }, { type: 'shade', stop: .5, a: .2 }, { type: 'rim', a: .1 }] }
};
// older builds had more background types — map them onto the current ones
export const LEGACY_THEMES = {
  slate: ['solid', '#232532'], ink: ['solid', '#1b1d2c'], oled: ['solid', '#000000'], indigo: ['solid', '#262b66'], porcelain: ['solid', '#eef0f6'],
  clear: ['acrylic'], frost: ['acrylic'], aurora: ['gradient'], mesh: ['gradient'], ember: ['gradient']
};
export const DEFAULT_BG = '#16171f';
export const DEFAULT_GRADIENT = ['#3b2f80', '#0f4b5c', '#5c1f45'];
export const GRADIENT_PRESETS = [
  ['#3b2f80', '#0f4b5c', '#5c1f45'], ['#1d3c78', '#0e6b5c'], ['#5a2a1a', '#1f1530', '#7a3b12'], ['#0f3d2e', '#13263f'],
  ['#4a1942', '#14213d', '#7b2d26'], ['#202020', '#3a3a3a']
];
export const SOLID_PRESETS = ['#16171f', '#000000', '#1b1d2c', '#232532', '#262b66', '#13312a', '#3a1a24', '#eef0f6'];

let CUSTOM = { color: DEFAULT_BG, colors: DEFAULT_GRADIENT };
const hexOk = h => /^#[0-9a-f]{6}$/i.test(h || '');
export function setCustomBg(color, colors) {
  const cs = (Array.isArray(colors) ? colors : []).filter(hexOk).slice(0, 3);
  CUSTOM = { color: hexOk(color) ? color.toLowerCase() : DEFAULT_BG, colors: cs.length >= 2 ? cs : DEFAULT_GRADIENT };
}
const mixRgb = (a, b, k = .5) => a.map((v, i) => Math.round(v + (b[i] - v) * k));

// 'system' follows Windows / macOS (Electron passes it on through prefers-color-scheme)
const sysQuery = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
export const systemLight = () => !!(sysQuery && sysQuery.matches);
export function onSystemTheme(fn) { if (!sysQuery) return () => {}; sysQuery.addEventListener('change', fn); return () => sysQuery.removeEventListener('change', fn); }

// the full definition of a background type (solid / gradient are built from the user's colours)
export function themeDef(key) {
  if (LEGACY_THEMES[key]) key = LEGACY_THEMES[key][0];
  if (key === 'system') key = systemLight() ? 'daylight' : 'studio';
  const base = THEMES[key] || THEMES.studio;
  if (base.custom === 'solid') {
    const c = hex2rgb(CUSTOM.color);
    const [L, C, H] = rgb2oklch(c);
    const light = L > 0.62;
    const top = oklch2rgb(Math.min(1, L + (light ? 0.015 : 0.035)), C, H);
    return { ...base, stops: [[...top, 1], [...c, 1]], lightBg: light, fixed: true,
      edge: light ? '0 0 0 1px rgba(20,22,40,.14),0 16px 40px rgba(0,0,0,.24)' : '0 0 0 1px rgba(233,233,237,.10),0 10px 28px rgba(0,0,0,.55)',
      hairWhite: light ? .5 : .16, layers: [{ type: 'grain', a: .006 }, { type: 'rim', a: light ? .6 : .12 }] };
  }
  if (base.custom === 'gradient') {
    const cs = CUSTOM.colors.map(hex2rgb);
    const corners = cs.length >= 3 ? [cs[0], cs[1], cs[2], mixRgb(cs[1], cs[2])] : [cs[0], mixRgb(cs[0], cs[1]), mixRgb(cs[0], cs[1]), cs[1]];
    const avgL = cs.reduce((a, c) => a + rgb2oklch(c)[0], 0) / cs.length;
    const light = avgL > 0.68;
    const dark = mixRgb(cs[0], [8, 9, 14], .55);
    return { ...base, stops: [[...dark, 1]], lightBg: light, fixed: true,
      edge: light ? '0 0 0 1px rgba(20,22,40,.14),0 16px 40px rgba(0,0,0,.24)' : '0 0 0 1px rgba(233,233,237,.10),0 12px 34px rgba(0,0,0,.55)',
      hairWhite: .3, layers: [{ type: 'mesh', rgb: corners, a: .96 }, { type: 'blob', cx: .1, cy: -.15, r: .7, rgb: [255, 255, 255], a: light ? .1 : .06 },
        { type: 'grain', a: .01 }, { type: 'shade', stop: .45, a: light ? .05 : .22 }, { type: 'rim', a: .16 }] };
  }
  return base;
}

// Tint moves a stop towards the accent in OKLab (smooth hue change, no jump at low values)
// and lifts very dark bases a little, otherwise the colour can't show on near-black.
// 0 = the background's own colour, 1 = clearly the accent colour.
function tintStop([r, g, b, a], hue, chroma, t, opt = {}) {
  if (!t) return [r, g, b, a];
  const [L, C, H] = rgb2oklch([r, g, b]);
  const rad = Math.PI / 180;
  const lift = opt.lift ?? 0.2;
  // light panes under light text (clear glass) go darker when tinted — milky pastel would swallow the text
  const L2 = opt.light ? L - 0.025 * t
    : opt.glass && L > 0.5 ? L + (0.42 - L) * t
      : L + (Math.max(L, lift) - L) * t + 0.025 * t;
  if (opt.neutral != null) {
    // black / white / grey accent: no hue to take on — move towards that lightness (kept dark enough for text)
    const Ln = L + (opt.neutral - L) * t;
    const [nr, ng, nb] = oklch2rgb(Ln, C * (1 - t), H);
    return [nr, ng, nb, a];
  }
  const A = C * Math.cos(H * rad) * (1 - t) + chroma * Math.cos(hue * rad) * t;
  const B = C * Math.sin(H * rad) * (1 - t) + chroma * Math.sin(hue * rad) * t;
  const [nr, ng, nb] = oklch2rgb(L2, Math.hypot(A, B), (Math.atan2(B, A) / rad + 360) % 360);
  return [nr, ng, nb, opt.glass ? a + (Math.min(1, a + 0.28) - a) * t : a];
}
const css = ([r, g, b, a]) => a >= 1 ? `rgb(${r},${g},${b})` : `rgba(${r},${g},${b},${a})`;
const accHex = a => (/^#[0-9a-f]{6}$/i.test(a || '') ? a : DEFAULT_ACCENT);

export function themeCss(key, accent = DEFAULT_ACCENT, tint = 0) {
  const t = themeDef(key);
  const [aL, C, H] = rgb2oklch(hex2rgb(accHex(accent)));
  // how saturated the tinted background gets: follows the accent, but always visible
  const tc = t.lightBg ? Math.min(0.07, Math.max(0.035, C * 0.45)) : Math.min(0.15, Math.max(0.055, C * 1.05));
  const neutral = C < 0.03 ? (t.lightBg ? Math.max(0.82, Math.min(0.97, aL)) : Math.max(0.04, Math.min(0.3, aL * 0.3))) : null;
  const opt = { light: t.lightBg, glass: t.glass, lift: t.lift, neutral };
  const k = t.fixed ? 0 : Math.min(1, Math.max(0, tint));        // solid / gradient use the picked colours as they are
  const raw = t.stops.map(s => tintStop(s, H, tc, k, opt));
  const stops = raw.map(css);
  const bg = stops.length > 1 ? `linear-gradient(158deg,${stops[0]},${stops[1]})` : `linear-gradient(${stops[0]},${stops[0]})`;
  return { ...t, bg, raw, hue: H, chroma: C };
}

// ── text colour ──────────────────────────────────────────────
export const TEXT_PRESETS = [
  ['auto', 'Auto'], ['#e9e9ed', 'Soft white'], ['#ffffff', 'Bright white'], ['#f2e8d8', 'Warm'],
  ['#dde9f7', 'Ice'], ['#dcf3e6', 'Mint'], ['#1c1f2e', 'Dark']
];
const BASE_NEUTRAL = ['#f3f5fe', '#e4e7f5', '#cfd3e5', '#b2b6ca', '#9397ab', '#75798c', '#595d6c', '#3f424d', '#292b31'];
const BASE_N_LCH = BASE_NEUTRAL.map(h => rgb2oklch(hex2rgb(h)));
const L_TEXT = rgb2oklch(hex2rgb('#e9e9ed'))[0], L_900 = BASE_N_LCH[8][0];

export function resolveText(textColor, themeKey) {
  if (!textColor || textColor === 'auto') { const t = themeDef(themeKey); return t.ink || (t.lightBg ? '#1c1f2e' : '#e9e9ed'); }
  return /^#[0-9a-f]{6}$/i.test(textColor) ? textColor.toLowerCase() : '#e9e9ed';
}
// neutral ramp for any text colour: 100 = most prominent … 900 = closest to the background
export function textRamp(hex) {
  if (hex === '#e9e9ed') return BASE_NEUTRAL.slice();
  const [L0, C0, H0] = rgb2oklch(hex2rgb(hex));
  const dark = L0 < 0.55;
  const Lb = dark ? 0.94 : 0.26;
  return BASE_N_LCH.map(([L]) => {
    const p = (L - L_900) / (L_TEXT - L_900);
    const Li = Math.min(0.995, Math.max(0.05, Lb + (L0 - Lb) * p));
    return rgbHex(oklch2rgb(Li, C0 * Math.max(0.25, Math.min(1, p)), H0));
  });
}

// P/L colours — darker on light backgrounds so they stay readable
export let UP = '#4cd39b';
export let DOWN = '#ff7b86';

export function applyTheme(key, accent = DEFAULT_ACCENT, tint = 0, textColor = 'auto', bgColor, bgColors) {
  setCustomBg(bgColor, bgColors);
  const s = document.body.style;
  const acc = accHex(accent);
  const t = themeCss(key, acc, tint);
  const text = resolveText(textColor, key);
  const dark = rgb2oklch(hex2rgb(text))[0] < 0.55;
  // dark text ⇒ light surface: flip the accent ramp so "light" accent steps become the dark ones
  const ramp = dark ? accentRamp(acc).reverse() : accentRamp(acc);
  ramp.forEach((c, i) => s.setProperty(`--color-accent-${(i + 1) * 100}`, c));
  // dark text ⇒ a dark accent shade for text/borders (ramp is reversed: [0] darkest … [8] lightest)
  // buttons, links and borders use --color-accent: keep it readable whatever colour was picked
  // (a black accent on a dark card or a white one on a light card would disappear)
  const [, aC, aH] = rgb2oklch(hex2rgb(acc));
  // judged against the background itself, so an odd text-colour choice can't hide the buttons
  let accUi = dark ? ramp[2] : acc;
  const uiL = rgb2oklch(hex2rgb(accUi))[0];
  if (!t.lightBg && uiL < 0.62) accUi = rgbHex(oklch2rgb(0.74, Math.min(aC, 0.16), aH));
  if (t.lightBg && uiL > 0.5) accUi = rgbHex(oklch2rgb(0.42, Math.min(aC, 0.16), aH));
  s.setProperty('--color-accent', accUi);
  s.setProperty('--acc-rgb', hex2rgb(acc).join(','));
  textRamp(text).forEach((c, i) => s.setProperty(`--color-neutral-${(i + 1) * 100}`, c));
  s.setProperty('--color-text', text);
  s.setProperty('--ink-rgb', hex2rgb(text).join(','));
  s.setProperty('--color-divider', `rgba(${hex2rgb(text).join(',')},.16)`);
  UP = dark ? '#077648' : t.up && !t.lightBg ? t.up : '#5fd0a0';
  DOWN = dark ? '#bf2a3e' : t.down && !t.lightBg ? t.down : '#f0808a';
  s.setProperty('--up', UP);
  s.setProperty('--down', DOWN);
  s.setProperty('color-scheme', dark ? 'light' : 'dark');
  s.setProperty('--wg-bg', t.bg);
  s.setProperty('--wg-solid', `rgb(${t.raw[0].slice(0, 3).join(',')})`);
  s.setProperty('--up-strong', dark ? '#4cd39b' : '#12a06a');     // on the inverted app mark
  s.setProperty('--wg-edge', t.edge);
  // opaque surface for popovers + inputs that follows background type, colour and text
  const m = t.raw[0];
  let menu;
  // derived from the background itself (a touch lighter), so menus, inputs and badges always match it —
  // never from the accent hue (a black or grey accent has no real hue and used to come out pink)
  if (t.lightBg) menu = [m[0], m[1], m[2]];
  else {
    const [mL, mC, mH] = rgb2oklch([m[0], m[1], m[2]]);
    menu = oklch2rgb(Math.min(0.4, Math.max(0.17, mL + 0.075)), Math.min(mC * 0.8, 0.05), mH);
  }
  if (dark && !t.lightBg) menu = [236, 237, 243];                // dark text on a dark theme: use a light menu
  if (!dark && t.lightBg) menu = [34, 36, 50];                   // light text on a light theme: use a dark menu
  s.setProperty('--menu-bg', `rgb(${menu.join(',')})`);
  s.setProperty('--color-surface', `rgb(${menu.join(',')})`);
  s.setProperty('--menu-solid', `rgb(${menu.join(',')})`);
  s.setProperty('--cat-ink', dark ? '52%' : '100%');
  s.setProperty('--on-ink', dark ? '#ffffff' : '#101114');      // text on a solid neutral-100 button
  s.setProperty('--caret', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 12 12' fill='none' stroke='${dark ? '#6b6e78' : '#8d909b'}' stroke-width='1.6' stroke-linecap='round' stroke-linejoin='round'><path d='M2.5 4.5 6 8l3.5-3.5'/></svg>`)}")`);
  s.setProperty('--menu-edge', `rgba(${hex2rgb(text).join(',')},.16)`);
  const hairC = t.hair ? (t.soft ? `color-mix(in srgb, ${ramp[1]} ${t.hair * 100}%, transparent)` : `rgba(${hex2rgb(acc).join(',')},${t.hair})`) : `rgba(255,255,255,${t.hairWhite || .18})`;
  s.setProperty('--wg-hair', `linear-gradient(to right,transparent,${hairC},transparent)`);
}

export function applyMotion(m) {
  const b = document.body.classList;
  b.remove('m-full', 'm-subtle', 'm-off');
  b.add('m-' + (m || 'full'));
}

// Card background rendered pixel-by-pixel with triangular dithering.
// Windows composites transparent windows without gradient dithering, which showed
// up as diagonal bands; baking the gradient into an image removes them.
const bgCache = new Map();
export function ditheredBg(key, accent, tint, w, h, overlayAlpha = 0, overlayStop = 0.45, opts = {}) {
  if (key === 'system') key = systemLight() ? 'daylight' : 'studio';
  const id = [key, accent, tint, w, h, overlayAlpha, overlayStop, opts.noRim ? 1 : 0, opts.mood ? opts.mood.color + opts.mood.level : '', opts.radius || 0, CUSTOM.color, CUSTOM.colors.join()].join('|');
  if (bgCache.has(id)) return bgCache.get(id);
  const t = themeCss(key, accent, tint);
  const a0 = t.raw[0], a1 = t.raw[1] || t.raw[0];
  const acc = hex2rgb(accHex(accent));
  const [, aC, aH] = rgb2oklch(acc);
  const achrom = aC < 0.03;
  const hueRgb = (off, L = 0.62, C = Math.max(0.09, aC)) => oklch2rgb(L, achrom ? 0 : C, (aH + off + 360) % 360);
  // mood light: { color, level 0–1 } from the change of the shown period, falls from the top right corner
  const mood = opts.mood && opts.mood.level > 0
    ? [{ type: 'blob', cx: .78, cy: -.22, r: .78, mood: opts.mood.color, a: (t.mood || .1) * (.45 + .55 * opts.mood.level) }, { type: 'blob', cx: .1, cy: -.3, r: .5, mood: opts.mood.color, a: (t.mood || .1) * .35 }] : [];
  const layers = mood.concat(t.layers || []).filter(l => !(opts.noRim && l.type === 'rim')).map(l => {
    if (l.type === 'mesh' && l.rgb) return { ...l, cols: l.rgb };
    if (l.type === 'blob' && l.mood) return { ...l, col: hex2rgb(l.mood) };
    if (l.type === 'blob') return { ...l, col: l.rgb || (l.light ? hueRgb(l.hue || 0, 0.82, Math.max(0.06, aC * 0.8)) : hueRgb(l.hue || 0)) };
    if (l.type === 'mesh') return { ...l, cols: l.hues.map(o => oklch2rgb(l.l, l.c, (aH + o + 360) % 360)) };
    return l;
  });
  const acc2 = achrom ? [150, 170, 220] : oklch2rgb(0.72, Math.max(0.08, aC), aH);   // blueprint lines stay visible with a black accent
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const ctx = cv.getContext('2d');
  const img = ctx.createImageData(w, h);
  const px = img.data;
  const ang = 158 * Math.PI / 180, sx = Math.sin(ang), sy = -Math.cos(ang);
  const len = Math.abs(w * sx) + Math.abs(h * sy);
  const cx = w / 2, cy = h / 2, diag = Math.hypot(w, h);
  let seed = 1234567;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const dith = () => rnd() - rnd();                     // triangular, ±1 LSB
  let gseed = 7654321;                                  // separate stream for grain, so dither stays independent
  const grnd = () => { gseed = (gseed * 22695477 + 1) >>> 0; return gseed / 4294967296; };
  // signed distance to the card's rounded rectangle (radius 22 px, as .wg in app.css; small previews pass their own)
  const R = opts.radius || 22, hw = w / 2 - R, hh = h / 2 - R;
  const edgeDist = (x, y) => {
    const qx = Math.abs(x - w / 2) - hw, qy = Math.abs(y - h / 2) - hh;
    return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - R;
  };
  for (let y = 0; y < h; y++) {
    const ov = overlayAlpha ? Math.max(0, 1 - y / (h * overlayStop)) * overlayAlpha : 0;
    for (let x = 0; x < w; x++) {
      const tt = Math.min(1, Math.max(0, ((x + 0.5 - cx) * sx + (y + 0.5 - cy) * sy) / len + 0.5));
      let A = a0[3] + (a1[3] - a0[3]) * tt;
      // premultiplied colour
      let r = a0[0] * a0[3] + (a1[0] * a1[3] - a0[0] * a0[3]) * tt;
      let g = a0[1] * a0[3] + (a1[1] * a1[3] - a0[1] * a0[3]) * tt;
      let b = a0[2] * a0[3] + (a1[2] * a1[3] - a0[2] * a0[3]) * tt;
      const over = (cr, cg, cb, k) => { r = cr * k + r * (1 - k); g = cg * k + g * (1 - k); b = cb * k + b * (1 - k); A = k + A * (1 - k); };
      for (const l of layers) {
        if (l.type === 'blob') {
          const d = Math.hypot(x - l.cx * w, y - l.cy * h) / (l.r * diag);
          const k = Math.max(0, 1 - d); if (k > 0) over(l.col[0], l.col[1], l.col[2], l.a * k * k * (3 - 2 * k));
        } else if (l.type === 'mesh') {
          const u = x / w, v = y / h, c = l.cols;
          const mix = i => (c[0][i] * (1 - u) + c[1][i] * u) * (1 - v) + (c[2][i] * (1 - u) + c[3][i] * u) * v;
          over(mix(0), mix(1), mix(2), l.a);
        } else if (l.type === 'sheen') {
          const k = Math.max(0, 1 - y / (h * l.stop)); if (k > 0) over(255, 255, 255, l.a * k * k);
        } else if (l.type === 'grid') {
          const gx = x % l.step, gy = y % l.step;
          if (gx === 0 && gy === 0) over(acc[0], acc[1], acc[2], l.a * 4);
          else if (gx === 0 || gy === 0) over(acc[0], acc[1], acc[2], l.a * 0.35);
        } else if (l.type === 'grid2') {
          // blueprint: fine minor grid + stronger major lines, 1 px crisp at any size
          const mx = x % l.major, my = y % l.major;
          if (mx === 0 || my === 0) over(acc2[0], acc2[1], acc2[2], l.a * 1.6);
          else if (x % l.minor === 0 || y % l.minor === 0) over(acc2[0], acc2[1], acc2[2], l.a * 0.5);
        } else if (l.type === 'carbon') {
          // carbon fibre: 2×2 twill of small cells, each a rounded tow with a highlight across it
          const c = l.cell, ix = Math.floor(x / c), iy = Math.floor(y / c);
          const vert = ((ix + (iy >> 1)) & 1) === 0;
          const u = ((vert ? x : y) % c + 0.5) / c;
          const k = (Math.sin(u * Math.PI) - 0.62) * l.a * 2.2;
          if (k > 0) over(255, 255, 255, k); else over(0, 0, 0, -k * 1.4);
        } else if (l.type === 'rim') {
          const e = -edgeDist(x + 0.5, y + 0.5);                         // px inside the edge
          if (e >= 0 && e < 1.6) {
            const light = Math.min(1, Math.max(0.12, 1.2 - 0.95 * (y / h) - 0.35 * (x / w)));
            over(255, 255, 255, l.a * light * (1 - e / 1.6));
          }
        } else if (l.type === 'streak') {
          const u = (x / w * 0.85 + y / h * 0.55) / 1.4;
          const d = (u - l.pos) / l.width;
          if (Math.abs(d) < 3) over(255, 255, 255, l.a * Math.exp(-d * d));
        } else if (l.type === 'grain') {
          const k = (grnd() - 0.5) * 2 * l.a;
          if (k > 0) over(255, 255, 255, k); else over(0, 0, 0, -k);
        } else if (l.type === 'shade') {
          const k = Math.max(0, (y / h - l.stop) / (1 - l.stop));
          if (k > 0) over(0, 0, 0, l.a * k * k);
        } else if (l.type === 'weave') {
          const band = ((x + y) >> 2) & 1, cross = ((x - y + 4096) >> 2) & 1;
          const k = band ^ cross ? l.a : -l.a * 0.6;
          if (k > 0) over(255, 255, 255, k); else over(0, 0, 0, -k);
        }
      }
      if (ov) over(acc[0], acc[1], acc[2], ov);
      const i = (y * w + x) * 4;
      px[i] = Math.round(r / A + dith());
      px[i + 1] = Math.round(g / A + dith());
      px[i + 2] = Math.round(b / A + dith());
      px[i + 3] = Math.round(A * 255 + dith());
    }
  }
  ctx.putImageData(img, 0, 0);
  const url = cv.toDataURL('image/png');
  if (bgCache.size > 40) bgCache.clear();
  bgCache.set(id, url);
  return url;
}

// strength of the mood light from the change in %: 0.25–1 in four steps, so the picture isn't redrawn on every tick
export function moodOf(pct, closed) {
  if (pct == null || !isFinite(pct) || Math.abs(pct) < 0.005) return null;
  const level = Math.ceil(Math.min(1, Math.abs(pct) / 3) * 4) / 4;
  return { color: pct >= 0 ? UP : DOWN, level: closed ? .25 : level };
}

// ── number formatting ────────────────────────────────────────
const nfCache = {};
// `f` formats any number; `f.m` / `f.ms` are for amounts of money and turn into dots while amounts are hidden
export const MASK = '••••';
export function makeFmt(numberFormat, hide = false) {
  const loc = numberFormat === 'cs' ? 'cs-CZ' : 'en-US';
  const dec = numberFormat === 'cs' ? ',' : '.';
  const f = (n, d = 0) => {
    const k = loc + d;
    if (!nfCache[k]) nfCache[k] = new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d });
    return nfCache[k].format(n == null || isNaN(n) ? 0 : n);
  };
  f.dec = dec;
  f.signed = (n, d = 0) => (n >= 0 ? '+' : '−') + f(Math.abs(n), d);
  f.hide = hide;
  f.m = (n, d = 0) => (hide ? MASK : f(n, d));
  f.ms = (n, d = 0) => (hide ? (n >= 0 ? '+' : '−') + MASK : f.signed(n, d));
  f.split = v => {
    if (hide) return { int: MASK, dec: '' };
    const whole = Math.trunc(v);
    let cents = Math.round(Math.abs(v - whole) * 100);
    let w = whole;
    if (cents === 100) { cents = 0; w += v >= 0 ? 1 : -1; }
    return { int: (v < 0 && w === 0 ? '-' : '') + f(w, 0), dec: String(cents).padStart(2, '0') };
  };
  return f;
}

export function agoStr(lastSync, now) {
  if (!lastSync) return t('never');
  const s = Math.max(0, Math.round((now - lastSync) / 1000));
  if (s < 2) return t('just now');
  if (s < 60) return t('{n}s ago', { n: s });
  const m = Math.round(s / 60);
  if (m < 60) return t('{n}m ago', { n: m });
  const d = new Date(lastSync);
  return t('at {t}', { t: String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0') });
}

export function hhmm(ts) {
  if (!ts) return '--:--';
  const d = new Date(ts);
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// ── chart geometry ───────────────────────────────────────────
function pts(series, w, h, pad) {
  const s = series && series.length ? series : [0, 0];
  const arr = s.length === 1 ? [s[0], s[0]] : s;
  const min = Math.min(...arr), max = Math.max(...arr), r = max - min;
  return arr.map((v, i) => [
    (i / (arr.length - 1)) * w,
    r ? pad + (1 - (v - min) / r) * (h - pad * 2) : h / 2
  ]);
}
export function linePath(series, w, h, pad) {
  return pts(series, w, h, pad).map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
}

export const tint = c => `color-mix(in srgb, ${c} 15%, transparent)`;

// distinct colours for charts and allocation (not tied to the accent, so slices are easy to tell apart)
export const CAT = ['#8b9cff', '#5fd4b0', '#f5b85c', '#f2789f', '#b48cff', '#4fc3e8', '#e8875a', '#a8d672'];

// the same colours for text: darker on a light background (--cat-ink), so they can be read
export const inkOf = c => `color-mix(in srgb,${c} var(--cat-ink,100%),var(--color-neutral-100))`;

export const OTHER = '#5a5e6e';

export const catColor = i => CAT[i % CAT.length];
