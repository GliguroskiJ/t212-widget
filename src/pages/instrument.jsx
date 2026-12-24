// Instrument page.
import { useState, useEffect, useRef } from 'preact/hooks';
import { UP, DOWN, hhmm, tint } from '../shared.js';
import { t, locale } from '../i18n.js';
import { F, FillChart, RangeChips, GrowBar } from '../ui.jsx';
import { useApp, useLib, dfmt, Card, More, Kpi, Chip, Spinner, Empty, Logo, marketName, ActivityRow, Fact, PendingRow, bigNum, DateInput, isoOf, parseIso } from '../kit.jsx';
import { AlertBell, NewsToggle, WatchStar } from '../alerts.jsx';

// ── instrument detail ────────────────────────────────────────
const PRICE_RANGES = ['1D', '1W', '1M', '3M', '6M', 'YTD', '1Y', '5Y', 'MAX'];

function priceTipTime(ts, r) {
  if (r === '1D') return hhmm(ts);
  if (r === '1W') return new Date(ts).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'numeric' }) + ' ' + hhmm(ts);
  return dfmt(ts);
}

export function Instrument({ ticker, m }) {
  const { nav } = useApp();
  const d = m.d;
  const pos = d.positions.find(p => p.ticker === ticker) || null;
  const [range, setRange] = useState('1Y');
  const info = useLib('instrument', { ticker }, [ticker], ['orders', 'dividends', 'instruments']);
  const I = info.data;
  const pr = useLib('prices', { ticker, isin: (pos && pos.isin) || (I && I.isin), range, refPrice: pos && pos.price }, [ticker, range]);
  const P = pr.data;
  const ks = useLib('keyStats', { ticker }, [ticker], ['calendar']);
  const perf = useLib('performance', { ticker, isin: (pos && pos.isin) || (I && I.isin), refPrice: pos && pos.price }, [ticker]);
  const vals = P && P.pts && P.pts.length > 1 ? P.pts.map(p => p[1]) : null;
  const first = vals ? (range === '1D' && P.meta && P.meta.prevClose ? P.meta.prevClose : vals[0]) : null;
  const last = P ? P.last : null;
  const chg = vals ? last - first : 0;
  const up = chg >= 0;
  const pcur = (P && P.meta && P.meta.currency) || (I && I.currency) || (pos && pos.avgCur) || '';
  const tipFor = i => {
    const p = P.pts[i]; if (!p) return null;
    const c = p[1] - first;
    return { value: m.fmt(p[1], 2) + ' ' + pcur, time: priceTipTime(p[0], range), chg: m.fmt.signed(c, 2), pct: m.fmt.signed(first ? c / first * 100 : 0, 2), up: c >= 0 };
  };
  const rangeFor = (i, j) => {
    const a0 = P.pts[i], b0 = P.pts[j]; if (!a0 || !b0) return null;
    const c = b0[1] - a0[1];
    return { chg: m.fmt.signed(c, 2) + ' ' + pcur, pct: m.fmt.signed(a0[1] ? c / a0[1] * 100 : 0, 2), from: priceTipTime(a0[0], range), to: priceTipTime(b0[0], range), up: c >= 0 };
  };
  // average buy price as a dashed line (same scale as the chart)
  const avgLine = (w, h) => {
    if (!vals || !pos || !pos.avg || (pcur && pos.avgCur && pcur.toUpperCase() !== pos.avgCur.toUpperCase())) return null;
    const lo = Math.min(...vals), hi = Math.max(...vals), pad = 16;
    if (pos.avg < lo || pos.avg > hi || hi === lo) return null;
    const y = pad + (1 - (pos.avg - lo) / (hi - lo)) * (h - pad * 2);
    return <g><line x1="0" y1={y} x2={w} y2={y} stroke="var(--color-neutral-400)" stroke-opacity=".6" stroke-dasharray="4 4"></line>
      <text x="0" y={y - 7} style={`font:550 12px ${F};fill:var(--color-neutral-300)`}>{t('avg {p}', { p: m.fmt(pos.avg, 2) })}</text></g>;
  };
  const ext = String(ticker).startsWith('yf:');
  const name = (pos && pos.name) || (ext && P && P.meta && P.meta.name) || (I && I.name) || ticker;
  const sym = (pos && pos.sym) || (I && I.sym) || ticker;
  const fx = d.fx || 1;
  const meta = P && P.meta;
  return (
    <div class="grid">
      <section class="hero" aria-label={name}>
        <div class="hero-top">
          <Logo ticker={ticker} sym={sym} lg />
          <div style="display:flex;flex-direction:column;gap:9px;min-width:0;padding-top:4px">
            <span style={`font:600 20px/1.15 ${F};letter-spacing:-.02em;color:var(--color-neutral-100)`}>{name}</span>
            <span style={`display:flex;gap:8px;align-items:center;flex-wrap:wrap;font:500 13px/1 ${F};color:var(--color-neutral-500)`}>
              <span>{sym}</span>
              {I && I.isin && <span>{I.isin}</span>}
              {I && I.type && <Chip>{I.type}</Chip>}
              {I && I.hours && <Chip color={I.hours.open ? UP : 'var(--color-neutral-400)'} bg={I.hours.open ? tint(UP) : undefined}>
                <i class={'ph ' + (I.hours.open ? 'ph-circle' : 'ph-moon')} style="font-size:9px"></i>{I.hours.exchange} · {I.hours.open ? t('open') : t('closed')}{I.hours.next ? ' · ' + (I.hours.open ? t('closes {t}', { t: hhmm(I.hours.next) }) : t('opens {t}', { t: dfmt(I.hours.next, { weekday: 'short' }) + ' ' + hhmm(I.hours.next) })) : ''}</Chip>}
              {ext ? <>{(I && I.exchange) || (P && P.meta && P.meta.exchange) ? <Chip>{(I && I.exchange) || P.meta.exchange}</Chip> : null}
                <Chip color="var(--color-accent-300)" bg="var(--color-accent-900)"><i class="ph ph-eye" style="font-size:10px"></i>{t('Watch only — not in Trading 212')}</Chip></>
                : !I || !I.hours ? <Chip>{marketName(ticker)}</Chip> : null}
            </span>
          </div>
          <div class="hero-tools" style="gap:2px">
            {!pos && <WatchStar ticker={ticker} sym={sym} name={name} isin={(I && I.isin) || null} />}
            <AlertBell ticker={ticker} sym={sym} name={name} isin={(I && I.isin) || (pos && pos.isin)} price={last != null ? last : pos ? pos.price : null} cur={pcur} pos={pos} fmt={m.fmt} />
            <NewsToggle ticker={ticker} sym={sym} name={name} isin={(I && I.isin) || (pos && pos.isin) || null} held={!!pos} />
          </div>
        </div>
        <div class="hero-top" style="align-items:flex-end;margin-top:20px">
          <div class="hero-v" style="gap:11px">
            <span class="bigv" style="font-size:46px">{last != null ? m.fmt(last, 2) : pos ? m.fmt(pos.price, 2) : '—'}<span class="bigv-c">{pcur}</span></span>
            {vals && <div class="hero-c" style={`font-size:15px;color:${up ? UP : DOWN}`}><span>{m.fmt.signed(chg, 2)}</span><span>{m.fmt.signed(first ? chg / first * 100 : 0, 2)} %</span><small>{t(range)}</small></div>}
          </div>
          <div class="hero-tools"><RangeChips range={range} onPick={setRange} list={PRICE_RANGES} size={12} padX={10} /></div>
        </div>
        {vals ? (
          <FillChart values={vals} tipFor={tipFor} rangeFor={rangeFor} pad={16} sw={2} color={up ? UP : DOWN} gid="gIns" gop={.2} marker mr={3.2} draw={1.1} animKey={range + ticker} tail={28}
            wrapStyle="flex:none;height:clamp(200px,30vh,320px);margin:12px 0 0" grid={avgLine} />
        ) : (
          <div style="display:flex;align-items:center;justify-content:center;min-height:200px;padding-right:var(--pad)">
            {pr.loading ? <Spinner size={18} /> : <span class="muted">{t('No price history right now: Yahoo Finance doesn’t know this instrument or isn’t answering.')}</span>}
          </div>
        )}
        {vals && <div class="axis">{[0, 1, 2, 3].map(i => {
          const p = P.pts[Math.min(P.pts.length - 1, Math.round(i / 3 * (P.pts.length - 1)))];
          return <span>{range === '1D' ? hhmm(p[0]) : dfmt(p[0], range === '5Y' || range === 'MAX' ? { month: 'short', year: 'numeric' } : { day: 'numeric', month: 'short' })}</span>;
        })}</div>}
      </section>

      {pos && (
        <div class="kpis" style="grid-column:1/-1">
          <Kpi label={t('Your position')} value={m.fmt.m(pos.value, 0) + ' ' + m.cur} sub={t('{q} shares · {w} % of portfolio', { q: m.fmt.m(pos.qty, pos.qty % 1 ? 4 : 0), w: m.fmt(pos.weight, 1) })} />
          <Kpi label={t('Avg price')} value={m.fmt(pos.avg, 2) + ' ' + pos.avgCur} sub={t('now {p}', { p: m.fmt(pos.price, 2) })} />
          <Kpi label={t('Unrealised P/L')} value={m.fmt.ms(pos.pl, 0) + ' ' + m.cur} color={pos.pl >= 0 ? UP : DOWN} sub={m.fmt.signed(pos.plPct, 2) + ' %' + (pos.fxImpact ? ' · ' + t('FX {v}', { v: m.fmt.ms(pos.fxImpact, 0) }) : '')} />
          <Kpi label={t('Realised P/L')} value={I ? m.fmt.ms(I.realized * fx, 0) + ' ' + m.cur : '—'} color={I && I.realized < 0 ? DOWN : I && I.realized > 0 ? UP : undefined} sub={I ? t('fees {v}', { v: m.fmt.m(I.fees * fx, 2) }) : ''} />
          <Kpi label={t('Dividends received')} value={I ? m.fmt.m(I.dividendTotal * fx, 2) + ' ' + m.cur : '—'} sub={I ? t('{n} payments', { n: I.dividends.length }) : ''} />
        </div>
      )}
      {meta && (
        <Card title={t('Price range')} style="grid-column:span 6" right={<span class="muted">{pcur}</span>}>
          <div style="display:flex;flex-direction:column;gap:22px;padding-top:4px">
            {meta.dayLow != null && <RangeMeter label={t('Today')} lo={meta.dayLow} hi={meta.dayHigh} cur={last} fmt={m.fmt} mark={meta.open} markLabel={t('open')} />}
            {meta.low52 != null && <RangeMeter label={t('52 weeks')} lo={meta.low52} hi={meta.high52} cur={last} fmt={m.fmt} mark={pos && (!pos.avgCur || !pcur || pos.avgCur.toUpperCase() === pcur.toUpperCase()) ? pos.avg : null} markLabel={t('your avg')} delay={.15} />}
            {perf.data && perf.data.low5 != null && <RangeMeter label={t('5 years')} lo={perf.data.low5} hi={perf.data.high5} cur={last} fmt={m.fmt} delay={.3} />}
          </div>
        </Card>
      )}
      {(meta || I) && (
        <Card title={t('Key facts')} style="grid-column:span 6">
          <div class="facts two">
            <Fact label={t('Previous close')} value={meta && meta.prevClose != null ? m.fmt(meta.prevClose, 2) : '—'} />
            <Fact label={t('Open price')} value={meta && meta.open != null ? m.fmt(meta.open, 2) : '—'} />
            <Fact label={t('Volume')} value={meta && meta.volume != null ? m.fmt(meta.volume, 0) : '—'} />
            <Fact label={t('Exchange')} value={(I && I.hours && I.hours.exchange) || (meta && meta.exchange) || '—'} />
            <Fact label={t('Currency')} value={pcur || '—'} />
            <Fact label={t('Type')} value={(I && I.type) || '—'} />
            <Fact label="ISIN" value={(I && I.isin) || (pos && pos.isin) || '—'} />
            {ks.data && ks.data.marketCap != null && <Fact label={t('Market cap')} value={bigNum(ks.data.marketCap, m.fmt) + (ks.data.currency ? ' ' + ks.data.currency : '')} />}
            {ks.data && ks.data.pe != null && <Fact label={t('P/E ratio')} value={m.fmt(ks.data.pe, 1)} />}
            {ks.data && ks.data.divYield != null && <Fact label={t('Dividend yield')} value={m.fmt(ks.data.divYield * 100, 2) + ' %'} />}
            {ks.data && ks.data.eps != null && <Fact label="EPS" value={m.fmt(ks.data.eps, 2)} />}
            <Fact label={pos && pos.opened ? t('First bought') : t('Market')} value={pos && pos.opened ? dfmt(pos.opened) : marketName(ticker)} />
          </div>
        </Card>
      )}
      {perf.data && (
        <Card title={t('Price change')} style="grid-column:1/-1" right={<span class="muted">{t('without dividends')}</span>}>
          <div class="perf">
            {[['w1', t('1W')], ['m1', '1M'], ['m3', '3M'], ['m6', '6M'], ['ytd', t('YTD')], ['y1', t('1Y')], ['y3', t('3Y')], ['y5', t('5Y')]].map(([k, l], i) => {
              const v = perf.data[k];
              const max = Math.max(1, ...['w1', 'm1', 'm3', 'm6', 'ytd', 'y1', 'y3', 'y5'].map(x => Math.abs(perf.data[x] || 0)));
              return (
                <div class="perf-i" style={`animation-delay:${i * .04}s`}>
                  <span class="lbl">{l}</span>
                  <span class="num" style={`font-size:14px;color:${v == null ? 'var(--color-neutral-600)' : v >= 0 ? UP : DOWN}`}>{v == null ? '—' : m.fmt.signed(v, 2) + '%'}</span>
                  <span class="perf-bar"><GrowBar color={v >= 0 ? UP : DOWN} w={v == null ? '0%' : Math.max(3, Math.abs(v) / max * 100) + '%'} dur={1} /></span>
                </div>
              );
            })}
          </div>
        </Card>
      )}

      {I && I.pending && I.pending.length > 0 && (
        <Card title={t('Pending orders')} style="grid-column:1/-1" right={<More onClick={() => nav.go('orders')}>{t('All orders')}</More>}>{I.pending.map(o => <PendingRow o={o} fmt={m.fmt} />)}</Card>
      )}
      {!ext && <Card title={t('Your trades')} style="grid-column:span 7" right={I && I.orders.length ? <More onClick={() => nav.go('activity', 'orders|' + sym)}>{t('In Activity')}</More> : null}>
        {I && I.orders.length ? I.orders.slice(0, 40).map(x => <ActivityRow x={{ ...x, kind: 'orders' }} fmt={m.fmt} fx={fx} cur={m.cur} compact />)
          : <Empty icon="ph-swap" title={info.loading ? t('Loading…') : t('No trades in the downloaded history')} />}
      </Card>}
      {!ext && <Card title={t('Dividends')} style="grid-column:span 5" right={I && I.dividends.length ? <More onClick={() => nav.go('activity', 'dividends|' + sym)}>{t('In Activity')}</More> : null}>
        {I && I.dividends.length ? I.dividends.slice(0, 40).map(x => <ActivityRow x={{ ...x, kind: 'dividends' }} fmt={m.fmt} fx={fx} cur={m.cur} compact />)
          : <Empty icon="ph-coins" title={info.loading ? t('Loading…') : t('No dividends from this instrument yet')} />}
      </Card>}
      <NoteCard key={ticker} ticker={ticker} sym={sym} name={name} />
      <div style="grid-column:1/-1;padding:4px 8px" class="muted">{t('Prices: Yahoo Finance{s}, may be delayed.', { s: P && P.symbol ? ' (' + P.symbol + ')' : '' })}</div>
    </div>
  );
}

