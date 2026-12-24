// Shared hooks and small pieces of the app window: cards, figures, tables, rows, logos, toasts.
import { createContext } from 'preact';
import { useState, useEffect, useRef, useContext } from 'preact/hooks';
import { UP, DOWN, hhmm, linePath, tint, CAT, OTHER, catColor, inkOf } from './shared.js';
import { t, locale } from './i18n.js';
import { F, Alloc } from './ui.jsx';

export const api = window.api;

export const Ctx = createContext(null);

export const useApp = () => useContext(Ctx);

// platform: set once at start, before anything renders
export let MAC = false;
export const setPlatform = p => { MAC = p === 'darwin'; };

// ── data hooks ───────────────────────────────────────────────
// Calls a library method in main; re-runs when one of the `on` kinds changes there,
// and every `every` ms while the window is visible.
export function useLib(method, args, deps = [], on = [], every = 0) {
  const { libTick } = useApp();
  const [res, setRes] = useState({ data: null, err: null, loading: true });
  const [n, setN] = useState(0);
  const tick = on.length ? on.map(k => libTick[k] || 0).join(':') : '';
  useEffect(() => {
    let live = true;
    setRes(r => ({ ...r, loading: true }));
    api.lib(method, args).then(r => {
      if (!live) return;
      if (r && r.error) setRes(p => ({ data: p.data, err: r.error, loading: false }));
      else setRes({ data: r, err: null, loading: false });
    });
    return () => { live = false; };
  }, [...deps, tick, n]);
  useEffect(() => {
    if (!every) return;
    const h = setInterval(() => { if (!document.hidden) setN(x => x + 1); }, every);
    return () => clearInterval(h);
  }, [every]);
  return { ...res, reload: () => setN(x => x + 1) };
}

export const dfmt = (ts, opt) => (ts ? new Date(ts).toLocaleDateString(locale(), opt || { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

export const dtfmt = ts => (ts ? dfmt(ts) + ' ' + hhmm(ts) : '—');

const monthLabel = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: 'short' }); };

// ── small pieces ─────────────────────────────────────────────
// Something you can click that isn't a <button> (rows with several columns): works with Enter and Space too
export const press = fn => ({ role: 'button', tabIndex: 0, onClick: fn, onKeyDown: e => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fn(e); } } });

export const Card = ({ title, right, children, style = '', pad = 20, cls = '' }) => (
  <section class={'card ' + cls} style={`padding:${pad}px;${style}`}>
    {(title || right) && (
      <div style="display:flex;align-items:center;gap:10px;margin-bottom:14px;min-height:22px">
        {title && <h2 class="card-title">{title}</h2>}
        <span style="flex:1"></span>
        {right}
      </div>
    )}
    {children}
  </section>
);

export const More = ({ onClick, children }) => <button type="button" class="link" onClick={onClick}>{children}<i class="ph ph-caret-right"></i></button>;

// one figure of a strip (.kpis)
// a figure's note may take two lines: it breaks at the dot between two facts, never between a number and its unit
const factLines = s => (typeof s !== 'string' ? s : s.replace(/(\d) (?=[A-Z]{3}\b|%)/g, '$1\u00a0').split(' · ').map((x, i, a) => <><span class="fact">{x}{i < a.length - 1 ? ' ·' : ''}</span>{' '}</>));
export const Kpi = ({ label, value, sub, color, title, onClick }) => {
  const El = onClick ? 'button' : 'div';
  return (
    <El class="kpi" type={onClick ? 'button' : undefined} title={title || undefined} onClick={onClick}>
      <span class="kpi-l">{label}{onClick && <i class="ph ph-arrow-up-right"></i>}</span>
      <span class="kpi-v" style={color ? `color:${color}` : ''}>{value}</span>
      {sub ? <span class="kpi-s" title={typeof sub === 'string' ? sub : undefined}>{factLines(sub)}</span> : null}
    </El>
  );
};

