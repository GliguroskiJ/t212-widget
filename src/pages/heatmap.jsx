// Heatmap page.
import { useState, useEffect, useRef, useMemo } from 'preact/hooks';
import { UP, DOWN, hhmm } from '../shared.js';
import { t } from '../i18n.js';
import { layoutHeatmap, heatColor, tileText, HEAT_STEPS } from '../treemap.js';
import { api, useApp, useLib, dtfmt, Spinner, Empty, useNav, bigNum } from '../kit.jsx';

// ── index heatmaps (finviz-style): size = market cap, colour = today's change, sector → industry ──
// S&P 500, Nasdaq-100, Dow, DAX, EURO STOXX 50, FTSE 100 and the user's own portfolio (size = position value)
const HEATMAPS = () => [['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['dji', 'Dow Jones'], ['dax', 'DAX 40'], ['sx5e', 'EURO STOXX 50'], ['ftse', 'FTSE 100'], ['portfolio', t('My portfolio')]];

const heatName = id => (HEATMAPS().find(h => h[0] === id) || HEATMAPS()[0])[1];

const usSym = tk => { const r = /^(.+?)_US_EQ$/.exec(tk || ''); return r ? r[1].replace(/[._]/g, '-').toUpperCase() : null; };

const capWeighted = list => { let c = 0, w = 0; for (const x of list) if (x.cap > 0 && x.chg != null) { c += x.cap * x.chg; w += x.cap; } return w ? c / w : null; };

const pctTxt = (v, fmt) => (v == null ? '—' : fmt.signed(v, 2) + ' %');

// Yahoo quotes London prices in pence ("GBp"), market caps in pounds
const capCur = c => (c === 'GBp' || c === 'GBX' ? 'GBP' : c === 'ILA' ? 'ILS' : c || 'USD');

function HeatTip({ hov, tree, held, fmt, box, mine, one, cur }) {
  const x = hov.item;
  const peers = (tree.byInd[x.sec + '|' + x.ind] || []).slice(0, 10);
  if (!peers.includes(x)) peers.push(x);
  const h = !mine && held(x);
  const W = 300, H = 132 + (peers.length > 1 ? 26 + peers.length * 21 : 0) + (h ? 22 : 0);
  let left = hov.mx + 16, top = hov.my + 16;
  if (left + W > box[0] - 4) left = Math.max(4, hov.mx - W - 16);
  if (top + H > box[1] - 4) top = Math.max(4, box[1] - H - 4);
  const n = (tree.byInd[x.sec + '|' + x.ind] || []).length;
  return (
    <div class="hm-tip" style={`left:${left}px;top:${top}px;width:${W}px`}>
      <div class="hm-tip-h">{t(x.sec)}{!one && x.ind !== x.sec && <><i class="ph ph-caret-right"></i>{t(x.ind)}</>}</div>
      <div class="hm-tip-main" style={`--hc:${heatColor(x.chg)}`}>
        <span style="display:flex;flex-direction:column;gap:5px;min-width:0;flex:1">
          <span class="hm-tip-sym">{x.s}{x.y && x.y !== x.s && x.y.replace(/-/g, '.') !== x.s && <span class="hm-tip-y">{x.y}</span>}</span>
          <span class="t2" style="white-space:normal;line-height:1.3">{x.n}</span>
        </span>
        <span style="display:flex;flex-direction:column;align-items:flex-end;gap:5px">
          <span class="hm-tip-chg">{pctTxt(x.chg, fmt)}</span>
          <span class="num" style="font-size:12px">{x.px != null ? fmt(x.px, 2) + ' ' + (x.cur || 'USD') : '—'}</span>
        </span>
      </div>
      <div class="hm-tip-facts">
        <span>{mine ? t('Position value') : t('Market cap')}</span><b>{x.cap ? bigNum(x.cap, fmt) + ' ' + (mine ? cur || '' : capCur(x.cur)) : '—'}</b>
        <span>{mine ? t('Portfolio weight') : t('Index weight')}</span><b>{x.cap && tree.total ? fmt(x.cap / tree.total * 100, 2) + ' %' : '—'}</b>
      </div>
      {h && <div class="hm-tip-held"><i class="ph ph-briefcase"></i>{t('In your portfolio')}</div>}
      {peers.length > 1 && <>
        <div class="hm-tip-sub">{mine ? t('{ind} · {n} positions', { ind: t(x.ind), n }) : t('{ind} · {n} companies', { ind: t(x.ind), n })}</div>
        {peers.map(p => (
          <div class={'hm-peer' + (p === x ? ' on' : '')}>
            <span class="hm-peer-sym">{p.s}</span>
            <span class="hm-peer-name">{p.n}</span>
            <span class="hm-peer-chg" style={`background:${heatColor(p.chg)}`}>{pctTxt(p.chg, fmt)}</span>
          </div>
        ))}
      </>}
    </div>
  );
}

// the index picker on top of the page
function HeatTabs({ index, pick }) {
  return (
    <div class="hm-tabs" role="tablist">
      {HEATMAPS().map(([id, name]) => (
        <button role="tab" aria-selected={id === index} class={'hm-tab' + (id === index ? ' on' : '') + (id === 'portfolio' ? ' mine' : '')} onClick={() => pick(id)}>
          {id === 'portfolio' && <i class="ph ph-briefcase"></i>}{name}
        </button>
      ))}
    </div>
  );
}

export function HeatmapPage({ m, arg }) {
  const { settings, set } = useApp();
  const ids = HEATMAPS().map(h => h[0]);
  const [index, setIndex] = useState(() => (ids.includes(arg) ? arg : ids.includes(settings.heatmapIndex) ? settings.heatmapIndex : 'sp500'));
  const res = useLib('heatmap', { index }, [index], ['heatmap']);
  const [busy, setBusy] = useState(false);
  const [sector, setSector] = useState(null);
  const [showHeld, setShowHeld] = useState(true);
  const [hov, setHov] = useState(null);
  const [box, setBox] = useState([0, 0]);
  const ref = useRef(null);
  const fmt = m.fmt;
  // the last answer can still be the previous index while the new one loads
  const d = res.data && (res.data.index || 'sp500') === index ? res.data : null;
  const mine = index === 'portfolio';
  const name = heatName(index);
  const one = !!(d && d.levels === 1);
  const pick = id => { if (id === index) return; setIndex(id); setSector(null); setHov(null); set({ heatmapIndex: id }); };

  // refresh while the page is open (main serves cached quotes for a few minutes)
  useEffect(() => {
    const h = setInterval(() => { if (!document.hidden) res.reload(); }, 60e3);
    return () => clearInterval(h);
  }, [index]);
  useEffect(() => {
    const k = e => { if (e.key === 'Escape') setSector(null); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  // the map fills whatever room the window gives it
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => { const r = e.contentRect; setBox(b => (b[0] === Math.floor(r.width) && b[1] === Math.floor(r.height) ? b : [Math.floor(r.width), Math.floor(r.height)])); });
    ro.observe(el);
    return () => ro.disconnect();
  }, [!!(d && d.items.length)]);

  const positions = (m.d && m.d.positions) || [];
  const heldKey = positions.map(p => p.ticker).join();
  const held = useMemo(() => {
    const tk = new Set(positions.map(p => p.ticker)), ys = new Set(positions.map(p => usSym(p.ticker)).filter(Boolean));
    return x => (x.tk && tk.has(x.tk)) || ys.has(x.y);
  }, [heldKey]);

  // sector → industry → stock, biggest first
  const tree = useMemo(() => {
    const items = ((d && d.items) || []).filter(x => x.cap > 0);
    const secs = {}, byInd = {};
    for (const x of items) {
      const s = secs[x.sec] || (secs[x.sec] = { key: x.sec, name: x.sec, inds: {}, list: [] });
      s.list.push(x);
      const i = s.inds[x.ind] || (s.inds[x.ind] = { key: x.sec + '|' + x.ind, name: t(x.ind), children: [] });
      i.children.push({ key: x.y + '|' + (x.tk || ''), value: x.cap, x });
      (byInd[x.sec + '|' + x.ind] || (byInd[x.sec + '|' + x.ind] = [])).push(x);
    }
    for (const k in byInd) byInd[k].sort((a, b) => b.cap - a.cap);
    const sectors = Object.values(secs).map(s => ({ key: s.key, name: s.name, list: s.list, children: Object.values(s.inds), cap: s.list.reduce((a, x) => a + x.cap, 0), chg: capWeighted(s.list) }))
      .sort((a, b) => b.cap - a.cap);
    return { sectors, byInd, items, total: items.reduce((a, x) => a + x.cap, 0), missing: ((d && d.items) || []).length - items.length };
  }, [d]);
  const shown = sector ? tree.sectors.filter(s => s.key === sector) : tree.sectors;
  // one-level indices (Dow, DAX, EURO STOXX: the article only has a sector) draw no industry bars
  const lopt = sector ? { sectorHead: 0, industryHead: one ? 0 : 16, industryGap: 3 } : one ? { industryHead: 0 } : {};
  const L = useMemo(() => layoutHeatmap(shown, box[0], box[1], lopt), [tree, sector, one, box[0], box[1]]);
  const secInfo = Object.fromEntries(tree.sectors.map(s => [s.key, s]));

  const refresh = async () => { setBusy(true); await api.lib('heatmapRefresh', { index }); setBusy(false); res.reload(); };
  const tileAt = e => { const el = e.target.closest && e.target.closest('[data-i]'); return el ? L.tiles[Number(el.dataset.i)] : null; };
  const onMove = e => {
    const tl = tileAt(e);
    if (!tl) { if (hov) setHov(null); return; }
    const r = ref.current.getBoundingClientRect();
    setHov({ tile: tl, item: tl.item.x, mx: e.clientX - r.left, my: e.clientY - r.top });
  };
  const nav = useNav();
  const open = x => nav.go('instrument', x.tk || 'yf:' + x.y);

  // tiles only re-render when the layout or holdings change (hover is an overlay)
  const tiles = useMemo(() => L.tiles.map((tl, i) => {
    const x = tl.item.x, tx = tileText(tl.w, tl.h, x.s), out = !mine && showHeld && held(x);
    return (
      <div class={'hm-t' + (out ? ' held' : '')} data-i={i} style={`left:${tl.x}px;top:${tl.y}px;width:${tl.w}px;height:${tl.h}px;background:${heatColor(x.chg)}`}>
        {tx.ticker && <span class="hm-s" style={`font-size:${tx.fs}px`}>{x.s}</span>}
        {tx.pct && <span class="hm-p" style={`font-size:${tx.fs2}px`}>{pctTxt(x.chg, fmt)}</span>}
      </div>
    );
  }), [L, showHeld, held, fmt, mine]);

  const all = tree.items;
  const up = all.filter(x => x.chg > 0).length, down = all.filter(x => x.chg < 0).length;
  const idx = capWeighted(sector ? (secInfo[sector] || { list: [] }).list : all);
  const nHeld = mine ? 0 : all.filter(held).length;
  const err = d && d.problem;
  const closed = d && d.marketState && d.marketState !== 'REGULAR';
  // non-US indices: caps are in the index's own currency
  const curs = [...new Set(all.map(x => capCur(x.cur)))];

  const head = <HeatTabs index={index} pick={pick} />;
  if (!d || !d.items.length) {
    const loading = res.loading || busy || (d && d.refreshing) || (res.data && !d && !res.err);
    return (
      <div class="hm-page">
        <section class="card hm-card">
          {head}
          <div class="hm-empty">
            {mine && d && !loading
              ? <Empty icon="ph-briefcase" title={t('No positions yet')} text={t('Your holdings appear here once the account has some.')} />
              : loading
                ? <Empty icon="ph-grid-four" title={t('Loading {x}…', { x: name })} text={mine ? t('Looking up sectors of your holdings — the first time takes a few seconds.') : t('The first download of the whole index takes a few seconds.')}><Spinner size={18} /></Empty>
                : <Empty icon="ph-warning-circle" title={t('The {x} map could not be loaded', { x: name })} text={(err && err.message) || (res.err && res.err.message) || t('Check your internet connection.')}>
                    <button class="btn btn-primary" style="font-size:12.5px;margin-top:6px" onClick={refresh}>{t('Retry')}</button>
                  </Empty>}
          </div>
        </section>
      </div>
    );
  }

  return (
    <div class="hm-page">
      <section class="card hm-card">
        {head}
        <div class="hm-bar">
          {sector
            ? <button class="btn btn-secondary hm-back" onClick={() => setSector(null)}><i class="ph ph-arrow-left"></i>{t('All sectors')}</button>
            : <span class="hm-title">{name}</span>}
          {sector && <span class="hm-title">{t(sector)}</span>}
          <span class="hm-idx" style={`color:${idx == null ? 'var(--color-neutral-400)' : idx >= 0 ? UP : DOWN}`}
            title={mine ? t('Change weighted by position value') : t('{x} change weighted by market cap', { x: name })}>{pctTxt(idx, fmt)}</span>
          {!sector && <span class="muted hm-breadth"><span style={`color:${UP}`}>▲ {up}</span><span style={`color:${DOWN}`}>▼ {down}</span></span>}
          {closed && <span class="muted">{t('Market closed · last session')}</span>}
          <span style="flex:1"></span>
          {tree.sectors.length > 1 && <select class="input hm-sel" value={sector || ''} onChange={e => setSector(e.currentTarget.value || null)}>
            <option value="">{t('All sectors')}</option>
            {tree.sectors.map(s => <option value={s.key}>{t(s.key)}</option>)}
          </select>}
          {!mine && <button class={'nchip hm-hold' + (showHeld ? ' on' : '')} title={t('Outline the stocks you hold')} onClick={() => setShowHeld(v => !v)}>
            <i class="ph ph-briefcase"></i>{t('Your holdings')}{nHeld ? <span class="hm-n">{nHeld}</span> : null}
          </button>}
          <span class="muted hm-upd" title={d.listAt ? t('Constituents from Wikipedia, {d}', { d: dtfmt(d.listAt) }) : ''}>{d.at ? t('updated {t}', { t: hhmm(d.at) }) : ''}</span>
          <button class="tb" title={t('Refresh now')} disabled={busy} onClick={refresh}>{busy || d.refreshing ? <Spinner size={12} /> : <i class="ph ph-arrow-clockwise"></i>}</button>
        </div>
        {err && <div class="hm-err"><i class="ph ph-warning-circle"></i>{err.partial ? t('Some quotes are missing: {e}', { e: err.message }) : t('Showing the last data — {e}', { e: err.message })}</div>}
        <div class="hm-map" ref={ref} onMouseMove={onMove} onMouseLeave={() => setHov(null)} onClick={e => { const tl = tileAt(e); if (tl) open(tl.item.x); }}>
          {L.sectors.map(s => s.head > 0 && (
            <div class="hm-sec" style={`left:${s.x}px;top:${s.y}px;width:${s.w}px;height:${s.head}px`} title={sector ? t('Back to all sectors') : t('Zoom into {s}', { s: t(s.key) })}
              onClick={e => { e.stopPropagation(); setSector(sector ? null : s.key); }}>
              <span class="hm-sec-n">{t(s.name)}</span>
              {s.w > 150 && secInfo[s.key] && secInfo[s.key].chg != null && <span class="hm-sec-c" style={`color:${secInfo[s.key].chg >= 0 ? UP : DOWN}`}>{fmt.signed(secInfo[s.key].chg, 2)} %</span>}
              <i class={'ph ' + (sector ? 'ph-arrows-in-simple' : 'ph-magnifying-glass-plus')}></i>
            </div>
          ))}
          {L.industries.map(i => i.head > 0 && <div class="hm-ind" style={`left:${i.x}px;top:${i.y}px;width:${i.w}px;height:${i.head}px`}>{i.name}</div>)}
          {tiles}
          {hov && <div class="hm-hover" style={`left:${hov.tile.x}px;top:${hov.tile.y}px;width:${hov.tile.w}px;height:${hov.tile.h}px`}></div>}
          {hov && <HeatTip hov={hov} tree={tree} held={held} fmt={fmt} box={box} mine={mine} one={one} cur={d.currency} />}
        </div>
        <div class="hm-foot">
          <span class="hm-legend">
            {HEAT_STEPS.map(v => <span style={`background:${heatColor(v)}`}>{v > 0 ? '+' : v < 0 ? '−' : ''}{Math.abs(v)} %</span>)}
          </span>
          <span class="muted">{mine ? t('Size = position value · colour = today’s change') : t('Size = market cap · colour = today’s change')}
            {!mine && curs.length === 1 && curs[0] !== 'USD' ? ' · ' + t('caps in {c}', { c: curs[0] }) : ''}
            {tree.missing > 0 ? ' · ' + t('{n} without data', { n: tree.missing }) : ''}</span>
          <span style="flex:1"></span>
          <span class="muted">{mine ? t('Source: Yahoo Finance') : t('Sources: Wikipedia, Yahoo Finance')}</span>
        </div>
      </section>
    </div>
  );
}
