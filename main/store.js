'use strict';
// Persistent settings, encrypted credentials and NAV history.
// Everything lives in %APPDATA%/T212 Widget (Electron userData).
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  env: 'live',                 // 'live' | 'demo'
  size: 'medium',              // 'small' | 'medium' | 'large' | 'rail'
  largeView: 'chart',          // 'chart' | 'positions' | 'alloc'
  range: '1D',                 // '1D' | '1W' | '1M' | '6M' | 'YTD' | '1Y' | 'ALL'
  theme: 'studio',             // 'studio' | 'acrylic' | 'solid' | 'gradient' | 'blueprint' | 'carbon'
  bgColor: '#16171f',          // colour of the 'solid' background
  bgColors: ['#3b2f80', '#0f4b5c', '#5c1f45'],   // 2–3 colours of the 'gradient' background
  accent: '#9184d9',           // accent colour (hex) — drives the whole Nocturne accent ramp
  tint: 0,                     // 0–1: how much the accent colour tints the background type
  motion: 'full',              // 'full' | 'subtle' | 'off'
  opacity: 1,                  // 0.5 – 1
  numberFormat: 'en',          // 'en' (1,234.56) | 'cs' (1 234,56)
  refreshSeconds: 30,
  displayCurrency: 'account',  // 'account' | 'CZK' | 'EUR' | 'USD' | 'GBP'
  pauseWhenClosed: true,
  fillGaps: true,              // rebuild chart gaps from market prices (Yahoo Finance)
  language: 'cs',              // 'cs' | 'en'
  textColor: 'auto',           // 'auto' or a hex colour
  startWithWindows: true,
  alwaysOnTop: false,
  lockPosition: false,
  showWidget: true,
  widgetPos: null,             // {x, y} top-left of the window
  macMode: 'menubar',          // macOS: 'menubar' | 'desktop' | 'both'
  popoverSize: 'medium',       // size of the menu-bar panel
  menuBarText: 'value',        // macOS menu-bar title: 'value' | 'change' | 'none'
  firstLaunchDone: false,
  osNotify: { enabled: true, alert: true, news: true, event: true },  // system (Windows / macOS) notifications
  newsSubs: {},                // news per instrument: { ticker: { on, sym, name, isin } } — holdings on by default, others off
  newsSources: {},             // news publishers switched off: { key: false }
  newsFeeds: { yahoo: true, google: true, googleCz: true },
  watchlist: [],               // extra instruments to follow: [{ ticker, sym, name, isin }]
  appRange: '1M',              // chart range on the app's overview (separate from the widget's)
  appBounds: null,             // app window position/size
  appMaximized: false,
  autoUpdate: true,            // check GitHub Releases on start, after sleep and daily at 12:00 — always asks first
  skippedVersion: null,        // "Skip this version" → no automatic prompt for it
  heatmapIndex: 'sp500',       // last map on the Heatmaps page: one of indices.HEATMAPS
  privacy: false,              // hide amounts everywhere (percentages stay)
  sideMini: false,             // app sidebar reduced to icons
  benchmark: 'world',          // index the Performance page compares with (see main/benchmarks.js)
  targets: {},                 // target weights for the rebalancing calculator: { ticker: % }
  notes: {},                   // notes on instruments: { ticker: { text, at, remind, sym, name } }
  uiRev: 2,                    // generation of the look (one-time migrations)
  navOrder: [],                // sidebar order (tab keys); [] = default order
  navHidden: []                // sidebar tabs hidden from the menu (Overview can't be hidden)
};