export const Chip = ({ children, color, bg }) => (
  <span style={`display:inline-flex;align-items:center;gap:4px;padding:5px 8px;border-radius:99px;font:600 11.5px/1 ${F};font-variant-numeric:tabular-nums;white-space:nowrap;color:${color || 'var(--color-neutral-400)'};background:${bg || 'rgba(var(--ink-rgb),.06)'}`}>{children}</span>
);

const Side = ({ side }) => side === 'SELL'
  ? <Chip color={DOWN} bg={tint(DOWN)}>{t('Sell')}</Chip>
  : <Chip color={UP} bg={tint(UP)}>{t('Buy')}</Chip>;

export const Spinner = ({ size = 14 }) => <span style={`width:${size}px;height:${size}px;border-radius:50%;border:1.5px solid var(--color-accent-500);border-top-color:transparent;animation:nspin .9s linear infinite;box-sizing:border-box;display:inline-block;flex:none`}></span>;

export function Empty({ icon = 'ph-tray', title, text, children }) {
  return (
    <div style="display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;padding:46px 20px;text-align:center">
      <span class="empty-ico"><i class={'ph ' + icon}></i></span>
      <span style={`font:600 15px/1.3 ${F};letter-spacing:-.01em;color:var(--color-neutral-100)`}>{title}</span>
      {text && <span style={`font:450 13px/1.55 ${F};color:var(--color-neutral-500);max-width:52ch`}>{text}</span>}
      {children}
    </div>
  );
}

// a section that needs an API permission the key may not have
export function Gate({ status, perm, children, loading, retry, inCard }) {
  if (status && status.state === 'forbidden') {
    const body = (
      <Empty icon="ph-lock-simple" title={t('The API key is missing “{p}”', { p: perm })}
        text={t('Create a new key in Trading 212 → Settings → API (Beta) with this permission ticked and paste it in Settings → Account. Everything else keeps working.')}>
        <div style="display:flex;gap:10px;margin-top:6px">
          <button class="btn btn-primary" style="font-size:12.5px" onClick={() => useNav().go('settings', 'account')}>{t('Open settings')}</button>
          {retry && <button class="btn btn-ghost" style="font-size:12.5px" onClick={retry}>{t('Check again')}</button>}
        </div>
      </Empty>
    );
    return inCard ? body : <section class="card gate" style="grid-column:1/-1">{body}</section>;
  }
  if (loading) return <div style="display:flex;justify-content:center;padding:40px"><Spinner size={18} /></div>;
  return children;
}

let navRef = null;
export const setNav = n => { navRef = n; };

export const useNav = () => navRef;

export { CAT, OTHER, catColor };
// colour of a holding = its place by value (same as in the allocation donut)
export const holdColor = (ticker, positions) => { const i = positions.findIndex(p => p.ticker === ticker); return i < 0 ? OTHER : i < CAT.length ? catColor(i) : OTHER; };

// company logos (Trading 212 icon store via main, cached on disk) — batched, shared by all rows
const logoStore = { map: {}, pending: new Set(), subs: new Set(), timer: null };

function requestLogo(tk) {
  if (!tk || tk in logoStore.map || logoStore.pending.has(tk)) return;
  logoStore.pending.add(tk);
  clearTimeout(logoStore.timer);
  logoStore.timer = setTimeout(async () => {
    const list = [...logoStore.pending];
    logoStore.pending.clear();
    const r = await api.lib('logos', { tickers: list });
    for (const tk of list) logoStore.map[tk] = (r && !r.error && r[tk]) || null;
    logoStore.subs.forEach(f => f());
  }, 40);
}

function useLogo(tk) {
  const [, set] = useState(0);
  useEffect(() => { const f = () => set(x => x + 1); logoStore.subs.add(f); requestLogo(tk); return () => logoStore.subs.delete(f); }, [tk]);
  return logoStore.map[tk];
}

export function Logo({ ticker, sym, lg, badge, badgeColor }) {
  const src = useLogo(ticker);
  return (
    <span class={'sym' + (lg ? ' lg' : '') + (src ? ' img' : '')}>
      {src ? <img src={src} alt="" draggable={false} /> : (sym || '?').slice(0, 4)}
      {badge && <i class={'sym-badge ph ' + badge} style={badgeColor ? `color:${inkOf(badgeColor)}` : ''}></i>}
    </span>
  );
}

