// Shared building blocks of the widget and the app window — one design, one source.
import { useState, useEffect, useRef, useMemo } from 'preact/hooks';
import {
  UP, DOWN, makeFmt, hhmm, OTHER, catColor
} from './shared.js';
import { t, locale } from './i18n.js';

const api = window.api;
export const F = 'var(--font)';

// ── hooks ────────────────────────────────────────────────────
export function useNow(ms = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}

// digits roll toward the new value: val += (target - val) * 0.1 per frame
export function useRolling(target, motion) {
  const [val, setVal] = useState(target);
  const cur = useRef(target);
  const raf = useRef(0);
  useEffect(() => {
    if (target == null) return;
    cancelAnimationFrame(raf.current);
    if (motion === 'off' || cur.current == null) { cur.current = target; setVal(target); return; }
    const eps = Math.max(0.004, Math.abs(target) * 3e-7);
    const k = motion === 'subtle' ? 0.2 : 0.1;
    const step = () => {
      const d = target - cur.current;
      if (Math.abs(d) < eps) { cur.current = target; setVal(target); return; }
      cur.current += d * k;
      setVal(cur.current);
      raf.current = requestAnimationFrame(step);
    };
    raf.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf.current);
  }, [target, motion]);
  return val;
}

// tick flash: 1100 ms of the tick direction's colour
export function useFlash(value, motion) {
  const [flash, setFlash] = useState(0);
  const prev = useRef(null);
  useEffect(() => {
    if (value == null) return;
    if (prev.current != null && value !== prev.current && motion !== 'off') {
      setFlash(value > prev.current ? 1 : -1);
      const t = setTimeout(() => setFlash(0), 1100);
      prev.current = value;
      return () => clearTimeout(t);
    }
    prev.current = value;
  }, [value]);
  return flash;
}

// ── small pieces ─────────────────────────────────────────────
// The app mark: rising bars with a trend line (same geometry as the app icon, scripts/make-icon.py)
export function Mark({ size = 18, muted, bar, line }) {
  const b = bar || (muted ? 'var(--color-neutral-600)' : 'var(--color-accent-400)');
  const l = line || (muted ? 'var(--color-neutral-400)' : UP);
  return (
    <svg viewBox="3 3 18 18" width={size} height={size} style="display:block;flex:none;overflow:visible" aria-hidden="true">
      <rect x="5" y="12.5" width="3" height="5.5" rx=".9" fill={b} opacity=".8"></rect>
      <rect x="10.5" y="9.5" width="3" height="8.5" rx=".9" fill={b} opacity=".8"></rect>
      <rect x="16" y="6.5" width="3" height="11.5" rx=".9" fill={b} opacity=".8"></rect>
      <path d="M4.6 13.4 L9.4 10.6 L13.4 11.9 L19.4 5.6" fill="none" stroke={l} stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"></path>
      <circle cx="19.4" cy="5.6" r="1.7" fill={muted ? 'var(--color-neutral-300)' : '#d9fff0'}></circle>
    </svg>
  );
}

export function Tile({ px = 22, muted }) {
  const r = Math.round(px * .32);
  return (
    <div style={`width:${px}px;height:${px}px;border-radius:${r}px;flex:none;display:flex;align-items:center;justify-content:center;box-sizing:border-box;` +
      (muted ? 'background:rgba(var(--ink-rgb),.06)' : 'background:var(--color-text);color:var(--wg-solid)')}>
      <Mark size={Math.round(px * 0.7)} muted={muted} bar={muted ? null : 'var(--wg-solid)'} line={muted ? null : 'var(--up-strong)'} />
    </div>
  );
}

export const Dot = ({ color }) => <span class="breathe" style={`width:5px;height:5px;border-radius:50%;flex:none;background:${color}`}></span>;

export const ClosedChip = () => (
  <span style={`display:inline-flex;align-items:center;gap:4px;padding:4px 8px;border-radius:99px;background:rgba(var(--ink-rgb),.07);font:500 11px/1 ${F};color:var(--color-neutral-400);white-space:nowrap`}>
    <i class="ph ph-moon" style="font-size:10px"></i>{t('Closed')}</span>
);

// quiet label above a value or a list
export const Eyebrow = ({ children, size = 11.5, mb = 0 }) => (
  <span style={`font:450 ${size}px/1 ${F};color:var(--color-neutral-500);${mb ? `margin-bottom:${mb}px` : ''}`}>{children}</span>
);