// ── validation: nothing the windows (or an edited settings.json) send may break the app ──
const HEX = /^#[0-9a-f]{6}$/i;
const oneOf = (...l) => v => (l.includes(v) ? v : undefined);
const bool = v => (typeof v === 'boolean' ? v : undefined);
const range = (lo, hi) => v => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : undefined);
const hex = v => (HEX.test(v) ? v : undefined);
const plain = v => (v && typeof v === 'object' && !Array.isArray(v) ? v : undefined);
const nullable = f => v => (v === null ? null : f(v));
const strings = max => v => (Array.isArray(v) ? v.filter(x => typeof x === 'string' && x.length <= 40).slice(0, max) : undefined);
const xy = v => (plain(v) && Number.isFinite(v.x) && Number.isFinite(v.y) ? v : undefined);
const RANGES = ['1D', '1W', '1M', '6M', 'YTD', '1Y', 'ALL'];
const SIZES = ['small', 'medium', 'large', 'rail'];
const CHECK = {
  env: oneOf('live', 'demo'), size: oneOf(...SIZES), popoverSize: oneOf(...SIZES), largeView: oneOf('chart', 'positions', 'alloc'),
  range: oneOf(...RANGES), appRange: oneOf(...RANGES), theme: v => (typeof v === 'string' && /^[a-z]{2,20}$/.test(v) ? v : undefined),
  bgColor: hex, accent: hex, textColor: v => (v === 'auto' ? v : hex(v)),
  bgColors: v => (Array.isArray(v) && v.length >= 2 && v.length <= 3 && v.every(x => HEX.test(x)) ? v : undefined),
  tint: range(0, 1), opacity: range(0.5, 1), refreshSeconds: range(10, 3600), motion: oneOf('full', 'subtle', 'off'),
  numberFormat: oneOf('en', 'cs'), language: oneOf('cs', 'en'), displayCurrency: oneOf('account', 'CZK', 'EUR', 'USD', 'GBP'),
  pauseWhenClosed: bool, fillGaps: bool, startWithWindows: bool, alwaysOnTop: bool, lockPosition: bool, showWidget: bool, autoUpdate: bool,
  privacy: bool, sideMini: bool, firstLaunchDone: bool, appMaximized: bool, widgetPos: nullable(xy), appBounds: nullable(xy),
  macMode: oneOf('menubar', 'desktop', 'both'), menuBarText: oneOf('value', 'change', 'none'), osNotify: plain, newsSubs: plain, newsSources: plain, newsFeeds: plain,
  watchlist: v => (Array.isArray(v) ? v.filter(x => x && typeof x.ticker === 'string').slice(0, 500) : undefined),
  skippedVersion: nullable(v => (typeof v === 'string' ? v.slice(0, 20) : undefined)), heatmapIndex: v => (typeof v === 'string' ? v.slice(0, 20) : undefined),
  navOrder: strings(60), navHidden: strings(60), benchmark: v => (typeof v === 'string' ? v.slice(0, 20) : undefined),
  targets: v => {
    if (!plain(v)) return undefined;
    const out = {};
    for (const [k, x] of Object.entries(v).slice(0, 500)) { const n = Number(x); if (Number.isFinite(n) && n >= 0 && n <= 100) out[k.slice(0, 40)] = n; }
    return out;
  },
  notes: v => {
    if (!plain(v)) return undefined;
    const out = {};
    for (const [k, x] of Object.entries(v).slice(0, 1000)) {
      const text = String((x && x.text) || '').slice(0, 4000);
      if (text.trim() || (x && x.remind)) out[k.slice(0, 40)] = { text, at: Number(x.at) || null, remind: Number(x.remind) || null, sym: String(x.sym || '').slice(0, 20), name: String(x.name || '').slice(0, 120) };
    }
    return out;
  },
  uiRev: range(1, 100)
};
// only known keys with a usable value get through
function clean(patch) {
  const out = {};
  for (const [k, v] of Object.entries(patch || {})) {
    if (!Object.prototype.hasOwnProperty.call(DEFAULTS, k)) continue;
    const x = CHECK[k] ? CHECK[k](v) : v;
    if (x !== undefined) out[k] = x;
  }
  return out;
}

function atomicWrite(file, data) {
  const tmp = file + '.tmp';
  fs.writeFileSync(tmp, data);
  fs.renameSync(tmp, file);
}

// An unreadable file (power cut, a full disk) is set aside instead of being overwritten by the defaults.
function readJson(file, fallback) {
  let txt;
  try { txt = fs.readFileSync(file, 'utf8'); } catch { return fallback; }
  try { return JSON.parse(txt); } catch {
    try { fs.renameSync(file, file + '.damaged'); } catch {}
    return fallback;
  }
}