// small toasts (bottom right)
let toastRef = null;

export const toast = (text, icon = 'ph-check-circle') => toastRef && toastRef(text, icon);

export function Toasts() {
  const [list, setList] = useState([]);
  toastRef = (text, icon) => {
    const id = Math.random();
    setList(l => [...l.slice(-2), { id, text, icon }]);
    setTimeout(() => setList(l => l.map(x => (x.id === id ? { ...x, out: true } : x))), 2600);
    setTimeout(() => setList(l => l.filter(x => x.id !== id)), 3000);
  };
  return <div class="toasts">{list.map(x => <div key={x.id} class={'toast' + (x.out ? ' out' : '')}><i class={'ph ' + x.icon}></i>{x.text}</div>)}</div>;
}

// `base` draws a faint dashed reference line (e.g. the session open) and keeps it inside the scale
export function Sparkline({ values, color, w = 72, h = 20, base }) {
  const v = values && values.length > 1 ? values : [1, 1];
  let d;
  if (base != null && isFinite(base)) {
    const lo = Math.min(base, ...v), hi = Math.max(base, ...v), r = hi - lo || 1, pad = 2;
    const y = x => (pad + (1 - (x - lo) / r) * (h - pad * 2));
    d = { line: v.map((x, i) => (i ? 'L' : 'M') + (i / (v.length - 1) * w).toFixed(1) + ' ' + y(x).toFixed(1)).join(' '), base: y(base) };
  } else d = { line: linePath(v, w, h, 2) };
  return (
    <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} preserveAspectRatio="none" style="display:block;flex:none">
      {d.base != null && <line x1="0" x2={w} y1={d.base} y2={d.base} stroke="var(--color-muted, currentColor)" stroke-opacity=".35" stroke-width="1" stroke-dasharray="2 3" vector-effect="non-scaling-stroke"></line>}
      <path d={d.line} fill="none" stroke={color} stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" style="animation:ndraw .9s ease both"></path>
    </svg>
  );
}

