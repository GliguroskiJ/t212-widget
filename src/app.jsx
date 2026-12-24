// The app window: sidebar, header, search and routing. Pages live in pages/.
// Read-only — nothing here can place, change or cancel an order or a pie.
import { render } from 'preact';
import { useState, useEffect, useRef, useMemo } from 'preact/hooks';
import { UP, DOWN, applyTheme, ditheredBg, applyMotion, moodOf, onSystemTheme, agoStr } from './shared.js';
import { t, setLang } from './i18n.js';
import { useNow, Tile, Mark, Dot, useModel, Connect, errorCopy } from './ui.jsx';
import { SETTINGS_TABS, setMac, Seg, AccountTab, AppearanceTab, DataTab, SystemTab, WidgetTab, useFlip, openMenuEditor } from './settings-tabs.jsx';
import { visibleNav, toggleHidden, LOCKED } from './navorder.js';
import { api, Ctx, useApp, MAC, Card, Chip, Spinner, Empty, useNav, setNav, setPlatform, Logo, toast, Toasts } from './kit.jsx';
import { AnalysisPage } from './pages/analysis.jsx';
import { Banners } from './alerts.jsx';
import { Activity, Orders } from './pages/activity.jsx';
import { CalendarPage } from './pages/calendar.jsx';
import { HeatmapPage } from './pages/heatmap.jsx';
import { Holdings } from './pages/holdings.jsx';
import { Instrument } from './pages/instrument.jsx';
import { NewsPage } from './pages/news.jsx';
import { NotificationsPage } from './pages/notifications.jsx';
import { Overview } from './pages/overview.jsx';
import { Pies } from './pages/pies.jsx';
import { Reports } from './pages/reports.jsx';
import { TaxPage } from './pages/tax.jsx';
import { WatchlistPage } from './pages/watchlist.jsx';

// ── settings page ────────────────────────────────────────────
function SettingsPage({ tab, init }) {
  const { settings: s, st, set, nav } = useApp();
  const tabs = SETTINGS_TABS();
  const cur = tabs.some(x => x[0] === tab) ? tab : 'account';
  return (
    <div class="settings-page">
      <div style="display:flex;align-items:center;gap:12px;margin-bottom:16px">
        <Seg value={cur} onChange={v => nav.go('settings', v)} options={tabs.map(([k, l]) => [k, l])} />
        <span style="flex:1"></span>
        <span class="muted" style="display:flex;align-items:center;gap:6px"><i class="ph ph-check-circle" style="color:var(--color-accent-400)"></i>{t('Changes apply instantly and are remembered.')}</span>
      </div>
      <div key={cur} style="display:flex;flex-direction:column;gap:14px;max-width:880px;animation:nfade .35s ease both">
        {cur === 'account' && <AccountTab s={s} st={st} set={set} lib={st.lib} />}
        {cur === 'widget' && <WidgetTab s={s} set={set} />}
        {cur === 'appearance' && <AppearanceTab s={s} set={set} nav={NAV()} />}
        {cur === 'data' && <DataTab s={s} set={set} st={st} info={init} lib={st.lib} />}
        {cur === 'system' && <SystemTab s={s} set={set} info={init} />}
      </div>
    </div>
  );
}

// ── shell ────────────────────────────────────────────────────
const NAV = () => [
  ['overview', t('Overview'), 'ph-squares-four'],
  ['holdings', t('Holdings'), 'ph-chart-pie-slice'],
  ['analysis', t('Analysis'), 'ph-chart-line-up'],
  ['watchlist', t('Watchlist'), 'ph-star'],
  ['news', t('News feed'), 'ph-newspaper'],
  ['heatmap', t('Heatmaps'), 'ph-grid-four'],
  ['activity', t('Activity'), 'ph-clock-counter-clockwise'],
  ['orders', t('Orders'), 'ph-list-checks'],
  ['pies', t('Pies'), 'ph-circle-half'],
  ['calendar', t('Calendar'), 'ph-calendar-dots'],
  ['notifications', t('Notifications'), 'ph-bell'],
  ['reports', t('Reports'), 'ph-file-csv'],
  ['tax', t('Taxes'), 'ph-scales']
];