// The big number: whole part, quieter decimals and currency
export function BigValue({ m, size = 34, dec = true, dim }) {
  return (
    <span class="bigv" style={`font-size:${size}px;${dim ? 'opacity:.7' : ''}`}>
      <span>{m.sp.int}</span>{dec && m.sp.dec ? <span class="bigv-d">{m.fmt.dec}{m.sp.dec}</span> : null}<span class="bigv-c">{m.cur}</span>
    </span>
  );
}

// Area under a line drawn as dots that thin out towards the bottom (ordered 8×8 dither) — the app's signature
const BAYER = [0, 32, 8, 40, 2, 34, 10, 42, 48, 16, 56, 24, 50, 18, 58, 26, 12, 44, 4, 36, 14, 46, 6, 38, 60, 28, 52, 20, 62, 30, 54, 22, 3, 35, 11, 43, 1, 33, 9, 41, 51, 19, 59, 27, 49, 17, 57, 25, 15, 47, 7, 39, 13, 45, 5, 37, 63, 31, 55, 23, 61, 29, 53, 21];
export function DotField({ P, w, h, color, step = 4, strength = 1, animKey, fade }) {
  const ref = useRef(null);
  useEffect(() => {
    const cv = ref.current;
    if (!cv || !P.length || w < 2 || h < 2) return;
    const dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    const c = cv.getContext('2d');
    c.scale(dpr, dpr);
    c.fillStyle = color;
    const top = Math.min(...P.map(p => p[1])), dot = step * .42;
    let k = 0;
    for (let ix = 0, x = step / 2; x < P[P.length - 1][0]; x += step, ix++) {
      while (k < P.length - 2 && P[k + 1][0] < x) k++;
      const a = P[k], b = P[k + 1] || a, f = b[0] > a[0] ? (x - a[0]) / (b[0] - a[0]) : 0;
      const ly = a[1] + (b[1] - a[1]) * Math.min(1, Math.max(0, f));
      for (let iy = Math.ceil((ly + 2) / step), y = iy * step; y < h; y += step, iy++) {
        // density: full right under the line, nothing at the bottom; higher parts of the line reach deeper
        const d = 1 - (y - ly) / Math.max(1, h - top), e = 1 - y / h;
        const v = Math.max(0, d * d * (.25 + .75 * e)) * strength;
        if (v * 64 <= BAYER[(iy & 7) * 8 + (ix & 7)] + .5) continue;
        c.globalAlpha = Math.min(1, .22 + v * .6);
        c.fillRect(x - dot / 2, y - dot / 2, dot, dot);
      }
    }
  }, [P.map(p => p[1].toFixed(0)).join(), w, h, color, step, strength]);
  return <canvas ref={ref} key={animKey} class="dots" aria-hidden="true" style={`width:${w}px;height:${h}px;${fade ? 'animation:nfade .6s ease both' : ''}`}></canvas>;
}

export function useSize() {
  const ref = useRef(null);
  const [size, setSize] = useState(null);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => {
      const r = e.contentRect;
      setSize(p => (p && Math.abs(p.w - r.width) < 0.5 && Math.abs(p.h - r.height) < 0.5 ? p : { w: Math.round(r.width), h: Math.round(r.height) }));
    });
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
}

// A chart that fills its flex container (measured, so dots stay round)
export function FillChart(props) {
  const [ref, size] = useSize();
  return (
    <div ref={ref} style={`flex:1;min-height:40px;position:relative;${props.wrapStyle || ''}`}>
      {size && size.w > 10 && size.h > 10 && <div style="position:absolute;inset:0"><Chart {...props} w={size.w} h={size.h} style="" /></div>}
    </div>
  );
}

// Value under the pointer: crosshair, point and a small glass tooltip.
// The tooltip slides from left- to right-anchored as you move, so it never leaves the chart.
export function ChartTip({ tip, x, y, w }) {
  const frac = w ? x / w : 0.5;
  const above = y > 52;
  return (
    <div class="chart-tip" style={`position:absolute;left:${(frac * 100).toFixed(2)}%;top:${y.toFixed(1)}px;` +
      `transform:translate(${-Math.round(frac * 100)}%,${above ? 'calc(-100% - 11px)' : '11px'});` +
      `pointer-events:none;z-index:6;white-space:nowrap;padding:9px 11px 8px;border-radius:12px;` +
      `background:color-mix(in srgb,var(--menu-bg,#1b1d2c) 94%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);` +
      `box-shadow:0 6px 18px rgba(0,0,0,.3),inset 0 0 0 1px var(--menu-edge,rgba(255,255,255,.1))`}>
      <div style={`font:500 12px/1 ${F};color:var(--color-neutral-100);font-variant-numeric:tabular-nums;letter-spacing:-.01em`}>{tip.value}</div>
      <div style={`display:flex;gap:7px;margin-top:5px;font:400 10px/1 ${F};font-variant-numeric:tabular-nums`}>
        <span style="color:var(--color-neutral-500)">{tip.time}{tip.est ? ' · ' + t('est.') : ''}</span>
        <span style={`color:${tip.up ? UP : DOWN}`}>{tip.chg} · {tip.pct} %</span>
      </div>
      {tip.extra && <div style={`margin-top:5px;font:400 10px/1 ${F};color:var(--color-neutral-400);font-variant-numeric:tabular-nums`}>{tip.extra}</div>}
    </div>
  );
}