// monthly bars (dividends, deposits) with a hover tooltip
export function Bars({ months, series, fmt, cur, height = 120 }) {
  const [hov, setHov] = useState(null);
  const max = Math.max(1e-9, ...months.map(k => series.reduce((a, s) => a + Math.abs(s.get(k) || 0), 0)));
  return (
    <div style="position:relative">
      <div style={`display:flex;align-items:flex-end;gap:4px;height:${height}px`} onMouseLeave={() => setHov(null)}>
        {months.map((k, i) => {
          const parts = series.map(s => ({ c: s.color, v: Math.abs(s.get(k) || 0) }));
          const tot = parts.reduce((a, p) => a + p.v, 0);
          return (
            <div onMouseEnter={() => setHov(i)} style="flex:1;height:100%;display:flex;flex-direction:column;justify-content:flex-end;cursor:default">
              <div style={`display:flex;flex-direction:column-reverse;height:${(tot / max) * 100}%;min-height:${tot ? 2 : 0}px;border-radius:5px;overflow:hidden;opacity:${hov == null || hov === i ? 1 : .45};transition:opacity .2s ease,height .9s cubic-bezier(.3,1,.3,1)`}>
                {parts.map(p => <div style={`flex:${p.v};background:${p.c}`}></div>)}
              </div>
            </div>
          );
        })}
      </div>
      <div style="display:flex;gap:4px;margin-top:7px">
        {months.map((k, i) => <span style={`flex:1;text-align:center;font:450 11px/1 ${F};white-space:nowrap;color:var(--color-neutral-${hov === i ? 200 : 500})`}>{months.length > 14 && i % 2 ? '' : monthLabel(k)}</span>)}
      </div>
      {hov != null && (
        <div class="chart-tip" style={`position:absolute;top:-6px;left:${((hov + 0.5) / months.length) * 100}%;transform:translate(-50%,-100%);pointer-events:none;white-space:nowrap;padding:10px 12px 9px;border-radius:12px;background:color-mix(in srgb,var(--menu-bg,#1b1d2c) 94%,transparent);backdrop-filter:blur(10px);box-shadow:0 6px 18px rgba(0,0,0,.3),inset 0 0 0 1px var(--menu-edge,rgba(255,255,255,.1));z-index:5`}>
          <div style={`font:500 11px/1 ${F};color:var(--color-neutral-300);margin-bottom:5px`}>{(() => { const [y, m] = months[hov].split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' }); })()}</div>
          {series.map(s => <div style={`display:flex;gap:8px;align-items:center;font:400 11px/1.5 ${F};color:var(--color-neutral-200);font-variant-numeric:tabular-nums`}>
            <span style={`width:7px;height:7px;border-radius:2px;background:${s.color}`}></span>{s.label} <span style="margin-left:auto">{fmt.m(s.get(months[hov]) || 0, 0)} {cur}</span></div>)}
        </div>
      )}
    </div>
  );
}

export function lastMonths(n, now = new Date()) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    out.push(d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0'));
  }
  return out;
}

// donut + legend from any list of {label, value}
export function Donut({ items, fmt, center, centerLabel, size = 170 }) {
  const total = items.reduce((a, x) => a + Math.max(0, x.value), 0) || 1;
  let list = items.filter(x => x.value > 0).sort((a, b) => b.value - a.value).map(x => ({ ...x, weight: (x.value / total) * 100 }));
  if (list.length > 6) {
    const rest = list.slice(5).reduce((a, x) => a + x.weight, 0);
    list = list.slice(0, 5).concat([{ label: t('Other'), weight: rest, other: true }]);
  }
  const maxS = Math.max(1, ...list.map(s => s.weight));
  const m = {
    fmt, d: { invested: center },
    slices: list.map((s, i) => ({ sym: s.label, weight: s.weight, color: s.other ? OTHER : catColor(i), allocStr: fmt(s.weight, 1), barW: (s.weight / maxS) * 88 + '%' }))
  };
  return <div class="donut" style={`--dsize:${size}px`}><Alloc m={m} label={centerLabel} key={list.map(x => x.label).join()} /></div>;
}

// ── sortable table ───────────────────────────────────────────
export function Table({ cols, rows, sort, setSort, onRow, empty, rowKey }) {
  return (
    <div class="tbl" role="table">
      <div class="tr th" role="row">
        {cols.map(c => (
          <span class="td" role="columnheader" aria-sort={sort && sort.key === c.sort ? (sort.dir < 0 ? 'descending' : 'ascending') : undefined} style={`flex:${c.flex || 1};${c.w ? `flex:none;width:${c.w}px;` : ''}text-align:${c.align || 'left'}`}>
            {c.sort ? <button type="button" class={sort && sort.key === c.sort ? 'on' : ''} onClick={() => setSort(s => ({ key: c.sort, dir: s.key === c.sort ? -s.dir : -1 }))}>
              {c.label}{sort && sort.key === c.sort && <i class={'ph ' + (sort.dir < 0 ? 'ph-caret-down' : 'ph-caret-up')} style="font-size:10px;margin-left:3px"></i>}</button> : c.label}
          </span>
        ))}
      </div>
      {rows.map((r, i) => (
        <div key={rowKey ? rowKey(r) : i} class={'tr' + (onRow ? ' click' : '')} {...(onRow ? press(() => onRow(r)) : {})} role="row">
          {cols.map(c => <span class="td" role="cell" style={`flex:${c.flex || 1};${c.w ? `flex:none;width:${c.w}px;` : ''}text-align:${c.align || 'left'};${c.style ? c.style(r) : ''}`}>{c.render(r)}</span>)}
        </div>
      ))}
      {!rows.length && empty}
    </div>
  );
}

export function sortRows(rows, sort) {
  if (!sort || !sort.key) return rows;
  return rows.slice().sort((a, b) => {
    const x = a[sort.key], y = b[sort.key];
    if (typeof x === 'string' || typeof y === 'string') return String(x || '').localeCompare(String(y || '')) * sort.dir * -1;
    return ((x ?? -Infinity) - (y ?? -Infinity)) * sort.dir;
  });
}

export const SymCell = ({ sym, name, ticker, dot }) => (
  <span class="sc" style="display:flex;align-items:center;gap:10px;min-width:0">
    <Logo ticker={ticker} sym={sym} />
    {dot && <span style={`width:6px;height:6px;border-radius:50%;flex:none;margin-left:-4px;background:${dot}`}></span>}
    <span style="display:flex;flex-direction:column;gap:3px;min-width:0">
      <span class="t1">{sym}</span>
      <span class="t2">{name}</span>
    </span>
  </span>
);

const MARKET_NAMES = { US: 'USA', DE: 'Německo', GB: 'UK', FR: 'Francie', NL: 'Nizozemsko', ES: 'Španělsko', IT: 'Itálie', CH: 'Švýcarsko', BE: 'Belgie', IE: 'Irsko', AT: 'Rakousko', CZ: 'Česko', CA: 'Kanada', HK: 'Hongkong', PT: 'Portugalsko' };

const MARKET_EN = { US: 'USA', DE: 'Germany', GB: 'UK', FR: 'France', NL: 'Netherlands', ES: 'Spain', IT: 'Italy', CH: 'Switzerland', BE: 'Belgium', IE: 'Ireland', AT: 'Austria', CZ: 'Czechia', CA: 'Canada', HK: 'Hong Kong', PT: 'Portugal' };

export function marketName(ticker) {
  let m = /_([A-Z]{2})_EQ$/.exec(ticker || '');
  let code = m ? m[1] : null;
  if (!code) { m = /([a-z])_EQ$/.exec(ticker || ''); code = m ? ({ d: 'DE', l: 'GB', p: 'FR', a: 'NL', e: 'ES', m: 'IT', s: 'CH', b: 'BE', i: 'IE', v: 'AT', h: 'HK' }[m[1]] || null) : null; }
  if (!code) return t('Other');
  return (locale() === 'cs-CZ' ? MARKET_NAMES : MARKET_EN)[code] || code;
}

// one row of the activity feed (trade, dividend or cash movement)
const TX_LABEL = () => ({ DEPOSIT: t('Deposit'), WITHDRAW: t('Withdrawal'), FEE: t('Fee'), TRANSFER: t('Transfer'), INTEREST_ON_FREE_CASH: t('Interest on cash'), LENDING_INTEREST: t('Lending interest') });

export function ActivityRow({ x, fmt, fx, cur, compact }) {
  const nav = useNav();
  const conv = v => (v == null ? null : v * fx);
  if (x.kind === 'dividends') {
    return (
      <div class="lrow click" {...press(() => nav.go('instrument', x.ticker))}>
        <Logo ticker={x.ticker} sym={x.sym} badge="ph-coins" badgeColor={UP} />
        <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1">
          <span class="t1">{t('Dividend')} · {x.sym}</span>
          <span class="t2">{dfmt(x.time)}{x.qty ? ' · ' + t('{q} shares × {p} {c}', { q: fmt.m(x.qty, x.qty % 1 ? 3 : 0), p: fmt(x.perShare || 0, 4), c: x.tickerCurrency || '' }) : ''}</span>
        </span>
        <span class="num amt" style={`color:${UP}`}>+{fmt.m(conv(x.amount), 2)} {cur}</span>
      </div>
    );
  }
  if (x.kind === 'transactions') {
    const neg = x.type === 'WITHDRAW' || x.type === 'FEE' || x.amount < 0;
    const icon = x.type === 'DEPOSIT' || (x.type === 'TRANSFER' && x.amount >= 0) ? 'ph-arrow-down-left' : x.type === 'WITHDRAW' || x.type === 'TRANSFER' ? 'ph-arrow-up-right' : x.type === 'FEE' ? 'ph-receipt' : 'ph-percent';
    return (
      <div class="lrow">
        <span class="ico"><i class={'ph ' + icon}></i></span>
        <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1">
          <span class="t1">{x.type === 'TRANSFER' ? (x.amount >= 0 ? t('Deposit') : t('Withdrawal')) : (TX_LABEL()[x.type] || x.type)}</span>
          <span class="t2">{dtfmt(x.time)}{x.type === 'TRANSFER' ? ' · ' + (x.amount >= 0 ? t('from another Trading 212 account') : t('to another Trading 212 account')) : x.type === 'WITHDRAW' ? ' · ' + t('to bank or card payment') : ''}</span>
        </span>
        <span class="num amt" style={`color:${neg ? 'var(--color-neutral-300)' : UP}`}>{neg ? '−' : '+'}{fmt.m(Math.abs(x.currency && x.currency !== cur ? x.amount : conv(x.amount)), 2)} {x.currency && x.currency !== cur && fx === 1 ? x.currency : cur}</span>
      </div>
    );
  }
  const fillNote = x.fillType && x.fillType !== 'TRADE' ? ' · ' + x.fillType.replace(/_/g, ' ').toLowerCase() : '';
  const unfilled = x.fillType == null && !((x.qty || 0) > 0 && (x.status === 'FILLED' || x.status === 'PARTIALLY_FILLED'));
  if (unfilled) {
    const st = { CANCELLED: t('Cancelled'), REJECTED: t('Rejected'), EXPIRED: t('Expired') }[x.status] || t('Not executed');
    return (
      <div class="lrow click" style="opacity:.62" {...press(() => nav.go('instrument', x.ticker))}>
        <Logo ticker={x.ticker} sym={x.sym} badge="ph-x" badgeColor="var(--color-neutral-400)" />
        <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1">
          <span class="t1">{x.side === 'SELL' ? t('Sell order') : t('Buy order')} {x.sym}{!compact && <span style="color:var(--color-neutral-500);font-weight:400"> · {x.name}</span>}</span>
          <span class="t2">{dtfmt(x.time)}{x.reqQty ? ' · ' + fmt.m(x.reqQty, x.reqQty % 1 ? 4 : 0) + ' ' + t('pcs') : ''}{x.price ? ' @ ' + fmt(x.price, 2) + ' ' + (x.instrCur || '') : ''}{x.type ? ' · ' + typeName(x.type) : ''}</span>
        </span>
        <span class="amt" style="display:flex;justify-content:flex-end"><Chip>{st}</Chip></span>
      </div>
    );
  }
  return (
    <div class="lrow click" {...press(() => nav.go('instrument', x.ticker))}>
      <Logo ticker={x.ticker} sym={x.sym} badge={x.side === 'SELL' ? 'ph-arrow-up-right' : 'ph-arrow-down-left'} badgeColor={x.side === 'SELL' ? DOWN : UP} />
      <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1">
        <span class="t1">{x.side === 'SELL' ? t('Sold') : t('Bought')} {x.sym}{!compact && <span style="color:var(--color-neutral-500);font-weight:400"> · {x.name}</span>}</span>
        <span class="t2">{dtfmt(x.time)} · {fmt.m(x.qty || 0, (x.qty || 0) % 1 ? 4 : 0)} × {fmt(x.price || 0, 2)} {x.instrCur || ''}{x.type ? ' · ' + typeName(x.type) : ''}{fillNote}</span>
      </span>
      {!compact && <span class="num" style={`width:150px;text-align:right;color:${(x.realized || 0) >= 0 ? UP : DOWN}`} title={t('Realised P/L')}>{x.realized ? t('P/L {v}', { v: fmt.ms(conv(x.realized), 2) }) : ''}</span>}
      {!compact && <span class="num" style="width:130px;text-align:right;color:var(--color-neutral-500)" title={t('Fees and taxes of this trade (e.g. FX fee)')}>{x.fees ? t('fee {v}', { v: fmt.m(Math.abs(conv(x.fees)), 2) }) : ''}</span>}
      <span class="num amt">{fmt.m(Math.abs(conv(x.value) || 0), 2)} {cur}</span>
    </div>
  );
}

const typeName = ty => ({ MARKET: t('Market'), LIMIT: t('Limit'), STOP: t('Stop'), STOP_LIMIT: t('Stop limit') }[ty] || ty);

export const Fact = ({ label, value }) => (
  <div style="display:flex;flex-direction:column;gap:5px;min-width:0">
    <span style={`font:500 11.5px/1 ${F};color:var(--color-neutral-500)`}>{label}</span>
    <span style={`font:400 13px/1.2 ${F};color:var(--color-neutral-200);font-variant-numeric:tabular-nums`}>{value}</span>
  </div>
);

// ── pending orders ───────────────────────────────────────────
const STATUS_LABEL = () => ({ NEW: t('Waiting'), LOCAL: t('Waiting'), UNCONFIRMED: t('Unconfirmed'), CONFIRMED: t('Confirmed'), PARTIALLY_FILLED: t('Partly filled'), CANCELLING: t('Cancelling'), REPLACING: t('Replacing') });

export function PendingRow({ o, fmt }) {
  const nav = useNav();
  const price = o.type === 'STOP_LIMIT' ? `${fmt(o.stopPrice, 2)} → ${fmt(o.limitPrice, 2)}` : o.limitPrice != null ? fmt(o.limitPrice, 2) : o.stopPrice != null ? fmt(o.stopPrice, 2) : t('market');
  return (
    <div class="lrow click" {...press(() => nav.go('instrument', o.ticker))}>
      <span style="width:62px;display:flex"><Side side={o.side} /></span>
      <SymCell sym={o.sym} name={o.name} ticker={o.ticker} />
      <span class="t2" style="width:120px">{typeName(o.type)}{o.tif ? ' · ' + (o.tif === 'DAY' ? t('day') : 'GTC') : ''}{o.extended ? ' · ' + t('ext.') : ''}</span>
      <span class="num" style="width:110px;text-align:right">{o.qty != null ? fmt.m(o.qty, o.qty % 1 ? 4 : 0) + ' ' + t('pcs') : o.value != null ? fmt.m(o.value, 2) : '—'}</span>
      <span class="num" style="width:130px;text-align:right">{price} <span class="muted">{o.instrCur || o.currency || ''}</span></span>
      <span style="width:110px;display:flex;justify-content:flex-end"><Chip>{STATUS_LABEL()[o.status] || o.status}</Chip></span>
      <span class="t2" style="width:120px;text-align:right">{dtfmt(o.created)}</span>
    </div>
  );
}

// ── reports (CSV export) ─────────────────────────────────────
// date field in the app's style: shows "1. 1. 2026", opens a month calendar (weeks start on Monday)
const pad2 = n => String(n).padStart(2, '0');

export const isoOf = d => d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());

export const parseIso = s => { const [y, m, d] = String(s || '').split('-').map(Number); return y ? new Date(y, m - 1, d) : null; };

export function DateInput({ value, onChange, min, max, align }) {
  const [open, setOpen] = useState(false);
  const cur = parseIso(value) || new Date();
  const [view, setView] = useState(new Date(cur.getFullYear(), cur.getMonth(), 1));
  const ref = useRef(null);
  useEffect(() => { if (open) setView(new Date(cur.getFullYear(), cur.getMonth(), 1)); }, [open]);
  useEffect(() => {
    if (!open) return;
    const off = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', off); window.removeEventListener('keydown', esc); };
  }, [open]);
  const lo = parseIso(min), hi = parseIso(max);
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const startOff = (first.getDay() + 6) % 7;                       // Monday first
  const days = [];
  for (let i = 0; i < 42; i++) days.push(new Date(view.getFullYear(), view.getMonth(), 1 - startOff + i));
  const wk = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''));
  const pick = d => { if ((lo && d < lo) || (hi && d > hi)) return; onChange(isoOf(d)); setOpen(false); };
  const shift = n => setView(v => new Date(v.getFullYear(), v.getMonth() + n, 1));
  return (
    <div class="dpick" ref={ref}>
      <button type="button" class={'input dbtn' + (open ? ' on' : '')} onClick={() => setOpen(o => !o)}>
        <span class="num" style="font-size:12.5px">{cur.getDate()}. {cur.getMonth() + 1}. {cur.getFullYear()}</span>
        <i class="ph ph-calendar-blank"></i>
      </button>
      {open && (
        <div class={'dpop' + (align === 'right' ? ' r' : '')}>
          <div class="dhead">
            <button type="button" class="tb" aria-label={t('Previous month')} onClick={() => shift(-1)}><i class="ph ph-caret-left"></i></button>
            <span style="flex:1;text-align:center;font:500 12.5px/1 var(--font);color:var(--color-neutral-100);text-transform:capitalize">{view.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })}</span>
            <button type="button" class="tb" aria-label={t('Next month')} onClick={() => shift(1)}><i class="ph ph-caret-right"></i></button>
          </div>
          <div class="dgrid">
            {wk.map(w => <span class="dwk">{w}</span>)}
            {days.map(d => {
              const sel = isoOf(d) === value, out = d.getMonth() !== view.getMonth(), dis = (lo && d < lo) || (hi && d > hi);
              return <button type="button" disabled={dis} class={'dday' + (sel ? ' sel' : '') + (out ? ' out' : '') + (+d === +today ? ' today' : '')} onClick={() => pick(d)}>{d.getDate()}</button>;
            })}
          </div>
          <div class="dfoot">
            <button type="button" class="btn btn-ghost" style="font-size:11.5px" onClick={() => pick(today)}>{t('Today')}</button>
          </div>
        </div>
      )}
    </div>
  );
}