// Ctrl/⌘ K: pages, actions and any instrument from one field
const plain = x => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
function Search() {
  const { nav, st, settings, set } = useApp();
  const [q, setQ] = useState('');
  const [found, setFound] = useState([]);
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const ref = useRef(null);
  const held = ((st.data && st.data.positions) || []).map(p => p.ticker);
  useEffect(() => {
    if (!q.trim()) { setFound([]); return; }
    let live = true;
    const h = setTimeout(() => api.lib('search', { q, held }).then(r => { if (live) { setFound(Array.isArray(r) ? r : []); setSel(0); } }), 120);
    return () => { live = false; clearTimeout(h); };
  }, [q]);
  useEffect(() => {
    const off = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const key = e => { if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); const i = ref.current && ref.current.querySelector('input'); if (i) { i.focus(); i.select(); setOpen(true); } } };
    window.addEventListener('mousedown', off); window.addEventListener('keydown', key);
    return () => { window.removeEventListener('mousedown', off); window.removeEventListener('keydown', key); };
  }, []);
  const commands = [
    ...NAV().map(([k, label, icon]) => ({ icon, label, run: () => nav.go(k) })),
    ['performance', t('Performance'), 'ph-trend-up'], ['exposure', t('Composition'), 'ph-circles-three-plus'], ['dividends', t('Dividend forecast'), 'ph-coins'], ['rebalance', t('Rebalancing'), 'ph-scales'],
    { icon: 'ph-gear-six', label: t('Settings'), run: () => nav.go('settings', 'account') },
    { icon: 'ph-palette', label: t('Appearance'), run: () => nav.go('settings', 'appearance') },
    { icon: settings.privacy ? 'ph-eye' : 'ph-eye-slash', label: settings.privacy ? t('Show amounts') : t('Hide amounts'), run: () => set({ privacy: !settings.privacy }) },
    { icon: 'ph-arrow-clockwise', label: t('Refresh now'), run: refreshAll }
  ].map(c => (Array.isArray(c) ? { icon: c[2], label: c[1], run: () => nav.go('analysis', c[0]) } : c));
  const query = plain(q.trim());
  const hits = query ? commands.filter(c => plain(c.label).split(/\s+/).some(w => w.startsWith(query)) || plain(c.label).startsWith(query)).slice(0, 4) : commands.slice(0, 8);
  const items = [...hits.map(c => ({ cmd: c })), ...found.map(r => ({ r }))];
  const pick = x => { setOpen(false); setQ(''); if (x.cmd) x.cmd.run(); else nav.go('instrument', x.r.ticker); };
  return (
    <div ref={ref} class="search" style="width:320px">
      <i class="ph ph-magnifying-glass"></i>
      <input class="input" role="combobox" aria-expanded={open} aria-controls="palette" aria-label={t('Search')} placeholder={t('Search or jump to…')} value={q} onFocus={() => setOpen(true)}
        onInput={e => { setQ(e.currentTarget.value); setSel(0); setOpen(true); }}
        onKeyDown={e => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setSel(s => Math.min(items.length - 1, s + 1)); }
          else if (e.key === 'ArrowUp') { e.preventDefault(); setSel(s => Math.max(0, s - 1)); }
          else if (e.key === 'Enter' && items[sel]) { pick(items[sel]); e.currentTarget.blur(); }
          else if (e.key === 'Escape') { setOpen(false); e.currentTarget.blur(); }
          else if (e.key === 'Tab') setOpen(false);
        }} />
      <span class="kbd">{MAC ? '⌘K' : 'Ctrl K'}</span>
      {open && (
        <div class="menu sres scroll" id="palette" role="listbox">
          {items.map((x, i) => {
            const on = i === sel;
            return x.cmd ? (
              <button type="button" role="option" aria-selected={on} tabIndex={-1} class={'mi' + (on ? ' on' : '')} onMouseEnter={() => setSel(i)} onClick={() => pick(x)}>
                <i class={'ph ' + x.cmd.icon}></i><span class="t1">{x.cmd.label}</span></button>
            ) : (
              <button type="button" role="option" aria-selected={on} tabIndex={-1} class={'mi' + (on ? ' on' : '')} onMouseEnter={() => setSel(i)} onClick={() => pick(x)}>
                <Logo ticker={x.r.ticker} sym={x.r.sym} />
                <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1"><span class="t1">{x.r.sym}</span><span class="t2">{x.r.name}</span></span>
                {x.r.held && <Chip>{t('held')}</Chip>}
                {x.r.external && <Chip>{t('watch only')}</Chip>}
                <span class="muted" style="white-space:nowrap">{x.r.type || ''} {x.r.external ? (x.r.exchange || '') : (x.r.currency || '')}</span>
              </button>
            );
          })}
          {!items.length && <div class="t2" style="padding:12px">{t('No match')}</div>}
        </div>
      )}
    </div>
  );
}
const refreshAll = () => { api.refresh(); api.lib('sync'); };

