'use strict';
const { app, BrowserWindow, ipcMain, Tray, Menu, screen, shell, safeStorage, nativeTheme, net, nativeImage, powerMonitor, dialog, Notification } = require('electron');
const fs = require('fs');
const path = require('path');
const { Store } = require('./store');
const { Poller, rangeStart, shortTicker, localDate } = require('./t212');
const { Library } = require('./library');
const { Notifier } = require('./notify');
const { News } = require('./news');
const { IndexMap, PortfolioMap, HEATMAPS, t212Map } = require('./indices');
const { Updater, installWindows, installMac, macBundle, macCanReplace } = require('./updater');
const autostart = require('./autostart');
const { timedFetch, pool } = require('./net');
const { analyse, incomeOf } = require('./perf');
const { forecast, exposure } = require('./insight');
const { adjustOrders } = require('./splits');
const { BENCHMARKS } = require('./benchmarks');

const SIZES = {
  small: { w: 300, h: 304 },
  medium: { w: 620, h: 304 },
  large: { w: 620, h: 620 },
  rail: { w: 320, h: 704 }
};
const MARGIN = 28;            // transparent room around the card for its shadow
const APP_W = 1280, APP_H = 820, APP_MIN_W = 980, APP_MIN_H = 640;

app.setAppUserModelId('cz.jovan.t212widget');
if (!app.requestSingleInstanceLock()) { app.quit(); process.exit(0); }

let store, poller, lib, notifier, news, widget, appWin, tray, popover, updater;
const IS_MAC = process.platform === 'darwin';
let lastState = null;
let quitting = false;
const ROOT = path.join(__dirname, '..');
const ICON = path.join(ROOT, 'app', 'icon.ico');
const ICON_PNG = path.join(ROOT, 'app', 'icon-32.png');
const TRAY_TEMPLATE = path.join(ROOT, 'app', 'trayTemplate.png');

function effectiveSize() {
  const st = poller ? poller.status : 'loading';
  if (st === 'first-run') return 'medium';
  return SIZES[store.get('size')] ? store.get('size') : 'medium';
}

function winSize(sizeKey) {
  const s = SIZES[sizeKey];
  return { width: s.w + MARGIN * 2, height: s.h + MARGIN * 2 };
}

function clampToScreen(x, y, w, h) {
  const d = screen.getDisplayMatching({ x, y, width: w, height: h });
  const a = d.workArea;
  const nx = Math.min(Math.max(x, a.x - MARGIN), a.x + a.width - w + MARGIN);
  const ny = Math.min(Math.max(y, a.y - MARGIN), a.y + a.height - h + MARGIN);
  return { x: Math.round(nx), y: Math.round(ny) };
}

function defaultPos(w, h) {
  const a = screen.getPrimaryDisplay().workArea;
  return { x: a.x + a.width - w - 12, y: a.y + 12 };
}

function broadcast(ch, payload) {
  for (const w of [widget, appWin, popover]) if (w && !w.isDestroyed()) w.webContents.send(ch, payload);
}