// Click-and-drag across a chart: change between the two points (like most trading apps)
export function RangeTip({ r, x1, x2, w }) {
  const mid = (x1 + x2) / 2, frac = w ? Math.min(.85, Math.max(.15, mid / w)) : .5;
  return (
    <div class="chart-tip range-tip" style={`position:absolute;left:${(frac * 100).toFixed(2)}%;top:-6px;transform:translate(-50%,-100%);pointer-events:none;z-index:7;white-space:nowrap;padding:9px 12px 8px;border-radius:12px;` +
      `background:color-mix(in srgb,var(--menu-bg,#1b1d2c) 95%,transparent);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);box-shadow:0 8px 22px rgba(0,0,0,.3),inset 0 0 0 1px var(--menu-edge,rgba(255,255,255,.1))`}>
      <div style={`display:flex;align-items:baseline;gap:8px;font:500 13px/1 ${F};font-variant-numeric:tabular-nums;color:${r.up ? UP : DOWN}`}>
        <span>{r.chg}</span><span style="font-size:11.5px">{r.pct ? r.pct + ' %' : ''}</span></div>
      {r.label && <div style={`margin-top:4px;font:400 10px/1 ${F};color:var(--color-neutral-500)`}>{r.label}</div>}
      {r.detail && <div style={`margin-top:5px;font:400 10.5px/1.3 ${F};color:var(--color-neutral-300);font-variant-numeric:tabular-nums`}>{r.detail}</div>}
      <div style={`margin-top:5px;font:400 10.5px/1 ${F};color:var(--color-neutral-400);font-variant-numeric:tabular-nums`}>{r.from} → {r.to}</div>
    </div>
  );
}