function WinControls() {
  if (MAC) return null;
  return (
    <div class="winctl nodrag">
      <button class="tb" title={t('Minimise')} aria-label={t('Minimise')} onClick={() => api.appWindow('minimize')}><i class="ph ph-minus"></i></button>
      <button class="tb" title={t('Maximise')} aria-label={t('Maximise')} onClick={() => api.appWindow('maximize')}><i class="ph ph-square"></i></button>
      <button class="tb close" title={t('Close')} aria-label={t('Close')} onClick={() => api.appWindow('close')}><i class="ph ph-x"></i></button>
    </div>
  );
}

// boot: the mark draws itself while the first data arrives
function Boot({ ready, bg }) {
  const [min, setMin] = useState(false);
  const [gone, setGone] = useState(false);
  useEffect(() => { const h = setTimeout(() => setMin(true), 900); return () => clearTimeout(h); }, []);
  const out = ready && min;
  useEffect(() => { if (!out) return; const h = setTimeout(() => setGone(true), 460); return () => clearTimeout(h); }, [out]);
  if (gone) return null;
  return (
    <div class={'boot' + (out ? ' out' : '')} style={`background-image:url(${bg})`} aria-hidden="true">
      <Mark size={76} bar="var(--color-text)" line="var(--up)" />
    </div>
  );
}

function SideStatus({ st, now }) {
  const L = st.lib || {};
  const syncing = L.syncing && ['orders', 'dividends', 'transactions'].some(k => L[k] && L[k].state === 'syncing');
  const text = st.status === 'error' ? t('Connection problem') : syncing ? t('Downloading history…') : st.status === 'closed' ? t('Markets closed') : st.connected ? (st.env === 'demo' ? t('Practice') : t('Live')) : t('Not connected');
  return (
    <div class="side-status" role="status" title={text + (st.data && st.data.accountId ? ' · #' + st.data.accountId : '')}>
      <Dot color={st.status === 'error' ? DOWN : st.status === 'live' ? UP : 'var(--color-neutral-500)'} />
      <span>{text}</span>
      <span class="muted" style="margin-left:auto">{st.lastSync ? agoStr(st.lastSync, now) : ''}</span>
    </div>
  );
}

