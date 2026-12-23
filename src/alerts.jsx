// Price alerts, notifications, news follow buttons and the watchlist star.
import { useState, useEffect, useRef } from 'preact/hooks';
import { UP, DOWN, makeFmt, inkOf } from './shared.js';
import { t } from './i18n.js';
import { api, press, useApp, useLib, dfmt, CAT, Logo, toast, NumberInput } from './kit.jsx';

// ── notifications ──
export const relTime = ts => {
  const s = (Date.now() - ts) / 1000;
  if (s < 60) return t('just now');
  if (s < 3600) return t('{n} min ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('{n} h ago', { n: Math.round(s / 3600) });
  if (s < 7 * 86400) return t('{n} d ago', { n: Math.round(s / 86400) });
  return dfmt(ts);
};

const NT = () => ({ news: [t('News'), 'ph-newspaper', CAT[5]], alert: [t('Price alert'), 'ph-lightning', CAT[2]], event: [t('Event'), 'ph-calendar-dots', CAT[0]],
  note: [t('Reminder'), 'ph-note-pencil', CAT[4]], week: [t('Your week'), 'ph-trend-up', CAT[1]] });
// where a notification leads
export const notifRoute = x => (x.type === 'news' ? ['news', x.newsId] : x.type === 'week' ? ['analysis', 'performance'] : ['instrument', x.ticker]);

const pdec = v => (Math.abs(v) < 1 ? 4 : 2);

function notifText(x, fmt) {
  if (x.type === 'note') return { title: x.text || t('{s}: your reminder', { s: x.sym }), sub: relTime(x.time) };
  if (x.type === 'week') {
    const mv = m => m.sym + ' ' + fmt.signed(m.pct, 1) + ' %';
    return { title: t('Your week: {p} %', { p: fmt.signed(x.pct, 2) }), up: x.pct >= 0, sub: [fmt.ms(x.abs, 0) + ' ' + x.currency, x.best ? mv(x.best) : '', x.worst ? mv(x.worst) : '', relTime(x.time)].filter(Boolean).join(' · ') };
  }
  if (x.type === 'news') return { title: x.title, sub: [x.publisher, relTime(x.time)].filter(Boolean).join(' · ') };
  if (x.type === 'alert' && x.rule && x.rule !== 'day') {
    const px = v => fmt(v, pdec(v)) + (x.currency ? ' ' + x.currency : '');
    if (x.rule === 'above' || x.rule === 'below')
      return { title: t(x.rule === 'above' ? '{s} crossed above {v}' : '{s} fell below {v}', { s: x.sym, v: px(x.level) }),
        sub: t('price {p}', { p: px(x.price) }) + ' · ' + relTime(x.time), up: x.rule === 'above' };
    const gain = x.rule === 'gain';
    return { title: t(gain ? '{s} is {p} % above your average price ({a})' : '{s} is {p} % below your average price ({a})', { s: x.sym, p: fmt(Math.abs(x.pct), 1), a: px(x.avg) }),
      sub: t('your alert {a} % from average', { a: (gain ? '+' : '−') + fmt(x.threshold, 1) }) + ' · ' + t('price {p}', { p: px(x.price) }) + ' · ' + relTime(x.time), up: gain };
  }
  if (x.type === 'alert') {
    const up = x.pct >= 0;
    return { title: t(up ? '{s} is up {p} % today' : '{s} is down {p} % today', { s: x.sym, p: fmt(Math.abs(x.pct), 2) }),
      sub: t('your alert ±{a} %', { a: fmt(x.threshold, 1) }) + (x.price ? ' · ' + fmt(x.price, 2) + ' ' + (x.currency || '') : '') + ' · ' + relTime(x.time), up };
  }
  const ev = { earnings: t('results'), exdiv: t('ex-dividend day'), divpay: t('dividend payout') }[x.event] || x.event;
  return { title: t(x.when === 'today' ? '{s}: {e} today' : '{s}: {e} tomorrow', { s: x.sym, e: ev }) + (x.estimate ? ' (' + t('estimate') + ')' : ''), sub: (x.name || '') + ' · ' + relTime(x.time) };
}

export function NotifRow({ x, fmt, onOpen }) {
  const [l, ic, c] = NT()[x.type] || NT().event;
  const tx = notifText(x, fmt);
  const col = x.type === 'alert' ? (tx.up ? UP : DOWN) : c;
  return (
    <div class={'lrow click nrow' + (x.read ? '' : ' unread')} {...press(() => onOpen(x))}>
      <NotifIcon x={x} up={tx.up} badge={ic} color={col} />
      <span style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1">
        <span class="t1" style="white-space:normal;line-height:1.35">{tx.title}</span>
        <span class="t2"><span style={`color:${inkOf(col)}`}>{l}</span>{x.sym ? ' · ' + x.sym : ''} · {tx.sub}</span>
      </span>
      {!x.read && <span class="ndot"></span>}
    </div>
  );
}

// the rules of one alert as short labels (chips on the notifications page, the bell's tooltip)
export function alertRules(a, fmt) {
  const r = (a && a.rules) || (a && a.pct ? { day: a.pct } : {});
  const st = (a && a.state) || {};
  const cur = a && a.cur ? ' ' + a.cur : '';
  const out = [];
  const lv = (k, icon, up, text) => out.push({ k, icon, up, text, off: !!(st[k] && st[k].armed === false) });
  if (r.day) out.push({ k: 'day', icon: 'ph-lightning', text: t('±{p} % today', { p: fmt(r.day, 1) }) });
  if (r.above) lv('above', 'ph-arrow-line-up', true, t('above {v}', { v: fmt(r.above, pdec(r.above)) + cur }));
  if (r.below) lv('below', 'ph-arrow-line-down', false, t('below {v}', { v: fmt(r.below, pdec(r.below)) + cur }));
  if (r.gainPct) lv('gain', 'ph-trend-up', true, t('+{p} % from avg price', { p: fmt(r.gainPct, 1) }));
  if (r.lossPct) lv('loss', 'ph-trend-down', false, t('−{p} % from avg price', { p: fmt(r.lossPct, 1) }));
  return out;
}

export const RuleChip = ({ r }) => (
  <span class={'achip' + (r.off ? ' off' : '')} title={r.off ? t('Fired — waits until the price moves back past the level, then watches again') : ''}
    style={r.up == null ? '' : `--c:${r.up ? UP : DOWN}`}><i class={'ph ' + r.icon}></i>{r.text}{r.off && <i class="ph ph-check" style="opacity:.7"></i>}</span>
);

// bell on an instrument page: a compact form with every rule type (day move, price above / below, % from the avg buy price)
const ARULES = ['day', 'above', 'below', 'gainPct', 'lossPct'];

const niceLevel = v => Number(Number(v).toPrecision(v >= 100 ? 3 : 2));

const priceStep = v => (v >= 100 ? 1 : v >= 10 ? 0.1 : v >= 1 ? 0.01 : 0.0001);

export function AlertBell({ ticker, sym, name, isin, price, cur: qcur, pos, fmt }) {
  const res = useLib('notifications', { kind: 'alert' }, [ticker], ['notifications']);
  const cur = res.data && res.data.alerts && res.data.alerts[ticker];
  const held = !!(pos && pos.avg > 0);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({});
  const ref = useRef(null);
  // (re)fill the form from the saved rules whenever the popover opens
  const fill = () => {
    const r = (cur && cur.rules) || {};
    const def = { day: 3, above: price ? niceLevel(price * 1.1) : '', below: price ? niceLevel(price * 0.9) : '', gainPct: 20, lossPct: 10 };
    setF(Object.fromEntries(ARULES.map(k => [k, { on: r[k] != null, v: String(r[k] != null ? r[k] : def[k]) }])));
  };
  useEffect(() => {
    if (!open) return;
    const off = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    window.addEventListener('mousedown', off); return () => window.removeEventListener('mousedown', off);
  }, [open]);
  const set = (k, x) => setF(o => ({ ...o, [k]: { ...o[k], ...x } }));
  const rows = held ? ARULES : ARULES.slice(0, 3);
  const on = rows.filter(k => f[k] && f[k].on);
  const bad = on.some(k => !(Number(f[k].v) > 0));
  const save = clear => {
    const rules = Object.fromEntries(ARULES.map(k => [k, !clear && f[k] && f[k].on && rows.includes(k) ? Number(f[k].v) : null]));
    const none = clear || !ARULES.some(k => rules[k] != null);
    api.lib('setAlert', none ? { ticker, clear: true } : { ticker, rules, sym, name, isin, cur: qcur })
      .then(() => { setOpen(false); res.reload(); toast(none ? t('Alert removed') : t('Alert set'), none ? 'ph-bell-slash' : 'ph-bell'); });
  };
  const list = cur ? alertRules(cur, fmt) : [];
  const px = v => fmt(v, pdec(v));
  const avgTxt = held ? px(pos.avg) + ' ' + (pos.avgCur || '') : '';
  const LABEL = { day: t('Daily move ±'), above: t('Price above'), below: t('Price below'), gainPct: t('Up from my avg price'), lossPct: t('Down from my avg price') };
  const hint = k => {
    const x = f[k]; const v = Number(x && x.v);
    if (!x || !x.on || !(v > 0)) return null;
    if (k === 'above' && price && price >= v) return [t('already above — fires at the next check'), 'warn'];
    if (k === 'below' && price && price <= v) return [t('already below — fires at the next check'), 'warn'];
    if (k === 'gainPct' && held) return ['→ ' + px(pos.avg * (1 + v / 100)) + ' ' + (pos.avgCur || '')];
    if (k === 'lossPct' && held) return ['→ ' + px(pos.avg * (1 - v / 100)) + ' ' + (pos.avgCur || '')];
    return null;
  };
  return (
    <span class="bellw" ref={ref}>
      <button class={'tb bell' + (cur ? ' on' : '')} title={cur ? t('Price alert') + ': ' + list.map(r => r.text).join(' · ') : t('Set a price alert')}
        onClick={() => { if (!open) fill(); setOpen(o => !o); }}>
        <i class={'ph ' + (cur ? 'ph-bell-ringing' : 'ph-bell')}></i></button>
      {open && (
        <div class="dpop r bellpop">
          <span class="t1">{t('Price alert')} · {sym}</span>
          <span class="t2 ahead">
            {price != null && <span>{t('Now')} <b>{px(price)} {qcur}</b></span>}
            {held && <span>{t('Your avg')} <b>{avgTxt}</b></span>}
          </span>
          {rows.map(k => {
            const x = f[k] || { on: false, v: '' };
            const h = hint(k);
            const pct = k === 'day' || k === 'gainPct' || k === 'lossPct';
            return (
              <div class={'arow' + (x.on ? ' on' : '')}>
                <label class="acheck">
                  <input type="checkbox" checked={x.on} onChange={e => set(k, { on: e.currentTarget.checked })} />
                  <span style="display:flex;flex-direction:column;gap:3px;min-width:0">
                    <span>{LABEL[k]}{!pct && qcur ? <span class="muted"> ({qcur})</span> : null}</span>
                    {h && <span class={'ahint' + (h[1] ? ' ' + h[1] : '')}>{h[0]}</span>}
                  </span>
                </label>
                <NumberInput value={x.v} onChange={v => set(k, { v, on: true })} min={pct ? 0.5 : 0} max={k === 'lossPct' ? 99 : k === 'day' ? 50 : Infinity}
                  step={pct ? 0.5 : priceStep(Number(x.v) || price || 1)} suffix={pct ? '%' : undefined} />
              </div>
            );
          })}
          {!held && <span class="t2" style="white-space:normal;line-height:1.45;margin-top:2px">{t('Alerts relative to your purchase price are available for instruments you hold.')}</span>}
          <div style="display:flex;gap:8px;align-items:center;margin-top:10px">
            {cur && <button class="btn btn-ghost" style="font-size:12px" onClick={() => save(true)}><i class="ph ph-bell-slash"></i>{t('Remove all')}</button>}
            <span style="flex:1"></span>
            <button class="btn btn-primary" style="font-size:12px" disabled={bad || (!on.length && !cur)} onClick={() => save(false)}>{cur ? t('Save') : t('Set')}</button>
          </div>
        </div>
      )}
    </span>
  );
}

// pop-up banners when the app opens: the newest unread notifications from the last 2 days
const NotifIcon = ({ x, up, badge, color }) => (x.type === 'week'
  ? <span class="ico"><i class={'ph ' + (up ? 'ph-trend-up' : 'ph-trend-down')} style={`color:${up ? UP : DOWN}`}></i></span>
  : <Logo ticker={x.ticker} sym={x.sym} badge={badge} badgeColor={x.type === 'alert' ? (up ? UP : DOWN) : color} />);

export function Banners() {
  const { nav, settings } = useApp();
  const [list, setList] = useState([]);
  const fmt = makeFmt(settings.numberFormat, settings.privacy);
  useEffect(() => {
    let h1, h2;
    h1 = setTimeout(async () => {
      const r = await api.lib('notifications', {});
      const fresh = ((r && r.items) || []).filter(x => !x.read && Date.now() - x.time < 2 * 86400e3).slice(0, 3);
      setList(fresh.map(x => ({ ...x, show: true })));
      h2 = setTimeout(() => setList(l => l.map(x => ({ ...x, show: false }))), 14e3);
    }, 1600);
    return () => { clearTimeout(h1); clearTimeout(h2); };
  }, []);
  if (!list.length) return null;
  const close = id => setList(l => l.map(x => (x.id === id ? { ...x, show: false } : x)));
  return (
    <div class="banners" aria-live="polite">
      {list.map((x, i) => {
        const [l, ic, c] = NT()[x.type] || NT().event;
        const tx = notifText(x, fmt);
        return (
          <div class={'banner' + (x.show ? '' : ' out')} style={`animation-delay:${i * .12}s`} {...press(() => { close(x.id); api.lib('notifRead', { ids: [x.id] }); nav.go(...notifRoute(x)); })}>
            <NotifIcon x={x} up={tx.up} badge={ic} color={c} />
            <span style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1">
              <span class="t2" style={`color:${inkOf(c)}`}>{l}{x.sym ? ' · ' + x.sym : ''}</span>
              <span class="t1" style="white-space:normal;line-height:1.35;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">{tx.title}</span>
            </span>
            <button class="tb" aria-label={t('Close')} onClick={e => { e.stopPropagation(); close(x.id); }}><i class="ph ph-x"></i></button>
          </div>
        );
      })}
      {list.some(x => x.show) && <button type="button" class="link banner-all" onClick={() => { setList([]); nav.go('notifications'); }}>{t('All notifications')}<i class="ph ph-caret-right"></i></button>}
    </div>
  );
}

// ── watchlist: holdings + instruments you follow (news and alerts cover both) ──
export function useWatchlist() {
  const { settings, set } = useApp();
  const list = Array.isArray(settings.watchlist) ? settings.watchlist : [];
  const has = tk => list.some(w => w.ticker === tk);
  const add = w => { if (!has(w.ticker)) { set({ watchlist: list.concat([{ ticker: w.ticker, sym: w.sym, name: w.name, isin: w.isin || null }]) }); toast(t('Added to watchlist'), 'ph-star'); } };
  const remove = tk => { set({ watchlist: list.filter(w => w.ticker !== tk) }); toast(t('Removed from watchlist'), 'ph-star'); };
  return { list, has, add, remove };
}

// news per instrument: holdings follow news by default, watchlist and other instruments only when switched on
function useNewsSub() {
  const { settings, set } = useApp();
  const subs = settings.newsSubs && typeof settings.newsSubs === 'object' ? settings.newsSubs : {};
  const isOn = (tk, held) => (subs[tk] ? !!subs[tk].on : !!held);
  const toggle = (r, held) => {
    const on = !isOn(r.ticker, held);
    set({ newsSubs: { ...subs, [r.ticker]: { on, sym: r.sym || r.ticker, name: r.name || '', isin: r.isin || null } } });
    toast(on ? t('News on for {s}', { s: r.sym }) : t('News off for {s}', { s: r.sym }), on ? 'ph-newspaper' : 'ph-newspaper-clipping');
  };
  return { isOn, toggle, subs };
}

export function NewsToggle({ ticker, sym, name, isin, held, small }) {
  const n = useNewsSub();
  const on = n.isOn(ticker, held);
  return <button class={'tb bell' + (on ? ' on' : '')} title={on ? t('Following news — click to stop') : t('Follow news (feed + notifications)')}
    onClick={e => { e.stopPropagation(); n.toggle({ ticker, sym, name, isin }, held); }} style={small ? 'width:28px;height:26px;font-size:14px' : ''}>
    <i class={on ? 'ph-fill ph-newspaper' : 'ph ph-newspaper'}></i></button>;
}

export function WatchStar({ ticker, sym, name, isin }) {
  const w = useWatchlist();
  const on = w.has(ticker);
  return <button class={'tb bell' + (on ? ' on' : '')} title={on ? t('Remove from watchlist') : t('Add to watchlist')} onClick={() => (on ? w.remove(ticker) : w.add({ ticker, sym, name, isin }))}>
    <i class={on ? 'ph-fill ph-star' : 'ph ph-star'} style={on ? 'color:#f5b85c' : ''}></i></button>;
}