export function Chart({ values, values2, tipFor, rangeFor, w, h, pad, sw = 1.5, color, gid, gop = .24, marker, mr = 2.6, pr = 4.5, draw = 1.1, fade = 1.2, fadeDelay = .3, grid, closed, animKey, tail = 0, style = '' }) {
  const [hov, setHov] = useState(null);
  const [sel, setSel] = useState(null);       // { a, b } indexes while dragging
  // one scale for the main line and the optional dashed one (net deposits)
  const arr = values && values.length ? (values.length === 1 ? [values[0], values[0]] : values) : [0, 0];
  const all = values2 ? arr.concat(values2.filter(v => v != null && isFinite(v))) : arr;
  const mn = Math.min(...all), mx = Math.max(...all), rr = mx - mn;
  const toY = v => (rr ? pad + (1 - (v - mn) / rr) * (h - pad * 2) : h / 2);
  const pw = w - tail;                        // `tail` px stay free after the last point
  const P = arr.map((v, i) => [(i / (arr.length - 1)) * pw, toY(v)]);
  const line = P.map((q, i) => (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1)).join(' ');
  const area = line + ' L' + pw + ' ' + h + ' L0 ' + h + ' Z';
  const line2 = values2 && values2.length === arr.length
    ? values2.map((v, i) => (v == null ? '' : (i && values2[i - 1] != null ? 'L' : 'M') + P[i][0].toFixed(1) + ' ' + toY(v).toFixed(1))).join(' ') : null;
  const lp = P[P.length - 1];
  const g = typeof grid === 'function' ? grid(w, h) : grid;
  const idxAt = e => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return null;
    const fx = Math.min(1, Math.max(0, (e.clientX - r.left) / (r.width * pw / w)));
    return Math.round(fx * (P.length - 1));
  };
  const onMove = e => {
    if (!tipFor) return;
    const i = idxAt(e);
    if (i == null) return;
    if (sel) setSel(s => (s ? { ...s, b: i } : s));
    setHov(i);
  };
  const leave = () => { setHov(null); setSel(null); };
  const down = e => {
    if (!rangeFor || e.button !== 0) { leave(); return; }
    const i = idxAt(e);
    if (i == null) return;
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch {}
    setSel({ a: i, b: i });
  };
  const up = () => setSel(null);
  const ranging = sel && sel.a !== sel.b;
  const rng = ranging ? rangeFor(Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)) : null;
  const tip = !ranging && hov != null && tipFor ? tipFor(Math.min(hov, values.length - 1)) : null;
  const hp = tip ? P[Math.min(hov, P.length - 1)] : null;
  const hc = closed ? 'var(--color-neutral-300)' : color;
  const cross = hp && (
    <g style="pointer-events:none">
      <line x1={hp[0].toFixed(1)} y1="0" x2={hp[0].toFixed(1)} y2={h} stroke="rgba(var(--ink-rgb),.24)" stroke-width="1" stroke-dasharray="2 3"></line>
      <circle cx={hp[0].toFixed(1)} cy={hp[1].toFixed(1)} r={pr + 1.5} fill={hc} opacity=".22"></circle>
      <circle cx={hp[0].toFixed(1)} cy={hp[1].toFixed(1)} r={mr + 0.6} fill={hc} stroke="rgba(0,0,0,.4)" stroke-width="1"></circle>
    </g>
  );
  const xa = ranging ? P[Math.min(sel.a, sel.b)][0] : 0, xb = ranging ? P[Math.max(sel.a, sel.b)][0] : 0;
  const band = ranging && (
    <g style="pointer-events:none">
      <rect x={xa.toFixed(1)} y="0" width={(xb - xa).toFixed(1)} height={h} fill={rng && rng.up ? UP : DOWN} opacity=".1"></rect>
      {[Math.min(sel.a, sel.b), Math.max(sel.a, sel.b)].map(i => <g>
        <line x1={P[i][0].toFixed(1)} y1="0" x2={P[i][0].toFixed(1)} y2={h} stroke="rgba(var(--ink-rgb),.35)" stroke-width="1" stroke-dasharray="2 3"></line>
        <circle cx={P[i][0].toFixed(1)} cy={P[i][1].toFixed(1)} r={mr + 1} fill={rng && rng.up ? UP : DOWN} stroke="rgba(0,0,0,.45)" stroke-width="1"></circle></g>)}
    </g>
  );
  const wrap = svg => (
    <div class={rangeFor ? 'chart-sel' : ''} style={`position:relative;${tipFor ? 'cursor:crosshair' : ''};touch-action:none`}
      onPointerMove={onMove} onMouseLeave={leave} onPointerDown={down} onPointerUp={up} onPointerCancel={up}>
      <DotField P={P} w={w} h={h} color={closed ? 'rgb(140,144,155)' : color} step={w < 330 ? 3.5 : w < 700 ? 4 : 5} strength={closed ? .6 : 1} animKey={animKey} />
      {svg}
      {tip && <ChartTip tip={tip} x={hp[0]} y={hp[1]} w={w} />}
      {rng && <RangeTip r={rng} x1={xa} x2={xb} w={w} />}
    </div>
  );
  if (closed) {
    return wrap(
      <svg viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={`display:block;overflow:visible;${style}`}>
        <path d={line} fill="none" stroke="var(--color-neutral-500)" stroke-width="1.4" stroke-linecap="round" style="opacity:.4"></path>
        {line2 && <path d={line2} fill="none" stroke="var(--color-neutral-300)" stroke-width="1.3" stroke-dasharray="4 4" opacity=".7" style="pointer-events:none"></path>}
        {band}
        {cross}
      </svg>
    );
  }
  return wrap(
    <svg key={animKey} viewBox={`0 0 ${w} ${h}`} width="100%" height={h} preserveAspectRatio="none" style={`display:block;overflow:visible;${style}`}>
      <defs><linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color={color} stop-opacity={gop * .45}></stop>
        <stop offset="100%" stop-color={color} stop-opacity="0"></stop></linearGradient></defs>
      {g}
      <path d={area} fill={`url(#${gid})`} style={`animation:nfade ${fade}s ease ${fadeDelay}s both;transition:fill .7s ease`}></path>
      <path d={line} fill="none" stroke={color} stroke-width={sw} stroke-linejoin="round" stroke-linecap="round" pathLength="1" stroke-dasharray="1"
        style={`animation:ndraw ${draw}s cubic-bezier(.4,0,.2,1) both;transition:stroke .7s ease`}></path>
      {marker && <circle class="pulse-dot" cx={lp[0].toFixed(1)} cy={lp[1].toFixed(1)} r={pr} fill={color} opacity={hp ? '.2' : '.5'}></circle>}
      {marker && <circle cx={lp[0].toFixed(1)} cy={lp[1].toFixed(1)} r={mr} fill={color} opacity={hp ? '.45' : '1'}></circle>}
      {line2 && <path d={line2} fill="none" stroke="var(--color-neutral-300)" stroke-width="1.3" stroke-dasharray="4 4" opacity=".7" style="pointer-events:none;animation:nfade .6s ease both"></path>}
      {band}
      {cross}
    </svg>
  );
}