// the user's tabs (order + hidden from Settings → Appearance → Menu); right-click for quick edits
function SideNav({ page, arg, lib, go }) {
  const { settings, set } = useApp();
  const list = visibleNav(NAV(), settings.navOrder, settings.navHidden);
  const ref = useRef(null);
  useFlip(ref, list.map(x => x[0]).join());
  const [cm, setCm] = useState(null);
  useEffect(() => {
    if (!cm) return;
    const off = e => { if (!e.target.closest || !e.target.closest('.navcm')) setCm(null); };
    const key = e => { if (e.key === 'Escape') setCm(null); };
    const close = () => setCm(null);
    window.addEventListener('mousedown', off); window.addEventListener('keydown', key); window.addEventListener('blur', close); window.addEventListener('resize', close);
    return () => { window.removeEventListener('mousedown', off); window.removeEventListener('keydown', key); window.removeEventListener('blur', close); window.removeEventListener('resize', close); };
  }, [cm]);
  // pages below the edge of a low window: the list fades out there
  const [more, setMore] = useState(false);
  const edge = () => { const el = ref.current; if (el) setMore(el.scrollHeight - el.scrollTop - el.clientHeight > 4); };
  useEffect(() => { edge(); window.addEventListener('resize', edge); return () => window.removeEventListener('resize', edge); }, [list.length]);
  const isOn = k => page === k || (k === 'holdings' && page === 'instrument' && !String(arg).startsWith('yf:'));
  const custom = (settings.navOrder || []).length > 0 || (settings.navHidden || []).length > 0;
  const edit = () => { setCm(null); openMenuEditor(); go('settings', 'appearance'); };
  const menu = e => {
    e.preventDefault();
    const b = e.target.closest && e.target.closest('[data-k]');
    const k = b ? b.dataset.k : null;
    setCm({ x: Math.min(e.clientX, window.innerWidth - 220), y: Math.min(e.clientY, window.innerHeight - 130), k, label: k ? (NAV().find(x => x[0] === k) || [])[1] : '' });
  };
  return (
    <>
      <div class={'nav-list' + (more ? ' more' : '')} ref={ref} onScroll={edge} onContextMenu={menu}>
        {list.map(([k, label, icon]) => (
          <button key={k} data-k={k} class={'nav-i' + (isOn(k) ? ' on' : '')} aria-current={isOn(k) ? 'page' : undefined} title={settings.sideMini ? label : undefined} aria-label={label} onClick={() => go(k)}>
            <i class={'ph ' + icon}></i><span>{label}</span>
            {k === 'orders' && lib.pendingCount ? <span class="badge">{lib.pendingCount}</span> : null}
            {k === 'notifications' && lib.notifUnread ? <span class="badge hot">{lib.notifUnread > 99 ? '99+' : lib.notifUnread}</span> : null}
          </button>
        ))}
      </div>
      <div class="nav-gap" onContextMenu={menu}>
        <button class="nav-edit" title={t('Reorder or hide tabs')} onClick={edit}><i class="ph ph-pencil-simple"></i>{t('Edit menu')}</button>
      </div>
      {cm && (
        <div class="menu navcm" style={`left:${cm.x}px;top:${cm.y}px`} onContextMenu={e => e.preventDefault()}>
          {cm.k && !LOCKED.includes(cm.k) && <button class="mi" onClick={() => {
            setCm(null); set({ navHidden: toggleHidden(settings.navHidden, cm.k, true) });
            toast(t('“{x}” hidden — bring it back in Settings → Appearance', { x: cm.label }), 'ph-eye-slash');
          }}><i class="ph ph-eye-slash"></i>{t('Hide “{x}”', { x: cm.label })}</button>}
          <button class="mi" onClick={edit}><i class="ph ph-pencil-simple"></i>{t('Edit menu…')}</button>
          {custom && <button class="mi" onClick={() => { setCm(null); set({ navOrder: [], navHidden: [] }); }}><i class="ph ph-arrow-counter-clockwise"></i>{t('Reset menu')}</button>}
        </div>
      )}
    </>
  );
}

function titleFor(route, m) {
  const [p, a] = route;
  if (p === 'instrument') {
    const pos = m.d && m.d.positions.find(x => x.ticker === a);
    return pos ? pos.sym : (a || '').replace(/^yf:/, '').replace(/_EQ$/, '').replace(/_[A-Z]{2}$/, '');
  }
  if (p === 'settings') return t('Settings');
  if (p === 'pies' && a != null) return t('Pie');
  return (NAV().find(x => x[0] === p) || [0, ''])[1];
}