// low–high bar with an animated marker for the current price (and an optional second mark)
function RangeMeter({ label, lo, hi, cur, fmt, mark, markLabel, delay = 0 }) {
  const [on, setOn] = useState(false);
  useEffect(() => { const h = setTimeout(() => setOn(true), 120 + delay * 1000); return () => clearTimeout(h); }, []);
  const span = hi - lo || 1;
  const pos = v => Math.min(100, Math.max(0, ((v - lo) / span) * 100));
  const p = cur != null ? pos(cur) : 50;
  return (
    <div class="rmeter">
      <div style={`display:flex;align-items:baseline;gap:8px;margin-bottom:${mark != null && mark >= lo && mark <= hi ? 24 : 10}px`}>
        <span class="lbl">{label}</span>
        <span style="flex:1"></span>
        {cur != null && <span class="muted">{t('{p} % of range', { p: fmt(p, 0) })}</span>}
      </div>
      <div class="rtrack">
        <div class="rfill" style={`width:${on ? p : 0}%`}></div>
        {mark != null && mark >= lo && mark <= hi && <div class={'rmark' + (pos(mark) < 12 ? ' l' : pos(mark) > 88 ? ' r' : '')} style={`left:${pos(mark)}%`} title={markLabel + ' ' + fmt(mark, 2)}><span>{markLabel} {fmt(mark, 2)}</span></div>}
        <div class="rdot" style={`left:${on ? p : 0}%`}></div>
      </div>
      <div style="display:flex;justify-content:space-between;margin-top:9px;font:400 11.5px/1 var(--font);color:var(--color-neutral-400);font-variant-numeric:tabular-nums">
        <span>{fmt(lo, 2)}</span>{cur != null && <span style="color:var(--color-neutral-100);font-weight:500">{fmt(cur, 2)}</span>}<span>{fmt(hi, 2)}</span>
      </div>
    </div>
  );
}