// ── period helpers ───────────────────────────────────────────
export const PERIOD_WORD = { '1D': 'today', '1W': 'past week', '1M': 'past month', '6M': 'past 6 months', 'YTD': 'this year', '1Y': 'past year', 'ALL': 'all time' };
export const dm = ts => new Date(ts).toLocaleDateString(locale(), { day: 'numeric', month: 'numeric' });

// "today" / "past week" … or "since 22. 9." while the history doesn't reach that far back yet
export function periodLabel(per) {
  if (per.partial && per.from) return t('since {d}', { d: dm(per.from) });
  return t(PERIOD_WORD[per.range] || 'today');
}

export function tipTime(ts, range) {
  const d = new Date(ts);
  if (range === '1D') return hhmm(ts);
  if (range === '1W') return d.toLocaleDateString(locale(), { weekday: 'short' }) + ' ' + hhmm(ts);
  if (range === '1M') return dm(ts) + ' ' + hhmm(ts);
  return d.toLocaleDateString(locale(), { day: 'numeric', month: 'numeric', year: 'numeric' });
}

// Tooltip data for chart point i: value then, and the change since the start of the range
// (measured on P/L like the pill, so the last point matches it exactly)
export function chartTip(d, per, fmt, i) {
  const s = d.series;
  if (!s || !s[i]) return null;
  const [ts, v, pl, est] = s[i];
  const chg = pl != null && per.basePl != null ? pl - per.basePl : v - s[0][1];
  const base = v - chg;
  return {
    value: fmt.m(v, 2) + ' ' + d.currency,
    time: tipTime(ts, per.range),
    chg: fmt.ms(chg, 0),
    pct: fmt.signed(base ? (chg / base) * 100 : 0, 2),
    up: chg >= 0,
    est: !!est
  };
}

// change between two chart points (drag on the chart) — on P/L, so deposits in between don't count
export function chartRange(d, per, fmt, i, j) {
  const s = d.series;
  if (!s || !s[i] || !s[j]) return null;
  const [ta, va, pa] = s[i], [tb, vb, pb] = s[j];
  const onPl = pa != null && pb != null;
  const chg = onPl ? pb - pa : vb - va;
  const dv = vb - va, dep = dv - chg;
  // % of the money that was at work: value at the start plus what was deposited during the period
  const base = va + Math.max(0, dep);
  return {
    chg: fmt.ms(chg, 0) + ' ' + d.currency,
    pct: fmt.signed(base ? (chg / base) * 100 : 0, 2),
    label: onPl ? t('gain / loss in this period') : '',
    // the value line can rise while the gain is negative — say why
    detail: onPl && Math.abs(dep) >= 1 ? t('value {v} · deposits/withdrawals {d}', { v: fmt.ms(dv, 0), d: fmt.ms(dep, 0) }) : '',
    from: tipTime(ta, per.range), to: tipTime(tb, per.range), up: chg >= 0
  };
}

export function spanStr(series, range) {
  if (!series || series.length < 2) return '';
  const a = series[0][0], b = series[series.length - 1][0];
  const f = range === '1D' ? hhmm
    : range === '1W' || range === '1M' || range === '6M' || range === 'YTD' ? dm
      : ts => new Date(ts).toLocaleDateString(locale(), { month: 'numeric', year: '2-digit' });
  return `${f(a)} – ${f(b)}`;
}

// one choice out of a few: arrows move the selection like in native segmented controls
export function rovingKeys(e) {
  const d = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
  if (!d) return;
  const all = [...e.currentTarget.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement);
  if (i < 0) return;
  e.preventDefault();
  const n = all[(i + d + all.length) % all.length];
  n.focus(); n.click();
}
export function RangeChips({ range, onPick, list, size = 11, padX = 8 }) {
  return (
    <div class="chips ia nodrag" role="radiogroup" aria-label={t('Period')} onKeyDown={rovingKeys}>
      {list.map(r => (
        <button type="button" role="radio" aria-checked={r === range} tabIndex={r === range ? 0 : -1} class={'chip' + (r === range ? ' on' : '')}
          onClick={() => onPick(r)} style={`font-size:${size}px;padding:0 ${padX}px`}>{t(r)}</button>
      ))}
    </div>
  );
}