function App({ init }) {
  const [st, setSt] = useState(init.state);
  const [settings, setSettings] = useState(init.settings);
  const [libStatus, setLibStatus] = useState(init.lib || {});
  const [libTick, setLibTick] = useState({});
  const [series, setSeries] = useState(null);
  const [route, setRoute] = useState(() => parseRoute(init.route));
  const hist = useRef([]);
  const latest = useRef(settings); latest.current = settings;
  const now = useNow(1000);
  useEffect(() => {
    api.onState(setSt); api.onSettings(setSettings);
    api.onLib(e => {
      if (e.status) setLibStatus(e.status);
      setLibTick(x => ({ ...x, [e.what]: (x[e.what] || 0) + 1, ...(e.what === 'sync-done' ? { orders: (x.orders || 0) + 1, dividends: (x.dividends || 0) + 1, transactions: (x.transactions || 0) + 1 } : {}) }));
    });
    api.onAppGoto(r => go(...parseRoute(r)));
  }, []);
  const themeKey = [settings.theme, settings.accent, settings.tint, settings.textColor, settings.bgColor, (settings.bgColors || []).join()].join('|');
  const applied = useRef('');
  if (applied.current !== themeKey) { applied.current = themeKey; applyTheme(settings.theme, settings.accent, settings.tint, settings.textColor, settings.bgColor, settings.bgColors); }
  setLang(settings.language || 'cs');
  useEffect(() => applyMotion(settings.motion), [settings.motion]);
  // "like the system": redraw when Windows / macOS switches between light and dark
  const [, sysChanged] = useState(0);
  useEffect(() => onSystemTheme(() => { applied.current = ''; sysChanged(x => x + 1); }), []);

  const appRange = settings.appRange || '1M';
  useEffect(() => { api.lib('series', { range: appRange }).then(r => r && !r.error && setSeries(r)); }, [appRange, st.lastSync, st.data && st.data.value, settings.displayCurrency]);

  const go = (page, arg) => {
    if (page === 'performance') { page = 'analysis'; arg = 'performance'; }
    setRoute(r => { if (r[0] !== page || r[1] !== arg) hist.current.push(r); return [page, arg]; });
    const main = document.querySelector('.main-scroll'); if (main) main.scrollTop = 0;
  };
  const back = () => { const r = hist.current.pop(); if (r) setRoute(r); };
  const nav = { go, back };
  setNav(nav);
  useEffect(() => {
    const k = e => {
      if ((e.altKey && e.key === 'ArrowLeft') || e.key === 'BrowserBack') { back(); return; }
      if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
      if (e.key === ',') { e.preventDefault(); go('settings', 'account'); }
      else if (e.shiftKey && e.key.toLowerCase() === 'h') { e.preventDefault(); set({ privacy: !latest.current.privacy }); }
      else if (/^[1-9]$/.test(e.key)) {
        const x = visibleNav(NAV(), latest.current.navOrder, latest.current.navHidden)[Number(e.key) - 1];
        if (x) { e.preventDefault(); go(x[0]); }
      }
    };
    const mb = e => { if (e.button === 3) back(); };
    window.addEventListener('keydown', k); window.addEventListener('mouseup', mb);
    return () => { window.removeEventListener('keydown', k); window.removeEventListener('mouseup', mb); };
  }, []);

  const set = patch => { setSettings(x => ({ ...x, ...patch })); api.setSettings(patch); };
  const setAppRange = r => set({ appRange: r });
  const stFull = { ...st, lib: libStatus };
  const stApp = useMemo(() => (st.data && series ? { ...st, data: { ...st.data, series: series.series, period: series.period } } : st), [st, series]);
  const m = useModel(stApp, settings);

  // background: the widget's dithered card, rendered for the window size (debounced on resize)
  const [dim, setDim] = useState([window.innerWidth, window.innerHeight]);
  useEffect(() => {
    let h; const on = () => { clearTimeout(h); h = setTimeout(() => setDim([window.innerWidth, window.innerHeight]), 220); };
    window.addEventListener('resize', on); return () => window.removeEventListener('resize', on);
  }, []);
  // full window resolution (patterns stay crisp), no card rim — the window has its own corners
  const market = st.market || {};
  const closed = st.status === 'closed' || (st.data && settings.pauseWhenClosed && market.open === false && st.status !== 'live');
  // the canvas is lit by the change of the shown period: green up, rose down
  const mood = m.d ? moodOf(m.per.pct, closed) : null;
  const bg = useMemo(() => ditheredBg(settings.theme, settings.accent, settings.tint || 0, Math.max(200, dim[0]), Math.max(200, dim[1]), 0, 0.3, { noRim: true, mood }),
    [applied.current, mood && mood.color + mood.level, dim[0], dim[1]]);

  const [page, arg] = route;
  let body;
  if (!st.connected && page !== 'settings') {
    body = (
      <div style="display:flex;justify-content:center;padding-top:40px">
        <div class="card" style="width:620px;height:304px">
          <Connect st={st} settings={settings} />
        </div>
      </div>
    );
  } else if (!m.d && page !== 'settings') {
    body = st.status === 'error' ? <ErrorCard st={st} now={now} /> : <div style="display:flex;justify-content:center;padding:80px"><Spinner size={22} /></div>;
  } else if (page === 'settings') body = <SettingsPage tab={arg} init={init} />;
  else if (page === 'holdings') body = <Holdings m={m} />;
  else if (page === 'analysis') body = <AnalysisPage m={m} tab={arg} />;
  else if (page === 'instrument') body = <Instrument key={arg} ticker={arg} m={m} />;
  else if (page === 'activity') body = <Activity m={m} tab={arg} />;
  else if (page === 'orders') body = <Orders m={m} />;
  else if (page === 'pies') body = <Pies m={m} id={arg} />;
  else if (page === 'reports') body = <Reports m={m} />;
  else if (page === 'calendar') body = <CalendarPage m={m} />;
  else if (page === 'notifications') body = <NotificationsPage m={m} />;
  else if (page === 'watchlist') body = <WatchlistPage m={m} />;
  else if (page === 'news') body = <NewsPage m={m} focus={arg} />;
  else if (page === 'heatmap') body = <HeatmapPage m={m} arg={arg} />;
  else if (page === 'tax') body = <TaxPage m={m} />;
  else body = <Overview m={m} closed={closed} />;

  const ctx = { st: stFull, settings, set, setAppRange, nav, libTick, init };
  const widgetOn = !!settings.showWidget && (!MAC || settings.macMode !== 'menubar');
  const ready = !!st.data || !st.connected || st.status === 'error';
  return (
    <Ctx.Provider value={ctx}>
      <div class={'appwin' + (MAC ? ' mac' : '') + (settings.sideMini ? ' mini' : '')} style={`background-image:url(${bg})`}>
        <aside class="side">
          <div class="brand drag">
            <Tile px={34} />
            <span class="brand-t"><span class="t1">Trading 212</span><span class="t2">Invest {init.version}</span></span>
          </div>
          <nav class="nav" aria-label={t('Main menu')}>
            <SideNav page={page} arg={arg} lib={libStatus} go={go} />
            <button class={'nav-i' + (widgetOn ? ' w-on' : '')} title={widgetOn ? t('Hide the widget') : t('Show the widget on the desktop')} onClick={() => {
              if (widgetOn) { api.hideWidget(); toast(t('Widget hidden'), 'ph-eye-slash'); }
              else { api.showWidget(); toast(MAC && settings.macMode === 'menubar' ? t('Widget shown on the desktop and in the menu bar') : t('Widget shown on the desktop'), 'ph-app-window'); }
            }}>
              <i class="ph ph-app-window"></i><span>{t('Widget')}</span>
              <span class={'sw mini' + (widgetOn ? ' on' : '')} aria-hidden="true"><span class="knob"></span></span>
            </button>
            <button class={'nav-i' + (page === 'settings' ? ' on' : '')} title={t('Settings')} aria-label={t('Settings')} onClick={() => go('settings', 'account')}><i class="ph ph-gear-six"></i><span>{t('Settings')}</span></button>
          </nav>
          <SideStatus st={stFull} now={now} />
          <button type="button" class="side-toggle" title={settings.sideMini ? t('Expand the menu') : t('Collapse the menu')} aria-label={settings.sideMini ? t('Expand the menu') : t('Collapse the menu')} onClick={() => set({ sideMini: !settings.sideMini })}></button>
        </aside>
        <div class="mainpane">
          <header class="top drag">
            {hist.current.length > 0 && <button class="tb nodrag" title={t('Back')} aria-label={t('Back')} onClick={back}><i class="ph ph-arrow-left"></i></button>}
            <h1 class="page-t">{titleFor(route, m)}</h1>
            <span style="flex:1"></span>
            <div class="nodrag" style="display:flex;align-items:center;gap:10px">
              {st.connected && <Search />}
              {st.connected && <button class={'tb' + (settings.privacy ? ' on' : '')} aria-pressed={!!settings.privacy} aria-label={t('Hide amounts')} title={(settings.privacy ? t('Show amounts') : t('Hide amounts')) + ' (' + (MAC ? '⇧⌘H' : 'Ctrl Shift H') + ')'} onClick={() => set({ privacy: !settings.privacy })}><i class={'ph ' + (settings.privacy ? 'ph-eye-slash' : 'ph-eye')}></i></button>}
              <button class="tb" title={t('Refresh now')} aria-label={t('Refresh now')} onClick={refreshAll}><i class="ph ph-arrow-clockwise"></i></button>
            </div>
            <WinControls />
          </header>
          <main class="main-scroll scroll" key={page + ':' + (page === 'settings' ? '' : arg)}>{body}</main>
        </div>
        <Toasts />
        {ready && st.connected && page !== 'notifications' && <Banners />}
        {settings.motion !== 'off' && <Boot ready={ready} bg={bg} />}
      </div>
    </Ctx.Provider>
  );
}