class Store {
  constructor(dir, safeStorage) {
    this.dir = dir;
    this.safe = safeStorage;
    fs.mkdirSync(dir, { recursive: true });
    this.settingsFile = path.join(dir, 'settings.json');
    this.credsFile = path.join(dir, 'credentials.bin');
    // a GitHub token could be saved by 1.6.x — the option is gone, so is the file
    try { fs.unlinkSync(path.join(dir, 'github-token.bin')); } catch {}
    this.historyFile = path.join(dir, 'history.json');
    const saved = readJson(this.settingsFile, {}) || {};
    this.settings = { ...DEFAULTS, ...clean(saved) };
    // background types from older versions → current ones
    const LEGACY = { slate: ['solid', '#232532'], ink: ['solid', '#1b1d2c'], oled: ['solid', '#000000'], indigo: ['solid', '#262b66'],
      porcelain: ['solid', '#eef0f6'], clear: ['acrylic'], frost: ['acrylic'], aurora: ['gradient'], mesh: ['gradient'], ember: ['gradient'] };
    const lg = LEGACY[this.settings.theme];
    if (lg) { this.settings.theme = lg[0]; if (lg[1]) this.settings.bgColor = lg[1]; }
    // 2.0 brought a new look: the former default background moves to the new default once (it can be picked again)
    if (Object.keys(saved).length && !saved.uiRev && this.settings.theme === 'acrylic' && !(this.settings.tint > 0)) this.settings.theme = DEFAULTS.theme;
    this.settings.uiRev = DEFAULTS.uiRev;
    this.history = readJson(this.historyFile, null) || { points: [], dayBase: null, posHist: {}, last: null };
    if (!Array.isArray(this.history.points)) this.history.points = [];
    if (!this.history.posHist) this.history.posHist = {};
    this._histTimer = null;
  }

  // ── settings ────────────────────────────────────────────────
  get(k) { return this.settings[k]; }
  all() { return { ...this.settings }; }
  set(patch) {
    Object.assign(this.settings, clean(patch));
    atomicWrite(this.settingsFile, JSON.stringify(this.settings, null, 2));
    return this.all();
  }

  // ── credentials (Windows DPAPI via Electron safeStorage) ────
  getCreds() {
    try {
      const buf = fs.readFileSync(this.credsFile);
      const txt = this.safe && this.safe.isEncryptionAvailable()
        ? this.safe.decryptString(buf)
        : buf.toString('utf8');
      const c = JSON.parse(txt);
      return c && c.key && c.secret ? c : null;
    } catch { return null; }
  }
  setCreds(c) {
    const txt = JSON.stringify({ key: c.key, secret: c.secret });
    fs.writeFileSync(this.credsFile, this.seal(txt));
  }
  // Windows DPAPI / macOS Keychain. If encryption isn't available there, refuse instead of
  // falling back to plain text. (Plain text only for tests without Electron.)
  seal(txt) {
    if (this.safe && this.safe.isEncryptionAvailable()) return this.safe.encryptString(txt);
    if (this.safe && (process.platform === 'win32' || process.platform === 'darwin')) {
      throw new Error('Secure storage is unavailable — the key was not saved.');
    }
    return Buffer.from(txt, 'utf8');
  }
  clearCreds() { try { fs.unlinkSync(this.credsFile); } catch {} }
  encrypted() { return !!(this.safe && this.safe.isEncryptionAvailable()); }

  // ── history ─────────────────────────────────────────────────
  saveHistorySoon() {
    clearTimeout(this._histTimer);
    this._histTimer = setTimeout(() => this.saveHistory(), 1500);
  }
  saveHistory() {
    compact(this.history);
    try { atomicWrite(this.historyFile, JSON.stringify(this.history)); } catch {}
  }
  clearHistory() {
    this.history = { points: [], dayBase: null, posHist: {}, last: this.history.last, symbols: this.history.symbols };
    this.saveHistory();
  }
}

// Keep full resolution for 48 h, one point per 15 min up to 90 days, then daily.
function compact(h) {
  const now = Date.now();
  const H48 = 48 * 3600e3, D90 = 90 * 86400e3;
  const out = [];
  let lastBucket = null;
  for (const p of h.points) {
    const age = now - p[0];
    if (age <= H48) { out.push(p); lastBucket = null; continue; }
    const size = age <= D90 ? 15 * 60e3 : 86400e3;
    const b = Math.floor(p[0] / size) + ':' + size;
    if (b === lastBucket) out[out.length - 1] = p; // keep the latest point of each bucket
    else { out.push(p); lastBucket = b; }
  }
  h.points = out;
}

module.exports = { Store, DEFAULTS, clean };