export function Btn({ kind = 'primary', onClick, children, style = '', disabled }) {
  return <button type="button" class={`btn btn-${kind} ia`} disabled={disabled} onClick={onClick} style={`font-size:13px;padding:6px 12px;${style}`}>{children}</button>;
}

// ── view model ───────────────────────────────────────────────
export function useModel(st, settings) {
  const d = st && st.data;
  const motion = settings.motion;
  const val = useRolling(d ? d.value : null, motion);
  const flash = useFlash(d ? d.value : null, motion);
  const fmt = useMemo(() => makeFmt(settings.numberFormat, settings.privacy), [settings.numberFormat, settings.privacy]);
  if (!d) return { fmt, d: null };
  // change over the selected range (1D = today); older builds of main only sent dayAbs
  const per = d.period || { range: '1D', abs: d.dayAbs, pct: d.dayPct, basePl: null, from: null, partial: false };
  const roll = (val ?? d.value) - d.value;
  const chgAbs = per.abs + roll;
  const prev = d.value - per.abs;
  const chgPct = per.range === 'ALL' ? per.pct : prev ? (chgAbs / prev) * 100 : 0;
  const chgLabel = periodLabel(per);
  const trend = chgAbs >= 0 ? UP : DOWN;
  const flashC = flash > 0 ? UP : flash < 0 ? DOWN : trend;
  const cur = d.currency;
  const sp = fmt.split(val ?? d.value);
  const values = (d.series && d.series.length ? d.series.map(p => p[1]) : [d.value, d.value]);
  const maxW = Math.max(1, ...d.positions.map(p => p.weight));
  const positions = d.positions.map((p, i) => ({
    ...p,
    color: p.plPct >= 0 ? UP : DOWN,
    pctStr: fmt.signed(p.plPct, 2),
    valStr: fmt.m(p.value, 0),
    allocStr: fmt(p.weight, 1),
    barW: (p.weight / maxW) * 88 + '%'
  }));
  // allocation: five biggest + "Other"
  let slices = positions.map(p => ({ sym: p.sym, weight: p.weight }));
  if (slices.length > 6) {
    const rest = slices.slice(5).reduce((a, p) => a + p.weight, 0);
    slices = slices.slice(0, 5).concat([{ sym: t('Other'), weight: rest, other: true }]);
  }
  const maxS = Math.max(1, ...slices.map(s => s.weight));
  slices = slices.map((s, i) => ({ ...s, color: s.other ? OTHER : catColor(i), allocStr: fmt(s.weight, 1), barW: (s.weight / maxS) * 88 + '%' }));
  return {
    d, fmt, cur, val, sp, values, positions, slices,
    trend, flashC,
    per, chgAbs, chgPct, chgLabel,
    chgPctStr: fmt.signed(chgPct, 2),
    chgAbsStr: fmt.ms(chgAbs, 0) + ' ' + cur,
    chgIcon: chgPct >= 0 ? 'ph ph-trend-up' : 'ph ph-trend-down',
    tipFor: i => chartTip(d, per, fmt, i),
    rangeFor: (i, j) => chartRange(d, per, fmt, i, j),
    cashStr: fmt.m(d.cash, 0),
    divStr: d.dividendsYTD == null ? '—' : fmt.m(d.dividendsYTD, 0) + ' ' + cur,
    divFull: d.dividendsYTD == null ? '—' : fmt.m(d.dividendsYTD, 0) + ' ' + cur,
    divTitle: st.divError ? `Dividends: ${st.divError.message}` : '',
    allTimeStr: fmt.ms(d.allTimePL, 0),
    allTimePctStr: fmt.signed(d.allTimePct, 2),
    allTimeColor: d.allTimePL >= 0 ? UP : DOWN
  };
}

export const Stat = ({ label, value, color, title }) => (
  <div style="display:flex;flex-direction:column;gap:3px;min-width:0" title={title || ''}>
    <span style={`font:450 11px/1 ${F};color:var(--color-neutral-500);white-space:nowrap`}>{label}</span>
    <span style={`font:550 13px/1.1 ${F};color:${color || 'var(--color-neutral-300)'};font-variant-numeric:tabular-nums;white-space:nowrap`}>{value}</span>
  </div>
);