function ErrorCard({ st, now }) {
  const c = errorCopy(st.error);
  const secs = st.error && st.error.retryAt ? Math.max(0, Math.round((st.error.retryAt - now) / 1000)) : null;
  return (
    <Card style="max-width:560px;margin:60px auto">
      <Empty icon="ph-warning-circle" title={c.title} text={(c.network ? t('No answer from Trading 212 — check your internet connection.') : t('Trading 212 returned') + ' ' + c.code + '. ') + ' ' + c.hint}>
        <div style="display:flex;gap:10px;margin-top:6px">
          <button class="btn btn-primary" style="font-size:12.5px" onClick={() => useNav().go('settings', 'account')}>{t('Reconnect')}</button>
          <button class="btn btn-ghost" style="font-size:12.5px" onClick={() => api.refresh()}>{t('Retry')}</button>
        </div>
        {secs != null && <span class="t2">{t('Next automatic retry in {n} s', { n: secs })}</span>}
      </Empty>
    </Card>
  );
}

function parseRoute(r) {
  const [p, ...rest] = String(r || 'overview').replace(/^performance$/, 'analysis/performance').split('/');
  const a = rest.join('/');
  const page = ['overview', 'holdings', 'analysis', 'instrument', 'activity', 'orders', 'pies', 'reports', 'calendar', 'notifications', 'watchlist', 'news', 'heatmap', 'tax', 'settings'].includes(p) ? p : 'overview';
  return [page, a === '' ? undefined : page === 'pies' ? Number(a) : a];
}

api.init().then(init => {
  applyTheme(init.settings.theme, init.settings.accent, init.settings.tint, init.settings.textColor, init.settings.bgColor, init.settings.bgColors);
  setLang(init.settings.language || 'cs');
  setPlatform(init.platform);
  setMac(init.platform === 'darwin');
  applyMotion(init.settings.motion);
  render(<App init={init} />, document.getElementById('root'));
});