export const isoDay = ts => { const d = new Date(ts); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };

// ── calendar: earnings, ex-dividend and dividend dates of holdings ──
export const bigNum = (v, fmt) => (v >= 1e12 ? fmt(v / 1e12, 2) + ' ' + t('T') : v >= 1e9 ? fmt(v / 1e9, 1) + ' ' + t('B') : v >= 1e6 ? fmt(v / 1e6, 1) + ' ' + t('M') : fmt(v, 0));

export const EV = () => ({
  earnings: [t('Results'), 'ph-presentation-chart', CAT[0]],
  exdiv: [t('Ex-dividend'), 'ph-scissors', CAT[2]],
  divpay: [t('Dividend payout'), 'ph-coins', CAT[1]],
  paid: [t('Dividend received'), 'ph-check-circle', UP]
});

export const dayKey = ts => { const d = new Date(ts); return d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate(); };

// number field with its own up/down arrows (in the app's style, not the system spinner)
export function NumberInput({ value, onChange, min = -Infinity, max = Infinity, step = 1, suffix, placeholder, label }) {
  const [draft, setDraft] = useState(null);      // what is being typed ("12," isn't a number yet)
  const n = Number(value);
  const dec = String(step).includes('.') ? String(step).split('.')[1].length : 0;
  const bump = d => { setDraft(null); const v = Math.min(max, Math.max(min, (isFinite(n) ? n : 0) + d * step)); onChange(v.toFixed(dec)); };
  return (
    <span class="numin">
      <input class="input" inputMode="decimal" aria-label={label} placeholder={placeholder} value={draft ?? value} onBlur={() => setDraft(null)}
        onInput={e => { const v = e.currentTarget.value; setDraft(v); onChange(v.replace(',', '.')); }}
        onKeyDown={e => { if (e.key === 'ArrowUp') { e.preventDefault(); bump(1); } if (e.key === 'ArrowDown') { e.preventDefault(); bump(-1); } }} />
      {suffix && <span class="numsuf">{suffix}</span>}
      <span class="numarr" aria-hidden="true">
        <button type="button" tabIndex={-1} onClick={() => bump(1)}><i class="ph ph-caret-up"></i></button>
        <button type="button" tabIndex={-1} onClick={() => bump(-1)}><i class="ph ph-caret-down"></i></button>
      </span>
    </span>
  );
}