// bars grow from 0 to their width on mount
export function GrowBar({ color, w, dur = 1.2 }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 60); return () => clearTimeout(t); }, []);
  return <div style={`height:100%;background:${color};width:${on ? w : '0%'};transition:width ${dur}s cubic-bezier(.3,1,.3,1)`}></div>;
}

// labels fit the time really covered: a new account has only days of history behind "1Y"
export function axisLabels(series, range) {
  if (!series || series.length < 2) return ['', '', '', t('now')];
  const t0 = series[0][0], t1 = series[series.length - 1][0];
  const days = (t1 - t0) / 86400e3;
  const f = t => {
    const d = new Date(t);
    if (range === '1D' || days < 1.5) return hhmm(t);
    if (range === '1W' || days < 6) return d.toLocaleDateString(locale(), { weekday: 'short' });
    if (range === '1M' || range === '6M' || range === 'YTD' || days < 100) return d.toLocaleDateString(locale(), { day: 'numeric', month: 'short' });
    return d.toLocaleDateString(locale(), { month: 'short', year: '2-digit' });
  };
  return [f(t0), f(t0 + (t1 - t0) / 3), f(t0 + (2 * (t1 - t0)) / 3), t('now')];
}

export const Mini = ({ label, value, color }) => (
  <div style="display:flex;flex-direction:column;gap:4px">
    <span style={`font:450 10.5px/1 ${F};color:var(--color-neutral-500)`}>{label}</span>
    <span style={`font:500 12px/1 ${F};color:${color || 'var(--color-neutral-300)'};font-variant-numeric:tabular-nums`}>{value}</span>
  </div>
);

export function Alloc({ m, label }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const t = setTimeout(() => setOn(true), 260); return () => clearTimeout(t); }, []);
  const C = 2 * Math.PI * 54;
  let cum = 0;
  const arcs = m.slices.map(s => {
    const len = on ? (s.weight / 100) * C * 0.985 : 0;
    const off = -(cum / 100) * C;
    cum += s.weight;
    return { color: s.color, dash: len.toFixed(1) + ' ' + C.toFixed(1), offset: off.toFixed(1) };
  });
  return (
    <div key="alloc" style="position:relative;flex:1;min-height:0;display:grid;grid-template-columns:200px 1fr;gap:24px;align-items:center;animation:nfade .4s ease both">
      <div style="position:relative;display:flex;align-items:center;justify-content:center">
        <svg viewBox="0 0 140 140" width="188" height="188" style="display:block;transform:rotate(-90deg)">
          <circle cx="70" cy="70" r="54" fill="none" stroke="rgba(var(--ink-rgb),.07)" stroke-width="13"></circle>
          {arcs.map(a => <circle cx="70" cy="70" r="54" fill="none" stroke={a.color} stroke-width="13" stroke-dasharray={a.dash} stroke-dashoffset={a.offset} style="transition:stroke-dasharray 1.2s cubic-bezier(.3,1,.3,1)"></circle>)}
        </svg>
        <div style="position:absolute;display:flex;flex-direction:column;align-items:center;gap:3px">
          <span style={`font:450 11px/1 ${F};color:var(--color-neutral-500)`}>{label || t('Invested')}</span>
          <span style={`font:600 18px/1.1 ${F};letter-spacing:-.02em;color:var(--color-neutral-100);font-variant-numeric:tabular-nums`}>{m.fmt.m(m.d.invested, 0)}</span>
        </div>
      </div>
      <div style="display:flex;flex-direction:column;gap:9px">
        {m.slices.map(s => (
          <div style="display:flex;align-items:center;gap:10px">
            <span style={`width:9px;height:9px;border-radius:3px;flex:none;background:${s.color}`}></span>
            <span style={`width:84px;flex:none;font:550 12.5px/1.2 ${F};color:var(--color-neutral-100);overflow:hidden;text-overflow:ellipsis;white-space:nowrap`}>{s.sym}</span>
            <div style="flex:1;height:5px;border-radius:3px;background:rgba(var(--ink-rgb),.06);overflow:hidden"><GrowBar color={s.color} w={s.barW} /></div>
            <span style={`width:46px;text-align:right;font:400 11px/1 ${F};color:var(--color-neutral-400);font-variant-numeric:tabular-nums`}>{s.allocStr} %</span>
          </div>
        ))}
        {!m.slices.length && <span style={`font:400 12px/1.5 ${F};color:var(--color-neutral-500)`}>{t('Nothing invested yet.')}</span>}
      </div>
    </div>
  );
}