// ── widget window ────────────────────────────────────────────
function createWidget() {
  const size = effectiveSize();
  const { width, height } = winSize(size);
  let pos = store.get('widgetPos') || defaultPos(width, height);
  pos = clampToScreen(pos.x, pos.y, width, height);
  widget = new BrowserWindow({
    x: pos.x, y: pos.y, width, height,
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false,
    fullscreenable: false, skipTaskbar: true, hasShadow: false, show: false,
    alwaysOnTop: !!store.get('alwaysOnTop'),
    backgroundColor: '#00000000',
    title: 'T212 Widget',
    icon: ICON,
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  widget.__size = size;
  widget.setOpacity(Math.min(1, Math.max(0.4, store.get('opacity') || 1)));
  widget.loadFile(path.join(ROOT, 'app', 'widget.html'));
  widget.once('ready-to-show', () => { if (desktopWanted()) widget.showInactive(); });
  let moveT;
  widget.on('moved', () => {
    clearTimeout(moveT);
    moveT = setTimeout(() => {
      if (!widget || widget.isDestroyed()) return;
      const [x, y] = widget.getPosition();
      store.set({ widgetPos: { x, y } });
    }, 300);
  });
  widget.on('close', e => { if (!quitting) { e.preventDefault(); hideWidget(); } });
  widget.on('closed', () => { widget = null; });
}

function applyWidgetSize() {
  if (!widget || widget.isDestroyed()) return;
  const size = effectiveSize();
  if (widget.__size === size) return;
  widget.__size = size;
  const { width, height } = winSize(size);
  const [x, y] = widget.getPosition();
  const p = clampToScreen(x, y, width, height);
  widget.setBounds({ x: p.x, y: p.y, width, height });
}

function desktopWanted() {
  return store.get('showWidget') && (!IS_MAC || store.get('macMode') !== 'menubar');
}
function showWidget() {
  store.set({ showWidget: true });
  if (IS_MAC && store.get('macMode') === 'menubar') store.set({ macMode: 'both' });
  if (!widget) createWidget(); else { widget.showInactive(); }
  broadcast('settings', store.all());
  rebuildTrayMenu();
}
function hideWidget() {
  store.set({ showWidget: false });
  if (widget) widget.hide();
  broadcast('settings', store.all());
  rebuildTrayMenu();
}

// ── macOS menu-bar panel ─────────────────────────────────────
function popoverSizeKey() {
  const st = poller ? poller.status : 'loading';
  if (st === 'first-run') return 'medium';
  return SIZES[store.get('popoverSize')] ? store.get('popoverSize') : 'medium';
}
function createPopover() {
  const size = popoverSizeKey();
  const { width, height } = winSize(size);
  popover = new BrowserWindow({
    width, height, show: false, frame: false, transparent: true, resizable: false, movable: false,
    minimizable: false, maximizable: false, fullscreenable: false, skipTaskbar: true, hasShadow: false,
    alwaysOnTop: true, backgroundColor: '#00000000', title: 'T212 Widget',
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true, backgroundThrottling: false }
  });
  popover.__size = size;
  popover.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  popover.loadFile(path.join(ROOT, 'app', 'widget.html'), { query: { mode: 'popover' } });
  popover.on('blur', () => { if (popover && !popover.webContents.isDevToolsOpened()) popover.hide(); });
  popover.on('closed', () => { popover = null; });
}
function positionPopover() {
  if (!popover || !tray) return;
  const tb = tray.getBounds();
  const [w, h] = popover.getSize();
  const d = screen.getDisplayNearestPoint({ x: tb.x, y: tb.y });
  const a = d.workArea;
  let x = Math.round(tb.x + tb.width / 2 - w / 2);
  x = Math.min(Math.max(x, a.x - MARGIN + 6), a.x + a.width - w + MARGIN - 6);
  const y = Math.round(a.y - MARGIN + 6);
  popover.setPosition(x, y, false);
}
function togglePopover() {
  if (!popover) createPopover();
  if (popover.isVisible()) { popover.hide(); return; }
  positionPopover();
  popover.show();
  popover.focus();
}
function applyPopoverSize() {
  if (!popover) return;
  const size = popoverSizeKey();
  if (popover.__size === size) return;
  popover.__size = size;
  const { width, height } = winSize(size);
  popover.setSize(width, height);
  if (popover.isVisible()) positionPopover();
}

// menu-bar title: portfolio value or day change next to the icon
function fmtNum(n, d) {
  const loc = store.get('numberFormat') === 'cs' ? 'cs-CZ' : 'en-US';
  return new Intl.NumberFormat(loc, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
}
function updateTrayTitle() {
  if (!tray || !IS_MAC) return;
  const mode = store.get('menuBarText');
  const d = lastState && lastState.data;
  if (!d || mode === 'none') { tray.setTitle(''); return; }
  const arrow = d.dayAbs >= 0 ? '▲' : '▼';
  const txt = mode === 'change' || store.get('privacy')
    ? `${arrow} ${fmtNum(Math.abs(d.dayPct), 2)} %`
    : `${fmtNum(d.value, 0)} ${d.currency}  ${arrow}${fmtNum(Math.abs(d.dayPct), 2)}%`;
  tray.setTitle(' ' + txt, { fontType: 'monospacedDigit' });
}

// ── app window (overview, holdings, activity, … and Settings) ──
function boundsOk(b) {
  if (!b || !(b.width >= APP_MIN_W) || !(b.height >= APP_MIN_H)) return false;
  return screen.getAllDisplays().some(d => {
    const a = d.workArea;
    return b.x < a.x + a.width - 80 && b.x + b.width > a.x + 80 && b.y >= a.y - 10 && b.y < a.y + a.height - 60;
  });
}
function saveAppBounds() {
  if (!appWin || appWin.isDestroyed()) return;
  const max = appWin.isMaximized();
  store.set({ appMaximized: max, ...(max || appWin.isMinimized() ? {} : { appBounds: appWin.getBounds() }) });
}
function openApp(route) {
  if (appWin && !appWin.isDestroyed()) {
    if (route) appWin.webContents.send('app-goto', route);
    if (appWin.isMinimized()) appWin.restore();
    appWin.show(); appWin.focus();
    if (IS_MAC) app.focus({ steal: true });
    return;
  }
  const a = screen.getPrimaryDisplay().workArea;
  const saved = store.get('appBounds');
  const w = Math.min(APP_W, a.width - 40), h = Math.min(APP_H, a.height - 40);
  const b = boundsOk(saved) ? saved : { width: w, height: h, x: Math.round(a.x + (a.width - w) / 2), y: Math.round(a.y + (a.height - h) / 2) };
  appWin = new BrowserWindow({
    ...b, minWidth: APP_MIN_W, minHeight: APP_MIN_H,
    show: false, backgroundColor: '#0c0d10', title: 'T212 Widget', icon: ICON,
    ...(IS_MAC ? { titleBarStyle: 'hiddenInset', trafficLightPosition: { x: 20, y: 25 } } : { frame: false }),
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  appWin.loadFile(path.join(ROOT, 'app', 'app.html'), { query: { route: route || '' } });
  appWin.once('ready-to-show', () => {
    if (store.get('appMaximized')) appWin.maximize();
    appWin.show();
    if (IS_MAC) { if (app.dock) app.dock.show(); app.focus({ steal: true }); }
  });
  let bt;
  const later = () => { clearTimeout(bt); bt = setTimeout(saveAppBounds, 400); };
  appWin.on('resize', later); appWin.on('move', later);
  appWin.on('maximize', saveAppBounds); appWin.on('unmaximize', saveAppBounds);
  appWin.on('close', saveAppBounds);
  appWin.on('closed', () => { appWin = null; if (IS_MAC && app.dock) app.dock.hide(); });
  // fresh data for the pages: history (incremental), instrument list (daily), pending orders
  if (store.getCreds()) {
    lib.loadMetadata();
    lib.sync();
    lib.pending().then(() => lib.emitChange('pending')).catch(() => lib.emitChange('pending'));
  }
}
function openSettings(tab) { openApp('settings/' + (tab || 'account')); }

// ── settings side effects ────────────────────────────────────
// 'dark' here would also force prefers-color-scheme in our windows, and the theme "Like the system" would never see a light system
function followTheme() { nativeTheme.themeSource = { system: 'system', daylight: 'light' }[store.get('theme')] || 'dark'; }

function applySettings(patch) {
  // sidebar lists come from the renderer: keep them short arrays of short strings
  for (const k of ['navOrder', 'navHidden']) {
    if (k in patch) patch[k] = Array.isArray(patch[k]) ? patch[k].filter(x => typeof x === 'string').map(x => x.slice(0, 32)).slice(0, 40) : [];
  }
  if ('heatmapIndex' in patch && !HEATMAPS.includes(patch.heatmapIndex)) delete patch.heatmapIndex;
  if ('newsSubs' in patch) {
    const out = {};
    const src = patch.newsSubs && typeof patch.newsSubs === 'object' ? patch.newsSubs : {};
    for (const [tk, v] of Object.entries(src).slice(0, 300)) {
      if (typeof tk !== 'string' || tk.length > 40 || !v || typeof v !== 'object') continue;
      out[tk] = { on: !!v.on, sym: String(v.sym || tk).slice(0, 24), name: String(v.name || '').slice(0, 120), isin: v.isin ? String(v.isin).slice(0, 20) : null };
    }
    patch.newsSubs = out;
  }
  const prev = store.all();
  const next = store.set(patch);
  // a newly followed instrument gets its news right away
  if ('newsSubs' in patch && news) {
    const added = Object.entries(patch.newsSubs).some(([tk, v]) => v.on && !(prev.newsSubs && prev.newsSubs[tk] && prev.newsSubs[tk].on));
    if (added) { clearTimeout(applySettings.newsT); applySettings.newsT = setTimeout(() => newsTick(true).catch(() => {}), 1500); }
    else lib.emitChange('news');
  }
  if ('theme' in patch) followTheme();
  if ('startWithWindows' in patch) applyAutostart(next.startWithWindows);
  if (widget && !widget.isDestroyed()) {
    if ('alwaysOnTop' in patch) widget.setAlwaysOnTop(!!next.alwaysOnTop, 'floating');
    if ('opacity' in patch) widget.setOpacity(Math.min(1, Math.max(0.4, next.opacity)));
  }
  if ('size' in patch) applyWidgetSize();
  if ('popoverSize' in patch) applyPopoverSize();
  if ('menuBarText' in patch || 'numberFormat' in patch || 'privacy' in patch) updateTrayTitle();
  if ('notes' in patch && notifier) notifier.checkNotes(next.notes);
  if (IS_MAC && 'macMode' in patch) {
    if (next.macMode === 'menubar') { if (widget) widget.hide(); }
    else { if (!next.showWidget) store.set({ showWidget: true }); if (!widget) createWidget(); else widget.showInactive(); }
  }
  if ('showWidget' in patch && patch.showWidget !== prev.showWidget) { next.showWidget ? showWidget() : hideWidget(); }
  if ('env' in patch && next.env !== prev.env) { poller.resetForNewAccount(); lib.reset(); poller.cycle(); }
  if ('refreshSeconds' in patch || 'pauseWhenClosed' in patch || 'displayCurrency' in patch) poller.refreshNow();
  broadcast('settings', next);
  if ('range' in patch || 'displayCurrency' in patch) poller.emitState();
  rebuildTrayMenu();
  return next;
}

function applyAutostart(on) {
  if (!app.isPackaged) return;
  autostart.apply(app, on);
}

// ── tray ─────────────────────────────────────────────────────
const TRAY_CS = {
  'Open app': 'Otevřít aplikaci',
  'Hide widget': 'Skrýt widget', 'Show widget': 'Zobrazit widget', 'Refresh now': 'Obnovit', 'Size': 'Velikost',
  'Small  1×1': 'Malý  1×1', 'Medium  2×1': 'Střední  2×1', 'Large  2×2': 'Velký  2×2', 'Rail': 'Panel',
  'Always on top': 'Vždy navrchu', 'Lock position': 'Zamknout pozici', 'Start with Windows': 'Spouštět s Windows',
  'Settings…': 'Nastavení…', 'Quit': 'Ukončit', 'Open at login': 'Spouštět po přihlášení',
  'Show panel': 'Zobrazit panel', 'Desktop widget': 'Widget na ploše',
  'Both the API key and the secret are required.': 'Je potřeba API klíč i tajný klíč.',
  'Trading 212 returned 401 Unauthorized — check the key and secret.': 'Trading 212 vrátil 401 Unauthorized — zkontroluj klíč a tajný klíč.',
  'Trading 212 returned 403 Forbidden — the key needs the Account data and Portfolio permissions.': 'Trading 212 vrátil 403 Forbidden — klíč potřebuje oprávnění Account data a Portfolio.',
  'Rate limited by Trading 212 — wait a few seconds and try again.': 'Trading 212 omezil počet dotazů — počkej pár sekund a zkus to znovu.',
  // updates
  'Check for updates…': 'Zkontrolovat aktualizace…',
  'Install update {v}…': 'Nainstalovat aktualizaci {v}…',
  'Downloading update… {p} %': 'Stahuji aktualizaci… {p} %',
  // system notifications
  'Price alert': 'Cenový alert', 'News': 'Zpráva', 'Event': 'Událost',
  '{s} is up {p} % today': '{s} dnes roste o {p} %', '{s} is down {p} % today': '{s} dnes klesá o {p} %',
  'your alert ±{a} %': 'tvůj alert ±{a} %',
  '{s} crossed above {v}': '{s} stoupla nad {v}', '{s} fell below {v}': '{s} klesla pod {v}',
  '{s} is {p} % above your average price ({a})': '{s} je {p} % nad tvou průměrnou cenou ({a})',
  '{s} is {p} % below your average price ({a})': '{s} je {p} % pod tvou průměrnou cenou ({a})',
  'your alert {a} % from average': 'tvůj alert {a} % od průměru', 'price {p}': 'cena {p}',
  'results': 'výsledky', 'ex-dividend day': 'ex-dividendový den', 'dividend payout': 'výplata dividendy',
  '{s}: {e} today': '{s}: dnes {e}', '{s}: {e} tomorrow': '{s}: zítra {e}', 'estimate': 'odhad',
  '{n} new news stories': '{n} nových zpráv', '{n} price alerts': '{n} cenových alertů', '{n} calendar events': '{n} událostí v kalendáři',
  '{s}: your reminder': '{s}: tvoje připomínka', 'Your week: {p} %': 'Tvůj týden: {p} %', 'Hide amounts': 'Skrýt částky',
  '{n} weekly summaries': '{n} týdenních souhrnů',
  'T212 Widget is working': 'T212 Widget funguje', 'This is how alerts, news and events will look.': 'Takhle budou vypadat alerty, zprávy a události.'
};
const tr = s => ((store && store.get('language')) !== 'en' && TRAY_CS[s]) || s;
const trv = (s, vars) => Object.entries(vars).reduce((a, [k, v]) => a.split('{' + k + '}').join(v), tr(s));
function rebuildTrayMenu() {
  if (!tray) return;
  const s = store.all();
  const sizeItem = (k, label) => ({ label, type: 'radio', checked: s.size === k, click: () => applySettings({ size: k }) });
  const menu = Menu.buildFromTemplate([
    ...(IS_MAC ? [{ label: tr('Show panel'), click: () => togglePopover() },
      { label: tr('Desktop widget'), type: 'checkbox', checked: desktopWanted(), click: m => applySettings({ macMode: m.checked ? 'both' : 'menubar' }) }]
      : [{ label: s.showWidget ? tr('Hide widget') : tr('Show widget'), click: () => (s.showWidget ? hideWidget() : showWidget()) }]),
    { label: tr('Refresh now'), click: () => poller.refreshNow() },
    { type: 'separator' },
    { label: tr('Hide amounts'), type: 'checkbox', checked: !!s.privacy, click: m => applySettings({ privacy: m.checked }) },
    { label: tr('Size'), submenu: [sizeItem('small', tr('Small  1×1')), sizeItem('medium', tr('Medium  2×1')), sizeItem('large', tr('Large  2×2')), sizeItem('rail', tr('Rail'))] },
    { label: tr('Always on top'), type: 'checkbox', checked: !!s.alwaysOnTop, click: m => applySettings({ alwaysOnTop: m.checked }) },
    { label: tr('Lock position'), type: 'checkbox', checked: !!s.lockPosition, click: m => applySettings({ lockPosition: m.checked }) },
    { label: IS_MAC ? tr('Open at login') : tr('Start with Windows'), type: 'checkbox', checked: !!s.startWithWindows, click: m => applySettings({ startWithWindows: m.checked }) },
    { type: 'separator' },
    { label: tr('Open app'), click: () => openApp() },
    { label: tr('Settings…'), click: () => openSettings() },
    updateMenuItem(),
    { label: tr('Quit'), click: () => { quitting = true; app.quit(); } }
  ]);
  tray.__menu = menu;
  if (!IS_MAC) tray.setContextMenu(menu);   // on macOS left-click opens the panel, right-click the menu
}

function createTray() {
  let img;
  if (IS_MAC) { img = nativeImage.createFromPath(TRAY_TEMPLATE); img.setTemplateImage(true); }
  else img = nativeImage.createFromPath(process.platform === 'win32' ? ICON : ICON_PNG);
  if (img.isEmpty()) img = nativeImage.createFromPath(ICON_PNG);
  tray = new Tray(img);
  tray.setToolTip('T212 Widget');
  if (IS_MAC) {
    tray.on('click', () => togglePopover());
    tray.on('right-click', () => tray.popUpContextMenu(tray.__menu));
  } else {
    tray.on('click', () => ((widget && widget.isVisible()) ? hideWidget() : showWidget()));
    tray.on('double-click', () => openApp());
  }
  rebuildTrayMenu();
}

// ── updates (GitHub Releases) ────────────────────────────────
// When: shortly after start (also covers turning the PC on — the app starts at login),
// after waking from sleep, every day at 12:00, and on demand. Nothing is downloaded without a yes.
// Everything is shown in the app's own small window (theme, colour and text colour of the widget).
const DAILY_HOUR = 12;
const UPDATE_W = 480, UPDATE_H = 400, UPD_MARGIN = 28;
let updateBusy = false, dailyTimer = null, lastPrompt = { version: null, at: 0 }, lastUpdStatus = null;
let updWin = null, updDialog = null, updResolve = null;

function updateMenuItem() {
  const u = updater ? updater.state : { status: 'idle' };
  if (u.status === 'downloading') return { label: trv('Downloading update… {p} %', { p: Math.round((u.progress || 0) * 100) }), enabled: false };
  if (u.status === 'available') return { label: trv('Install update {v}…', { v: u.latest }), click: () => promptUpdate(true) };
  return { label: tr('Check for updates…'), click: () => manualCheck(true) };
}

function setupUpdater() {
  updater = new Updater({
    version: app.getVersion(),
    fetchImpl: (u, o) => net.fetch(u, o),
    tmpDir: app.getPath('temp')
  });
  updater.on('state', u => {
    broadcast('update', u);
    if (updWin && !updWin.isDestroyed()) updWin.webContents.send('update', u);
    if (tray) tray.setToolTip(u.status === 'downloading' ? trv('Downloading update… {p} %', { p: Math.round(u.progress * 100) }) : 'T212 Widget');
    if (u.status !== lastUpdStatus) { lastUpdStatus = u.status; rebuildTrayMenu(); }
  });
  setTimeout(() => autoCheck('startup'), 15e3);
  scheduleDaily();
  powerMonitor.on('resume', () => { scheduleDaily(); setTimeout(() => autoCheck('resume'), 20e3); });
}

function scheduleDaily() {
  clearTimeout(dailyTimer);
  const now = new Date(), next = new Date(now);
  next.setHours(DAILY_HOUR, 0, 0, 0);
  if (next <= now) next.setDate(next.getDate() + 1);
  dailyTimer = setTimeout(() => { autoCheck('daily'); scheduleDaily(); }, next - now);
}

async function autoCheck(reason) {
  if (!store.get('autoUpdate') || updateBusy || !app.isPackaged) return;
  // waking up several times an hour shouldn't mean several checks or prompts
  if (reason === 'resume' && updater.state.checkedAt && Date.now() - updater.state.checkedAt < 3600e3) return;
  const u = await updater.check();
  if (u.status !== 'available' || store.get('skippedVersion') === u.latest) return;
  if (reason === 'resume' && lastPrompt.version === u.latest && Date.now() - lastPrompt.at < 4 * 3600e3) return;
  promptUpdate(false);
}

// from the tray (window for every outcome) or the settings window (result shows inline there)
async function manualCheck(fromTray) {
  if (updateBusy) return updater.state;
  const u = await updater.check();
  if (u.status === 'available') promptUpdate(true);
  else if (fromTray && u.status === 'none') showUpdateWindow({ mode: 'uptodate' }).then(closeUpdateWindow);
  else if (fromTray && u.status === 'error') showUpdateWindow({ mode: 'error', error: u.error, phase: 'check' }).then(closeUpdateWindow);
  return updater.state;
}

// why this install can't replace itself (dev build / no asset / macOS location) — a key for the window, null when it can
function installBlocker(u) {
  if (!app.isPackaged) return 'dev';
  if (!u.hasAsset) return 'noasset';
  if (IS_MAC) {
    const c = macCanReplace(macBundle(app.getPath('exe')));
    if (!c.ok) return c.reason === 'translocated' ? 'translocated' : 'readonly';
  }
  return null;
}

// one small themed window; resolves with the button the user picked ('install', 'later', 'skip', 'open', 'show', 'ok')
function showUpdateWindow(dlg) {
  updDialog = { ...dlg, current: app.getVersion() };
  if (updResolve) { const r = updResolve; updResolve = null; r('later'); }
  const p = new Promise(res => { updResolve = res; });
  if (updWin && !updWin.isDestroyed()) {
    updWin.webContents.send('update-dialog', updDialog);
    updWin.show(); updWin.focus();
    return p;
  }
  const a = screen.getPrimaryDisplay().workArea;
  const W = UPDATE_W + UPD_MARGIN * 2, H = UPDATE_H + UPD_MARGIN * 2;
  updWin = new BrowserWindow({
    width: W, height: H, x: Math.round(a.x + (a.width - W) / 2), y: Math.round(a.y + (a.height - H) / 2),
    frame: false, transparent: true, resizable: false, maximizable: false, minimizable: false, fullscreenable: false,
    alwaysOnTop: true, hasShadow: false, show: false, backgroundColor: '#00000000', title: 'T212 Widget — Update', icon: ICON,
    webPreferences: { preload: path.join(ROOT, 'preload.js'), contextIsolation: true, nodeIntegration: false, sandbox: true }
  });
  updWin.loadFile(path.join(ROOT, 'app', 'update.html'));
  updWin.once('ready-to-show', () => { updWin.show(); updWin.focus(); if (IS_MAC) app.focus({ steal: true }); });
  updWin.on('closed', () => {
    updWin = null;
    if (updResolve) { const r = updResolve; updResolve = null; r('later'); }
  });
  return p;
}
function closeUpdateWindow() { if (updWin && !updWin.isDestroyed()) updWin.close(); }

async function promptUpdate(manual) {
  if (updateBusy || !updater || updater.state.status !== 'available') return;
  updateBusy = true;
  try {
    const u = updater.state;
    const blocker = installBlocker(u);
    const answer = await showUpdateWindow({ mode: 'available', latest: u.latest, notes: u.notes, changes: u.changes || [], blocker });
    lastPrompt = { version: u.latest, at: Date.now() };
    if (answer === 'skip') { store.set({ skippedVersion: u.latest }); broadcast('settings', store.all()); closeUpdateWindow(); return; }
    if (answer !== 'install' && answer !== 'open') { closeUpdateWindow(); return; }
    if (store.get('skippedVersion') === u.latest) store.set({ skippedVersion: null });
    if (blocker || answer === 'open') { shell.openExternal(u.url); closeUpdateWindow(); return; }
    showUpdateWindow({ mode: 'downloading', latest: u.latest });      // same window, now with progress
    const file = await updater.download();
    showUpdateWindow({ mode: 'installing', latest: u.latest });
    if (process.platform === 'win32') await installWindows(file);
    else if (IS_MAC) await installMac(file, macBundle(app.getPath('exe')), process.pid);
    quitting = true;
    try { store.saveHistory(); } catch {}
    app.quit();   // the installer (Windows) / swap script (macOS) starts the new version
  } catch (e) {
    const file = updater && updater.file;
    const answer = await showUpdateWindow({ mode: 'error', phase: 'install',
      error: { kind: (e && e.kind) || 'http', message: String(e && e.message || e) }, file: file && e && e.kind === 'launch' ? file : null });
    if (answer === 'show' && file) shell.showItemInFolder(file);
    closeUpdateWindow();
  } finally {
    updateBusy = false;
  }
}

// ── IPC ──────────────────────────────────────────────────────
function registerIpc() {
  ipcMain.handle('init', e => ({ settings: store.all(), state: poller.payload(), version: app.getVersion(), dataDir: app.getPath('userData'), platform: process.platform,
    update: updater ? updater.state : null, packaged: app.isPackaged,
    ...(appWin && e.sender === appWin.webContents ? { lib: lib.statusPayload(), route: new URL(e.sender.getURL()).searchParams.get('route') || '' } : {}) }));
  ipcMain.handle('lib', async (e, method, args) => {
    if (!appWin || e.sender !== appWin.webContents) return { error: { code: 0, message: 'not allowed' } };
    const fn = Object.prototype.hasOwnProperty.call(LIB, method) ? LIB[method] : null;
    if (!fn) return { error: { code: 0, message: 'unknown method' } };
    try { const r = await fn(args && typeof args === 'object' ? args : {}); return r === undefined ? null : r; }
    catch (err) { return { error: { code: err.status || 0, message: err.message || String(err) } }; }
  });
  ipcMain.handle('open-app', (_e, route) => { openApp(typeof route === 'string' ? route : ''); return true; });
  ipcMain.handle('app-window', (e, action) => {
    if (!appWin || e.sender !== appWin.webContents) return false;
    if (action === 'minimize') appWin.minimize();
    else if (action === 'maximize') (appWin.isMaximized() ? appWin.unmaximize() : appWin.maximize());
    else if (action === 'close') appWin.close();
    return true;
  });
  ipcMain.handle('update-check', () => manualCheck(false));
  ipcMain.handle('update-install', () => { promptUpdate(true); return true; });
  ipcMain.handle('update-dialog', () => updDialog);
  ipcMain.on('update-close', e => { if (updWin && e.sender === updWin.webContents) updWin.close(); });
  ipcMain.on('update-answer', (e, answer) => {
    if (!updWin || e.sender !== updWin.webContents) return;            // only the update window may answer
    const r = updResolve; updResolve = null;
    if (r) r(['install', 'later', 'skip', 'open', 'show', 'ok'].includes(answer) ? answer : 'later');
  });
  ipcMain.handle('hide-popover', () => { if (popover) popover.hide(); return true; });
  ipcMain.handle('set-settings', (_e, patch) => applySettings(patch || {}));
  ipcMain.handle('refresh', () => { poller.refreshNow(); return true; });
  ipcMain.handle('recheck-dividends', () => { poller.recheckDividends(); return true; });
  ipcMain.handle('open-settings', (_e, tab) => { openSettings(tab); return true; });
  ipcMain.handle('hide-widget', () => { hideWidget(); return true; });
  ipcMain.handle('show-widget', () => { showWidget(); return true; });
  ipcMain.handle('quit', () => { quitting = true; app.quit(); return true; });
  ipcMain.handle('clear-history', () => { store.clearHistory(); poller.emitState(); poller.maybeFullHistory(true); return true; });
  ipcMain.handle('open-data-folder', () => { shell.openPath(app.getPath('userData')); return true; });
  ipcMain.handle('open-external', (_e, url) => { if (externalAllowed(url)) shell.openExternal(url); return true; });
  ipcMain.handle('reset-position', () => {
    if (!widget) return false;
    const { width, height } = winSize(effectiveSize());
    const p = defaultPos(width, height);
    widget.setPosition(p.x, p.y);
    store.set({ widgetPos: p });
    return true;
  });
  // manual window dragging (keeps hover effects alive, unlike -webkit-app-region)
  let drag = null;
  ipcMain.on('drag', (e, phase) => {
    if (!widget || BrowserWindow.fromWebContents(e.sender) !== widget) return;
    if (store.get('lockPosition')) return;
    const c = screen.getCursorScreenPoint();
    if (phase === 'start') {
      const b = widget.getBounds();
      drag = { cx: c.x, cy: c.y, x: b.x, y: b.y, w: b.width, h: b.height };
    } else if (phase === 'move' && drag) {
      widget.setBounds({ x: drag.x + c.x - drag.cx, y: drag.y + c.y - drag.cy, width: drag.w, height: drag.h });
    } else if (phase === 'end' && drag) {
      drag = null;
      const [x, y] = widget.getPosition();
      store.set({ widgetPos: { x, y } });
    }
  });
  ipcMain.on('set-ignore-mouse', (e, ignore) => {
    const w = BrowserWindow.fromWebContents(e.sender);
    if (w && w === widget) w.setIgnoreMouseEvents(!!ignore, { forward: true });
  });
  ipcMain.handle('connect', async (_e, { env, key, secret }) => {
    key = String(key || '').trim(); secret = String(secret || '').trim();
    if (!key || !secret) return { ok: false, message: tr('Both the API key and the secret are required.') };
    const useEnv = env === 'demo' ? 'demo' : 'live';
    try {
      const info = await poller.verify(useEnv, { key, secret });
      const prevEnv = store.get('env');
      const prevCreds = store.getCreds();
      const sameAccount = prevCreds && prevEnv === useEnv && poller.raw && poller.raw.summary && poller.raw.summary.id === info.id;
      store.setCreds({ key, secret });
      store.set({ env: useEnv });
      if (!sameAccount) { poller.resetForNewAccount(); lib.reset(); }
      else poller.recheckDividends();
      poller.status = 'loading';
      applyWidgetSize();
      applyPopoverSize();
      poller.cycle();
      broadcast('settings', store.all());
      return { ok: true, ...info };
    } catch (err) {
      const code = err.status || 0;
      const message = code === 401 ? tr('Trading 212 returned 401 Unauthorized — check the key and secret.')
        : code === 403 ? tr('Trading 212 returned 403 Forbidden — the key needs the Account data and Portfolio permissions.')
        : code === 429 ? tr('Rate limited by Trading 212 — wait a few seconds and try again.')
        : err.message || String(err);
      return { ok: false, code, message };
    }
  });
  ipcMain.handle('disconnect', () => {
    store.clearCreds();
    lib.reset();
    poller.resetForNewAccount();
    poller.cycle();
    applyWidgetSize();
    return true;
  });
  ipcMain.handle('get-autostart', () => (app.isPackaged ? autostart.isEnabled(app) : store.get('startWithWindows')));
}

// ── app data (library) — the only methods the app window may call ──
const RANGES = ['1D', '1W', '1M', '6M', 'YTD', '1Y', 'ALL'];
const str = (v, n = 64) => String(v == null ? '' : v).slice(0, n);
const HIST = ['orders', 'dividends', 'transactions'];
// index heatmaps (Wikipedia constituents + Yahoo quotes, one cache file per index in userData) and
// "My portfolio" (own positions grouped by Yahoo sector / fund category). Services start on first use and
// only refresh while their map is shown (the page asks every minute).
const heatSvcs = {};
function heatSvc(id) {
  if (heatSvcs[id]) return heatSvcs[id];
  const common = { fetchImpl: (u, o) => net.fetch(u, o), dir: app.getPath('userData'), crumb: f => lib.yahooCrumb(f), onChange: () => lib.emitChange('heatmap') };
  heatSvcs[id] = id === 'portfolio'
    ? new PortfolioMap({ ...common, resolve: (tk, isin, px) => lib.resolveSymbol(tk, isin, px), summary: (sym, mods) => lib.quoteSummary(sym, mods) })
    : new IndexMap({ ...common, index: id, summary: (sym, mods) => lib.quoteSummary(sym, mods) });
  return heatSvcs[id];
}
// held positions with their value in the account currency (+ the instrument type: ETFs group without Yahoo)
function heatPositions() {
  const idx = lib.instrumentIndex() || {};
  return ((poller && poller.raw && poller.raw.positions) || []).map(p => {
    const ins = p.instrument || {}, tk = ins.ticker;
    return { ticker: tk, isin: ins.isin || null, price: p.currentPrice, sym: shortTicker(tk), name: ins.name || '', value: (p.walletImpact && p.walletImpact.currentValue) || 0,
      type: (idx[tk] && idx[tk].type) || null, cur: ins.currency || null };
  }).filter(p => p.ticker);
}
// each stock gets its Trading 212 ticker when there is one (click → that instrument page, else yf:SYMBOL)
function heatOut(p) {
  if (p.kind === 'portfolio') return p;
  lib.loadMetadata().catch(() => {});
  const map = t212Map(lib.instrumentIndex(), store.history && store.history.symbols);
  lib.extNames = lib.extNames || {};
  for (const x of p.items) {
    x.tk = map[x.y] || null;
    if (!x.tk && !lib.extNames['yf:' + x.y]) lib.extNames['yf:' + x.y] = { name: x.n, type: 'STOCK', exchange: null };
  }
  return p;
}
async function heatmap(a, force) {
  const id = HEATMAPS.includes(a && a.index) ? a.index : 'sp500';
  if (id === 'portfolio') {
    lib.loadMetadata().catch(() => {});
    const cur = poller && poller.raw && poller.raw.summary && poller.raw.summary.currency;
    return heatSvc(id).get(heatPositions(), { force, currency: cur || null });
  }
  return heatOut(await heatSvc(id).get({ force }));
}
// ── analysis pages ───────────────────────────────────────────
const accountCurrency = () => (poller.raw && poller.raw.summary && poller.raw.summary.currency) || 'CZK';
// trades in today's shares: splits matter for lots, so they are looked up for everything ever sold or held
async function taxOf(year) {
  const raw = poller.raw || {};
  const held = {}, px = {}, by = {};
  for (const p of raw.positions || []) if (p.instrument) { held[p.instrument.ticker] = p.quantity || 0; px[p.instrument.ticker] = p.currentPrice; }
  const traded = [...new Map(lib.data.orders.filter(o => o.fillType === 'TRADE').map(o => [o.ticker, o])).values()];
  const old = Date.now() - 30 * 86400e3;
  await pool(traded.filter(o => lib.data.orders.some(x => x.ticker === o.ticker && x.time < old)), 4, async o => { try { by[o.ticker] = await lib.splits(o.ticker, o.isin, px[o.ticker] || null); } catch {} });
  return require('./tax').compute({ orders: adjustOrders(lib.data.orders, by, held), dividends: lib.data.dividends, transactions: lib.data.transactions,
    positions: raw.positions || [], year, currency: accountCurrency() });
}
async function analysis(range, bench) {
  const sum = poller.raw && poller.raw.summary;
  if (!sum) return null;
  const h = store.history, now = Date.now(), cur = accountCurrency();
  const from = rangeStart(range, now);
  const points = [...h.points, [now, sum.totalValue || 0, ((sum.investments || {}).unrealizedProfitLoss || 0) + ((sum.investments || {}).realizedProfitLoss || 0)]];
  const income = incomeOf(lib.data.dividends, lib.data.transactions);
  const nd = lib.netDeposits();
  // deposits over the whole life of the account; for a shorter range the money there at its start counts as one deposit
  let flows = null;
  if (nd.complete) {
    let prev = 0;
    flows = nd.pts.map(([t, c]) => { const d = c - prev; prev = c; return [t, d]; });
    if (from) { const base = points.filter(p => p[0] <= from).pop() || points[0]; flows = [[base[0], base[1]], ...flows.filter(f => f[0] > base[0])]; }
  }
  const b = BENCHMARKS[bench];
  let px = null, benchError = null;
  try { px = await lib.benchmark(b.sym, b.cur, cur, points[0][0] - 10 * 86400e3); } catch (e) { benchError = String((e && e.message) || e); }
  const r = analyse({ points, from, income, flows, bench: px, value: sum.totalValue || 0, now });
  return r && { ...r, range, currency: cur, fx: poller.fxRate(), benchmark: { key: bench, name: b.name, error: px ? null : benchError || 'no data' } };
}
function forecastOf() {
  const { WHT, countryOf } = require('./tax');
  const pos = ((poller.raw && poller.raw.positions) || []).filter(p => p.instrument).map(p => ({ ticker: p.instrument.ticker, sym: shortTicker(p.instrument.ticker), name: p.instrument.name || '', isin: p.instrument.isin,
    qty: p.quantity || 0, value: (p.walletImpact && p.walletImpact.currentValue) || 0, opened: p.createdAt ? Date.parse(p.createdAt) : null }));
  const yields = {};
  for (const [tk, c] of Object.entries(lib.calData().by)) if (c.stats && c.stats.divYield > 0) yields[tk] = { yield: c.stats.divYield, next: c.divDate || null };
  return { ...forecast({ dividends: lib.data.dividends, positions: pos, yields, wht: p => WHT[countryOf(p.isin, p.ticker)] ?? 0.15 }), complete: !!lib.data.complete.dividends, currency: accountCurrency(), fx: poller.fxRate() };
}
async function exposureOf() {
  const pos = heatPositions().filter(p => p.value > 0);
  const pr = await lib.profiles(pos);
  return { ...exposure({ positions: pos.map(p => ({ ...p, y: pr.syms[p.ticker], fund: String(p.type || '').toUpperCase() === 'ETF' })), profiles: pr.by }), error: pr.error, fx: poller.fxRate(), currency: accountCurrency() };
}
// "Save as…" for files the app makes itself
async function saveFile(name, filters, data) {
  const r = await dialog.showSaveDialog(appWin, { defaultPath: path.join(app.getPath('downloads'), name), filters });
  if (r.canceled || !r.filePath) return { saved: false };
  fs.writeFileSync(r.filePath, data);
  shell.showItemInFolder(r.filePath);
  return { saved: true };
}

const LIB = {
  status: () => lib.statusPayload(),
  series: a => poller.seriesFor(RANGES.includes(a.range) ? a.range : '1M'),
  stats: () => lib.stats(),
  netDeposits: () => lib.netDeposits(),
  calendar: a => {
    const pos = watchedPositions();
    if (a.refresh || !lib.calData().at || Date.now() - lib.calData().at > 12 * 3600e3) lib.refreshCalendar(pos, !!a.refresh).catch(() => {});
    return lib.calendar(pos);
  },
  keyStats: a => lib.stats4(str(a.ticker)),
  tax: a => taxOf(Number(a.year) || new Date().getFullYear()),
  taxCsv: async a => {
    const y = Number(a.year) || new Date().getFullYear();
    return saveFile(`dane-${y}.csv`, [{ name: 'CSV', extensions: ['csv'] }], require('./tax').toCsv(await taxOf(y)));
  },
  benchmarks: () => Object.entries(BENCHMARKS).map(([k, b]) => ({ key: k, name: b.name })),
  analysis: a => analysis(RANGES.includes(a.range) ? a.range : 'ALL', BENCHMARKS[a.bench] ? a.bench : 'world'),
  forecast: () => forecastOf(),
  exposure: () => exposureOf(),
  savePng: a => {
    const m = /^data:image\/png;base64,([A-Za-z0-9+/=]+)$/.exec(String(a.data || ''));
    if (!m || m[1].length > 12e6) throw new Error('Bad picture');
    return saveFile(`portfolio-${localDate(Date.now())}.png`, [{ name: 'PNG', extensions: ['png'] }], Buffer.from(m[1], 'base64'));
  },
  notifications: a => notifier.list({ kind: ['news', 'alert', 'event', 'note', 'week', 'mine'].includes(a.kind) ? a.kind : null }),
  notifRead: a => notifier.markRead(a.ids === 'all' ? 'all' : (Array.isArray(a.ids) ? a.ids.slice(0, 500).map(x => str(x, 200)) : [])),
  notifRemove: a => notifier.remove(str(a.id, 200)),
  notifClear: () => notifier.clear(),
  // { clear: true } removes every rule; { rules: {day, above, below, gainPct, lossPct} } replaces them (validated in notify.js);
  // { pct } (legacy) sets just the daily-move rule
  setAlert: a => notifier.setAlert(str(a.ticker), a.clear ? null : a.rules && typeof a.rules === 'object'
    ? Object.fromEntries(['day', 'above', 'below', 'gainPct', 'lossPct'].map(k => [k, a.rules[k] == null ? null : Number(a.rules[k])]))
    : Number(a.pct) || 0, { sym: str(a.sym, 20), name: str(a.name, 120), isin: a.isin ? str(a.isin, 20) : null, cur: a.cur ? str(a.cur, 8) : null }),
  testNote: () => showNote(tr('T212 Widget is working'), tr('This is how alerts, news and events will look.'), 'notifications'),
  checkNow: async () => { const pos = watchedPositions(); await newsTick(true); await notifier.checkAlerts(pos); return notifier.list({}); },
  openNews: a => { const u = news.link(str(a.id, 60)); if (u) shell.openExternal(u); return !!u; },
  news: a => news.list({ only: newsPositions().map(p => p.ticker), ticker: a.ticker ? str(a.ticker) : null, source: a.source ? str(a.source, 60) : null, limit: Number(a.limit) || 60, offset: Number(a.offset) || 0 }),
  newsSources: () => news.sources(),
  newsMeta: a => news.meta(str(a.id, 60)),
  newsRefresh: async () => { await newsTick(true); return news.list({}); },
  heatmap: a => heatmap(a, false),
  heatmapRefresh: a => heatmap(a, true),
  sp500: () => heatmap({ index: 'sp500' }, false),
  sp500Refresh: () => heatmap({ index: 'sp500' }, true),
  recent: a => lib.recent(a.limit),
  activity: a => lib.activity({ kind: str(a.kind, 20), ticker: a.ticker ? str(a.ticker) : null, q: a.q ? str(a.q) : '', type: a.type ? str(a.type, 40) : '',
    from: Number(a.from) || null, to: Number(a.to) || null, offset: Math.max(0, Number(a.offset) || 0), limit: Math.max(1, Number(a.limit) || 100) }),
  pending: async a => { const r = await lib.pending(!!a.force); lib.emitChange('pending'); return r; },
  pies: a => lib.pies(!!a.force),
  pie: a => lib.pieDetail(Number(a.id)),
  search: a => lib.searchAll(str(a.q, 60), Array.isArray(a.held) ? a.held.slice(0, 500).map(x => str(x)) : []),
  instrument: a => { lib.loadMetadata(); return lib.instrument(str(a.ticker)); },
  performance: a => lib.performance({ ticker: str(a.ticker), isin: a.isin ? str(a.isin, 20) : null, refPrice: Number(a.refPrice) || null }),
  prices: a => lib.prices({ ticker: str(a.ticker), isin: a.isin ? str(a.isin, 20) : null, range: str(a.range, 4), refPrice: Number(a.refPrice) || null }),
  quotes: a => lib.quotes((Array.isArray(a.positions) ? a.positions : []).slice(0, 200).map(p => ({ ticker: str(p && p.ticker), isin: p && p.isin ? str(p.isin, 20) : null, price: Number(p && p.price) || null }))),
  exports: a => lib.exportsList(!!a.force),
  logos: a => lib.logos(Array.isArray(a.tickers) ? a.tickers.slice(0, 300).map(x => str(x, 40)) : []),
  requestExport: a => lib.requestExport({ from: Number(a.from), to: Number(a.to), dividends: !!a.dividends, interest: !!a.interest, orders: !!a.orders, transactions: !!a.transactions }),
  download: a => downloadExport(Number(a.id)),
  sync: a => { lib.sync(Array.isArray(a.kinds) ? a.kinds.filter(k => HIST.includes(k)) : HIST); return true; },
  retry: a => {
    const k = str(a.kind, 20);
    if (k === 'dividends') poller.recheckDividends();
    else if (HIST.includes(k)) lib.sync([k]);
    else if (k === 'pending') return LIB.pending({ force: true });
    else if (k === 'pies') return lib.pies(true);
    else if (k === 'instruments') return lib.loadMetadata(true);
    return true;
  },
  wipe: () => { lib.wipe(); lib.sync(); return true; }
};

// holdings + watchlist (news and alerts cover both)
// the week in one line, for Saturday's summary
function weekSummary() {
  const s = poller.seriesFor('1W');
  if (!s || !s.period || !poller.raw.positions.length) return null;
  const moves = poller.raw.positions.map(p => { const h = store.history.posWeek && store.history.posWeek[p.instrument && p.instrument.ticker]; return h ? { sym: shortTicker(p.instrument.ticker), pct: (p.currentPrice / h - 1) * 100 } : null; }).filter(Boolean).sort((a, b) => b.pct - a.pct);
  return { abs: s.period.abs, pct: s.period.pct, currency: poller.payload().data.currency, best: moves[0] || null, worst: moves.length > 1 ? moves[moves.length - 1] : null };
}

// ── system notifications (Windows toast / macOS Notification Center) ──
const liveNotes = new Set();   // keep references, otherwise a click on an old toast is lost (GC)
function numFmt(v, d) {
  const cs = store.get('numberFormat') === 'cs' || store.get('language') !== 'en';
  return Number(v).toLocaleString(cs ? 'cs-CZ' : 'en-US', { minimumFractionDigits: d, maximumFractionDigits: d });
}
function noteText(x) {
  if (x.type === 'news') return { title: (x.sym ? x.sym + ' · ' : '') + tr('News'), body: x.title + (x.publisher ? '\n' + x.publisher : '') };
  if (x.type === 'alert' && x.rule && x.rule !== 'day') {
    const cur = x.currency ? ' ' + x.currency : '';
    const px = v => numFmt(v, v < 1 ? 4 : 2) + cur;
    const head = x.name ? x.name + ' · ' : '';
    if (x.rule === 'above' || x.rule === 'below')
      return { title: trv(x.rule === 'above' ? '{s} crossed above {v}' : '{s} fell below {v}', { s: x.sym, v: px(x.level) }), body: head + trv('price {p}', { p: px(x.price) }) };
    const gain = x.rule === 'gain';
    return { title: trv(gain ? '{s} is {p} % above your average price ({a})' : '{s} is {p} % below your average price ({a})', { s: x.sym, p: numFmt(Math.abs(x.pct), 1), a: px(x.avg) }),
      body: head + trv('your alert {a} % from average', { a: (gain ? '+' : '−') + numFmt(x.threshold, 1) }) + ' · ' + trv('price {p}', { p: px(x.price) }) };
  }
  if (x.type === 'alert') {
    const up = x.pct >= 0;
    return { title: trv(up ? '{s} is up {p} % today' : '{s} is down {p} % today', { s: x.sym, p: numFmt(Math.abs(x.pct), 2) }),
      body: (x.name ? x.name + ' · ' : '') + trv('your alert ±{a} %', { a: numFmt(x.threshold, 1) }) + (x.price ? ' · ' + numFmt(x.price, 2) + ' ' + (x.currency || '') : '') };
  }
  if (x.type === 'note') return { title: trv('{s}: your reminder', { s: x.sym }), body: x.text || x.name || '' };
  if (x.type === 'week') {
    const hide = store.get('privacy');
    const mv = m => `${m.sym} ${m.pct >= 0 ? '+' : '−'}${numFmt(Math.abs(m.pct), 1)} %`;
    return { title: trv('Your week: {p} %', { p: (x.pct >= 0 ? '+' : '−') + numFmt(Math.abs(x.pct), 2) }),
      body: [hide ? '' : (x.abs >= 0 ? '+' : '−') + numFmt(Math.abs(x.abs), 0) + ' ' + x.currency, x.best ? mv(x.best) : '', x.worst ? mv(x.worst) : ''].filter(Boolean).join(' · ') };
  }
  const ev = tr({ earnings: 'results', exdiv: 'ex-dividend day', divpay: 'dividend payout' }[x.event] || x.event);
  return { title: trv(x.when === 'today' ? '{s}: {e} today' : '{s}: {e} tomorrow', { s: x.sym, e: ev }) + (x.estimate ? ' (' + tr('estimate') + ')' : ''), body: x.name || '' };
}
function showNote(title, body, route, onClick) {
  if (!Notification.isSupported()) return false;
  const n = new Notification({ title: String(title).slice(0, 120), body: String(body || '').slice(0, 300), silent: false });   // the app icon comes from the system (AppUserModelId / bundle)
  liveNotes.add(n);
  const done = () => liveNotes.delete(n);
  n.on('click', () => { done(); if (onClick) onClick(); openApp(route); });
  n.on('close', done);
  n.on('failed', done);
  n.show();
  return true;
}
function osNotify(items) {
  const on = store.get('osNotify') || {};
  if (!on.enabled) return;
  // the app window in front shows its own banners
  if (appWin && !appWin.isDestroyed() && appWin.isVisible() && appWin.isFocused()) return;
  const list = items.filter(x => !x.read && on[x.type] !== false && Date.now() - (x.time || 0) < 2 * 86400e3);
  for (const type of ['alert', 'note', 'week', 'event', 'news']) {
    const g = list.filter(x => x.type === type);
    if (!g.length) continue;
    // a burst (first start, many companies) → one summary instead of a pile of toasts
    if (g.length > 3 && type !== 'note') {
      const key = { news: '{n} new news stories', alert: '{n} price alerts', event: '{n} calendar events' }[type];
      showNote(trv(key, { n: g.length }), [...new Set(g.map(x => x.sym))].slice(0, 8).join(', '), type === 'news' ? 'news' : 'notifications');
      continue;
    }
    for (const x of g) {
      const tx = noteText(x);
      const route = type === 'news' ? 'news/' + (x.newsId || '') : type === 'week' ? 'analysis/performance' : 'instrument/' + x.ticker;
      showNote(tx.title, tx.body, route, () => notifier.markRead([x.id]));
    }
  }
}

// news of holdings + watchlist → news page; new articles from enabled sources → notifications
async function newsTick(force) {
  const pos = newsPositions();
  if (!pos.length) return 0;
  const fresh = await news.refresh(pos, force);
  notifier.pruneNews(id => news.has(id));
  lib.emitChange('news');
  return notifier.addNews(fresh.filter(x => news.enabled(x)), pos);
}
// instruments whose news the user follows: holdings unless switched off, watchlist / others only when switched on
function newsSubs() { const s = store.get('newsSubs'); return s && typeof s === 'object' ? s : {}; }
function newsPositions() {
  const subs = newsSubs();
  const list = watchedPositions().filter(p => (subs[p.ticker] ? subs[p.ticker].on : !!p.held));
  for (const [tk, v] of Object.entries(subs)) {
    if (v && v.on && !list.some(p => p.ticker === tk)) list.push({ ticker: tk, isin: v.isin || null, price: null, sym: v.sym || tk, name: v.name || '' });
  }
  return list;
}
// calendar notifications: holdings + instruments with news switched on (the watchlist alone stays quiet)
function eventPositions() {
  const held = heldPositions();
  return held.concat(newsPositions().filter(p => !held.some(h => h.ticker === p.ticker)));
}
function watchedPositions() {
  const held = heldPositions();
  const extra = (store.get('watchlist') || []).filter(w => w && w.ticker && !held.some(h => h.ticker === w.ticker))
    .map(w => ({ ticker: w.ticker, isin: w.isin || null, price: null, sym: w.sym || w.ticker, name: w.name || '' }));
  return held.concat(extra);
}
function heldPositions() {
  return ((poller && poller.raw && poller.raw.positions) || []).map(p => ({ ticker: p.instrument && p.instrument.ticker, isin: p.instrument && p.instrument.isin,
    price: p.currentPrice, avg: p.averagePricePaid, avgCur: (p.instrument && p.instrument.currency) || '',   // avg in instrument currency (alerts vs. purchase price)
    sym: shortTicker(p.instrument && p.instrument.ticker), name: (p.instrument && p.instrument.name) || '', held: true })).filter(p => p.ticker);
}

async function downloadExport(id) {
  const l = lib.exportLink(id);
  if (!l) return { error: { code: 0, message: 'This report has no download link (yet).' } };
  const name = `trading212-${l.row.from ? localDate(l.row.from) : 'from'}_${l.row.to ? localDate(l.row.to) : 'to'}.csv`;
  const r = await dialog.showSaveDialog(appWin, { defaultPath: path.join(app.getPath('downloads'), name), filters: [{ name: 'CSV', extensions: ['csv'] }] });
  if (r.canceled || !r.filePath) return { saved: false };
  // the link is a pre-signed file URL: fetched without the API key
  const res = await timedFetch((u, o) => net.fetch(u, o), 120e3)(l.url);
  if (!res.ok) return { error: { code: res.status, message: 'Download failed (HTTP ' + res.status + ')' } };
  fs.writeFileSync(r.filePath, Buffer.from(await res.arrayBuffer()));
  shell.showItemInFolder(r.filePath);
  return { saved: true };
}

// ── hardening ────────────────────────────────────────────────
// Our windows only ever show the bundled pages: a dropped link/file or a stray <a> must not
// load a foreign page next to window.api, and nothing may open new windows.
const EXTERNAL_HOSTS = ['trading212.com', 'github.com'];
function externalAllowed(url) {
  try { const u = new URL(url); return u.protocol === 'https:' && EXTERNAL_HOSTS.some(h => u.hostname === h || u.hostname.endsWith('.' + h)); }
  catch { return false; }
}
app.on('web-contents-created', (_e, wc) => {
  wc.on('will-navigate', e => e.preventDefault());
  wc.on('will-redirect', e => e.preventDefault());
  wc.setWindowOpenHandler(({ url }) => { if (externalAllowed(url)) shell.openExternal(url); return { action: 'deny' }; });
  wc.on('will-attach-webview', e => e.preventDefault());
});

// ── boot ─────────────────────────────────────────────────────
app.on('second-instance', () => openApp());
app.on('window-all-closed', e => { /* keep running in tray */ });
app.on('before-quit', () => { quitting = true; try { store.saveHistory(); } catch {} try { lib && lib.save(); } catch {} });

app.whenReady().then(() => {
  if (IS_MAC && app.dock) app.dock.hide();          // menu-bar app: no Dock icon
  store = new Store(app.getPath('userData'), safeStorage);
  followTheme();
  poller = new Poller({ store, fetchImpl: (u, o) => net.fetch(u, o) });
  lib = new Library({ store, fetchImpl: (u, o) => net.fetch(u, o) });
  poller.useLibrary(lib);
  lib.on('change', e => { if (appWin && !appWin.isDestroyed()) appWin.webContents.send('lib', e); });
  // notifications: news, price-move alerts, calendar events (checked in the background)
  notifier = new Notifier({ lib, dir: app.getPath('userData') });
  lib.notifUnread = notifier.unread();
  notifier.on('change', n => { lib.notifUnread = n; lib.emitChange('notifications'); });
  notifier.on('fresh', items => { try { osNotify(items); } catch {} });
  news = new News({ lib, dir: app.getPath('userData'), settings: () => store.all() });
  notifier.pruneNews(id => news.has(id));   // articles that failed the (stricter) relevance rules take their notifications along
  lib.on('change', e => { if (e.what === 'calendar') notifier.checkEvents(lib.calendar(eventPositions()).events); });
  poller.calendarPositions = () => watchedPositions();
  const notifTick = () => {
    const pos = watchedPositions();
    // alerts can exist for instruments that are neither held nor watched (set on a yf: page) → always checked
    notifier.checkAlerts(pos).catch(() => {});
    newsTick().catch(() => {});
    notifier.checkNotes(store.get('notes'));
    notifier.checkWeek(weekSummary);
    if (!pos.length) return;
    // instruments added to the watchlist get their calendar right away (not only on the 12 h refresh)
    const cal = lib.calData();
    if (pos.some(p => !cal.by[p.ticker])) lib.refreshCalendar(pos).catch(() => {});
    notifier.checkEvents(lib.calendar(eventPositions()).events);
  };
  setTimeout(notifTick, 20e3);
  setInterval(notifTick, 5 * 60e3);
  if (!store.get('firstLaunchDone')) {
    store.set({ firstLaunchDone: true });
    applyAutostart(store.get('startWithWindows'));
  } else if (app.isPackaged) {
    // keep the user's choice: re-write a missing entry, but respect "disabled" from Task Manager
    const on = autostart.reconcile(app, !!store.get('startWithWindows'));
    if (on !== store.get('startWithWindows')) store.set({ startWithWindows: on });
  }
  setupUpdater();
  registerIpc();
  poller.on('state', st => { lastState = st; broadcast('state', st); applyWidgetSize(); applyPopoverSize(); updateTrayTitle(); });
  createTray();
  if (!IS_MAC || store.get('macMode') !== 'menubar') createWidget();
  if (IS_MAC) { createPopover(); if (!store.getCreds()) setTimeout(() => togglePopover(), 800); }
  poller.start();
  // market open/closed flips & "opens in" countdown refresh
  setInterval(() => poller.tick(), 30e3);
  screen.on('display-removed', () => {
    if (!widget) return;
    const [x, y] = widget.getPosition(); const [w, h] = widget.getSize();
    const p = clampToScreen(x, y, w, h); widget.setPosition(p.x, p.y);
  });
});