// own note on an instrument, with an optional date to be reminded on
function NoteCard({ ticker, sym, name }) {
  const { settings, set } = useApp();
  const saved = (settings.notes || {})[ticker] || null;
  const [text, setText] = useState(saved ? saved.text : '');
  const timer = useRef(0), draft = useRef(null);
  const save = patch => {
    const cur = (settings.notes || {})[ticker] || {}, next = { text, remind: null, ...cur, ...patch, at: Date.now(), sym, name };
    const all = { ...(settings.notes || {}) };
    if (next.text.trim() || next.remind) all[ticker] = next; else delete all[ticker];
    set({ notes: all });
  };
  const flush = () => { clearTimeout(timer.current); if (draft.current != null) { const v = draft.current; draft.current = null; save({ text: v }); } };
  const latest = useRef(flush); latest.current = flush;
  useEffect(() => () => latest.current(), []);
  const type = v => { setText(v); draft.current = v; clearTimeout(timer.current); timer.current = setTimeout(() => latest.current(), 700); };
  const min = isoOf(new Date(Date.now() + 86400e3));
  return (
    <Card title={t('Your note')} style="grid-column:1/-1" right={<>
      {saved && saved.remind ? <><span class="muted">{t('reminder on {d}', { d: dfmt(saved.remind) })}</span><button type="button" class="link" onClick={() => save({ text, remind: null })}>{t('Remove')}</button></>
        : <span class="muted">{t('Remind me on')}</span>}
      <span style="width:150px"><DateInput align="right" min={min} value={saved && saved.remind ? isoOf(new Date(saved.remind)) : ''} onChange={v => { const d = parseIso(v); if (d) { d.setHours(9, 0, 0, 0); save({ text, remind: d.getTime() }); } }} /></span></>}>
      <textarea class="input note" rows={3} maxLength={4000} aria-label={t('Your note')} placeholder={t('Why you bought it, when you would sell, what to watch…')} value={text} onInput={e => type(e.currentTarget.value)} onBlur={flush}></textarea>
    </Card>
  );
}