export function errorCopy(err) {
  const k = err ? err.kind : 'network';
  const code = err && err.code ? err.code : '';
  const label = { 401: '401 Unauthorized', 403: '403 Forbidden', 429: '429 Too Many Requests' }[code] || (code ? `${code} error` : 'no response');
  return {
    title: t({ auth: 'API key expired or revoked', forbidden: 'Missing API permission', rate: 'Rate limited', server: 'Trading 212 is unavailable', network: 'Can\u2019t reach Trading 212' }[k] || 'Sync failed'),
    network: k === 'network',
    code: label,
    hint: k === 'forbidden' ? t('The API key is missing the \u201c{p}\u201d permission \u2014 create a new key with Account data, Portfolio and History \u2013 Dividends.', { p: (err && err.scope) || 'Account data' }) : ''
  };
}

export function Connect({ st, settings }) {
  const [key, setKey] = useState('');
  const [secret, setSecret] = useState('');
  const [show, setShow] = useState(false);
  const [env, setEnv] = useState(settings.env || 'live');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const go = async () => {
    setErr(''); setBusy(true);
    const r = await api.connect({ env, key, secret });
    setBusy(false);
    if (!r.ok) setErr(r.message || t('Could not connect.'));
  };
  return (
    <div class="wsize connect">
      <div style="display:flex;align-items:center;gap:12px">
        <Tile px={28} />
        <h2>{t('Connect your account')}</h2>
        <span style="flex:1"></span>
        <div class="chips ia" role="radiogroup" aria-label={t('Environment')} onKeyDown={rovingKeys}>
          {['live', 'demo'].map(e => (
            <button type="button" role="radio" aria-checked={env === e} tabIndex={env === e ? 0 : -1} class={'chip seg' + (env === e ? ' on' : '')} style="font-size:12px;height:26px" onClick={() => setEnv(e)}>{e === 'live' ? t('Live') : t('Practice')}</button>
          ))}
        </div>
      </div>
      <p>
        {t('Trading 212 → Settings → API (Beta) → Generate API key. Tick')} <b>Account data</b>, <b>Portfolio</b> {t('and')} <b>History – Dividends</b> {t('— nothing else is needed.')} {st.encrypted ? (st.platform === 'darwin' ? t('Encrypted in the macOS Keychain.') : t('Encrypted on this PC with Windows DPAPI.')) : t('Stored locally on this PC.')}</p>
      <form class="ia" onSubmit={e => { e.preventDefault(); go(); }}>
        <label><span class="lbl">{t('API key')}</span>
          <input class="input mono" type="text" value={key} spellcheck={false} autoFocus placeholder={t('Paste API key')} onInput={e => setKey(e.currentTarget.value)} /></label>
        <label><span class="lbl">{t('Secret key')}</span>
          <span style="position:relative;display:flex;align-items:center">
            <input class="input mono" type={show ? 'text' : 'password'} value={secret} spellcheck={false} placeholder={t('Paste secret')} onInput={e => setSecret(e.currentTarget.value)} style="padding-right:36px" />
            <button type="button" class="tb" aria-label={t('Show the secret key')} aria-pressed={show} onClick={() => setShow(s => !s)} style="position:absolute;right:5px"><i class={'ph ' + (show ? 'ph-eye-slash' : 'ph-eye')}></i></button>
          </span></label>
        <div class="connect-go">
          <button type="submit" class="btn btn-primary" disabled={busy || !key.trim() || !secret.trim()} style="font-size:13.5px">{t('Connect')}</button>
          {busy ? <span class="wfoot" role="status" style="display:flex;gap:9px;align-items:center;font-size:12.5px"><i class="ph ph-arrow-clockwise spin" style="font-size:15px"></i>{t('Verifying key pair · fetching account currency')}</span>
            : err ? <span role="alert" style={`display:flex;gap:7px;align-items:center;font:500 12.5px/1.35 ${F};color:${DOWN};min-width:0`}><i class="ph ph-warning-circle" style="font-size:16px;flex:none"></i>{err}</span>
              : <span class="wfoot" style="font-size:12.5px">{t('The app only reads, it can’t place orders.')}</span>}
          <span style="flex:1"></span>
          <button type="button" class="btn btn-ghost" style="font-size:12.5px" onClick={() => api.openSettings()}>{t('More settings')}</button>
        </div>
      </form>
    </div>
  );
}
