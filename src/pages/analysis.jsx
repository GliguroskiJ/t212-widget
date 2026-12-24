// Analysis: return against an index, what the portfolio consists of, expected dividends, rebalancing.
import { useState } from 'preact/hooks';
import { UP, DOWN, tint } from '../shared.js';
import { t, locale } from '../i18n.js';
import { F as FONT, FillChart, RangeChips, axisLabels } from '../ui.jsx';
import { Seg } from '../settings-tabs.jsx';
import { useApp, useLib, press, Card, Kpi, Chip, Spinner, Empty, Bars, SymCell, Logo, NumberInput, dfmt, CAT, api, toast } from '../kit.jsx';
import { performancePicture } from '../picture.js';
import { rebalance, cashToTarget } from '../rebalance.js';

const TABS = () => [['performance', t('Performance')], ['exposure', t('Composition')], ['dividends', t('Dividend forecast')], ['rebalance', t('Rebalancing')]];
const BENCH = () => [['world', 'MSCI World'], ['all', 'FTSE All-World'], ['sp500', 'S&P 500'], ['ndx', 'Nasdaq-100'], ['stoxx', 'EURO STOXX 50']];
const RANGES = ['1M', '6M', 'YTD', '1Y', 'ALL'];
const sign = v => (v >= 0 ? UP : DOWN);
const Loading = () => <div style="display:flex;justify-content:center;padding:70px"><Spinner size={20} /></div>;
const Note = ({ children }) => <p class="warnline" style="margin:0"><i class="ph ph-info"></i><span>{children}</span></p>;

export function AnalysisPage({ m, tab }) {
  const { nav } = useApp();
  const tabs = TABS(), cur = tabs.some(x => x[0] === tab) ? tab : 'performance';
  return (
    <div>
      <div style="margin-bottom:16px"><Seg label={t('Analysis')} value={cur} onChange={v => nav.go('analysis', v)} options={tabs} /></div>
      {cur === 'performance' ? <Performance m={m} /> : cur === 'exposure' ? <Exposure m={m} /> : cur === 'dividends' ? <Forecast m={m} /> : <Rebalance m={m} />}
    </div>
  );
}

// ── performance against an index ─────────────────────────────
function Performance({ m }) {
  const { settings, set } = useApp();
  const [range, setRange] = useState('1Y');
  const bench = settings.benchmark || 'world';
  const res = useLib('analysis', { range, bench }, [range, bench, Math.floor(m.d.value / 1000)], ['orders', 'dividends', 'transactions', 'account']);
  const R = res.data, F = m.fmt;
  const pct = (v, d = 1) => (v == null ? '—' : F.signed(v, d) + ' %');
  if (!R) return res.loading ? <Loading /> : <Card><Empty icon="ph-chart-line-up" title={t('Not enough history yet')} text={t('The comparison appears once the app has at least two days of portfolio history.')} /></Card>;
  const B = R.bench, name = (BENCH().find(x => x[0] === bench) || BENCH()[0])[1], fx = R.fx || 1;
  const line = R.line.map(p => p[1]), line2 = B ? B.line.map(p => p[1]) : null;
  const diff = B ? R.total - B.total : null;
  const money = v => F.m(v * fx, 0) + ' ' + m.cur;
  const tipFor = i => {
    const p = R.line[i];
    return { value: pct(p[1], 2), time: dfmt(p[0]), chg: B ? name + ' ' + pct(B.line[i][1], 2) : '', pct: B ? F.signed(p[1] - B.line[i][1], 2) : F.signed(p[1], 2), up: B ? p[1] >= B.line[i][1] : p[1] >= 0 };
  };
  const rangeFor = (i, j) => {
    const g = l => ((1 + l[j][1] / 100) / (1 + l[i][1] / 100) - 1) * 100, me = g(R.line), it = B ? g(B.line) : null;
    return { chg: pct(me, 2), pct: '', label: B ? name + ' ' + pct(it, 2) : '', from: dfmt(R.line[i][0]), to: dfmt(R.line[j][0]), up: B ? me >= it : me >= 0 };
  };
  const gap = B && (diff >= 0 ? t('{x} pts ahead', { x: F(Math.abs(diff), 1) }) : t('{x} pts behind', { x: F(Math.abs(diff), 1) }));
  const picture = async () => {
    const data = await performancePicture({ settings, mine: R.line, index: B && B.line, name, big: pct(R.total), small: t('My portfolio') + ' · ' + t(range) + (B ? ' · ' + name + ' ' + pct(B.total) : ''), note: gap, from: dfmt(R.line[0][0]), to: dfmt(R.line[R.line.length - 1][0]) });
    const r = await api.lib('savePng', { data });
    if (r && r.saved) toast(t('Picture saved'), 'ph-image'); else if (r && r.error) toast(r.error.message, 'ph-warning-circle');
  };
  return (
    <div class="grid">
      <section class="hero" aria-label={t('Performance')}>
        <div class="hero-top">
          <div class="hero-v">
            <span class="bigv" style="font-size:56px">{F.signed(R.total, 1)}<span class="bigv-c">%</span></span>
            <div class="legend">
              <span><i style={`width:14px;height:3px;border-radius:2px;background:${sign(R.total)}`}></i>{t('You')} <b>{pct(R.total)}</b></span>
              {B ? <span><i style="width:14px;border-top:2px dashed var(--color-neutral-300)"></i>{name} <b>{pct(B.total)}</b></span> : <span>{t('{n} isn’t available right now', { n: name })}</span>}
              {B && <Chip color={sign(diff)} bg={tint(sign(diff))}>{gap}</Chip>}
              {res.loading && <Spinner size={12} />}
            </div>
          </div>
          <div class="hero-tools" style="flex-direction:column;align-items:flex-end">
            <span style="display:flex;align-items:center;gap:8px"><button type="button" class="tb" title={t('Save as a picture (percentages only)')} aria-label={t('Save as a picture (percentages only)')} onClick={picture}><i class="ph ph-image"></i></button>
              <RangeChips range={range} onPick={setRange} list={RANGES} size={12} padX={11} /></span>
            <Seg label={t('Compare with')} value={bench} onChange={v => set({ benchmark: v })} options={BENCH()} size={12} />
          </div>
        </div>
        <FillChart values={line} values2={line2} tipFor={tipFor} rangeFor={rangeFor} pad={16} sw={2} color={sign(R.total)} gid="gPerf" gop={.2} marker mr={3.4} pr={6} draw={1.2} animKey={range + bench}
          wrapStyle="flex:none;height:clamp(200px,32vh,330px);margin:14px 0 0" tail={28} />
        <div class="axis">{axisLabels(R.line, range).map(l => <span>{l}</span>)}</div>
      </section>
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Your return')} value={pct(R.total)} color={sign(R.total)} sub={R.yearly == null ? t('without the effect of deposits') : t('{x} a year', { x: pct(R.yearly) })} />
        <Kpi label={t('Return on your money')} value={R.money ? pct(R.money.r) : '—'} color={R.money ? sign(R.money.r) : undefined} sub={R.money && !R.money.yearly ? t('for this period, by deposit dates') : t('a year, by deposit dates')} title={t('Money-weighted return (IRR): depends on when you deposited. Needs the full deposit history.')} />
        <Kpi label={t('Deepest fall')} value={pct(R.drawdown.pct)} sub={R.drawdown.to ? t('low on {d}', { d: dfmt(R.drawdown.to) }) : t('no fall yet')} title={B ? name + ' ' + pct(B.drawdown) : ''} />
        <Kpi label={t('From the peak now')} value={pct(R.drawdown.now)} sub={R.drawdown.now > -0.05 ? t('at the top') : t('to get back: {x}', { x: pct((1 / (1 + R.drawdown.now / 100) - 1) * 100) })} />
        <Kpi label={t('Best month')} value={R.best ? pct(R.best.r) : '—'} sub={R.best ? monthName(R.best) : ''} />
        <Kpi label={t('Worst month')} value={R.worst ? pct(R.worst.r) : '—'} sub={R.worst ? monthName(R.worst) : ''} />
      </div>
      {B && B.whatIf && B.whatIf.net > 0 && (
        <Card title={t('If you had bought the index instead')} style="grid-column:span 5">
          <div style="display:flex;flex-direction:column;gap:14px">
            <span class="bigv" style="font-size:32px">{F.m(B.whatIf.value * fx, 0)}<span class="bigv-c">{m.cur}</span></span>
            <span style={`font:570 14px/1.4 ${FONT};color:${sign(B.whatIf.diff)}`}>{B.whatIf.diff >= 0 ? t('You are {v} better off', { v: money(B.whatIf.diff) }) : t('You are {v} worse off', { v: money(-B.whatIf.diff) })}</span>
            <Note>{t('The same deposits and withdrawals on the same days, all in {n}.', { n: R.benchmark.name })}</Note>
          </div>
        </Card>
      )}
      <Card title={t('Month by month')} style={`grid-column:span ${B && B.whatIf && B.whatIf.net > 0 ? 7 : 12}`} right={<span class="muted">{t('{a} of {b} months up', { a: R.upMonths, b: R.months.length })}</span>}>
        <Months R={R} F={F} name={name} />
      </Card>
      <div style="grid-column:1/-1;padding:4px 8px"><Note>
        {t('Your return is time-weighted: deposits and withdrawals don’t count as gains. The index is the accumulating fund {n} converted to your currency.', { n: R.benchmark.name })}
        {R.estimated ? ' ' + t('Older points are rebuilt from trades and market prices, so they are estimates.') : ''}{R.partial ? ' ' + t('The history starts on {d}.', { d: dfmt(R.from) }) : ''}
      </Note></div>
    </div>
  );
}
const monthName = x => new Date(x.y, x.m, 1).toLocaleDateString(locale(), { month: 'long', year: 'numeric' });

// years × months, colour strength by size of the move
function Months({ R, F, name }) {
  const years = [...new Set(R.months.map(x => x.y))].sort((a, b) => b - a);
  const max = Math.max(4, ...R.months.map(x => Math.abs(x.r)));
  const cell = x => (x ? `background:color-mix(in srgb,${sign(x.r)} ${Math.round(10 + Math.abs(x.r) / max * 44)}%,transparent);color:var(--color-neutral-100)` : 'background:rgba(var(--ink-rgb),.03)');
  const bm = {};
  if (R.bench) for (const x of R.bench.months) bm[x.y + '-' + x.m] = x.r;
  return (
    <div class="mgrid" role="group" aria-label={t('Month by month')}>
      <span class="h y"></span>{Array.from({ length: 12 }, (_, i) => <span class="h">{new Date(2024, i, 1).toLocaleDateString(locale(), { month: 'narrow' })}</span>)}<span class="h">{t('Year')}</span>
      {years.map(y => {
        const list = R.months.filter(x => x.y === y), yr = (list.reduce((a, x) => a * (1 + x.r / 100), 1) - 1) * 100;
        return [<span class="y">{y}</span>, ...Array.from({ length: 12 }, (_, i) => {
          const x = list.find(z => z.m === i), b = bm[y + '-' + i];
          return <span style={cell(x)} title={x ? `${monthName(x)}: ${F.signed(x.r, 2)} %` + (b != null ? ` · ${name} ${F.signed(b, 2)} %` : '') : ''}>{x ? F.signed(x.r, 1) : ''}</span>;
        }), <span style={`color:${sign(yr)}`}>{F.signed(yr, 1)} %</span>];
      })}
    </div>
  );
}

// ── what the portfolio consists of ───────────────────────────
const region = code => { if (code === 'FUND') return t('Funds'); if (code === '?') return t('Unknown'); try { return new Intl.DisplayNames([locale()], { type: 'region' }).of(code); } catch { return code; } };
function Exposure({ m }) {
  const res = useLib('exposure', {}, [m.d.positions.map(p => p.ticker).join()], ['account']);
  const X = res.data, F = m.fmt, { nav } = useApp();
  const [hov, setHov] = useState(null);
  if (!X || !X.total) return res.loading ? <Loading /> : <Card><Empty icon="ph-circles-three-plus" title={t('No open positions yet.')} /></Card>;
  const fx = X.fx || 1, pct = v => F(v, 1) + ' %', color = i => CAT[i % CAT.length];
  // seven colours can be told apart, the rest goes together
  const known = X.sectors.filter(s => s.key !== '?' && s.pct >= 0.05), none = X.sectors.find(s => s.key === '?'), rest = known.length > 8 ? known.slice(7) : [];
  const sectors = [...(rest.length ? known.slice(0, 7) : known), ...(rest.length ? [{ key: 'Other', pct: rest.reduce((a, s) => a + s.pct, 0), names: rest.map(s => `${t(s.key)} ${pct(s.pct)}`).join(', ') }] : []), ...(none && none.pct >= 0.05 ? [none] : [])];
  const col = (s, i) => (s.key === '?' ? 'var(--color-neutral-700)' : s.key === 'Other' ? 'var(--color-neutral-500)' : color(i));
  const maxC = Math.max(1, ...X.companies.map(c => c.pct));
  const via = c => Object.entries(c.via || {}).sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const List = ({ items, label }) => items.slice(0, 7).map((x, i) => (
    <div class="barrow"><span class="t1">{label(x.key)}</span><span class="num" style="text-align:right">{pct(x.pct)}</span>
      <span class="track"><span style={`display:block;height:100%;border-radius:3px;width:${x.pct}%;background:${color(i)}`}></span></span></div>
  ));
  return (
    <div class="grid">
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Biggest single company')} value={X.companies[0] ? pct(X.companies[0].pct) : '—'} sub={X.companies[0] ? X.companies[0].name : ''} />
        <Kpi label={t('Five biggest positions')} value={pct(X.top5)} sub={t('share of invested value')} />
        <Kpi label={t('Spread like')} value={t('{n} equal positions', { n: F(X.effective, 1) })} sub={t('you hold {n}', { n: m.d.positions.length })} title={t('Effective number of positions: 1 ÷ sum of squared weights.')} />
        <Kpi label={t('In funds')} value={pct(X.funds)} sub={X.seen == null ? t('single stocks only') : t('{x} of it seen by company', { x: pct(X.seen) })} />
      </div>
      <Card title={t('Sectors')} style="grid-column:1/-1" right={<span class="muted">{X.funds > 0 ? t('funds opened up') : ''}</span>}>
        <div class="stackbar" onMouseLeave={() => setHov(null)}>{sectors.map((s, i) => <span onMouseEnter={() => setHov(i)} title={s.names || `${t(s.key === '?' ? 'Unknown' : s.key)} ${pct(s.pct)}`} style={`width:${s.pct}%;background:${col(s, i)};opacity:${hov == null || hov === i ? 1 : .3}`}></span>)}</div>
        <div class="legend" style="margin-top:16px;gap:12px 22px">
          {sectors.map((s, i) => <span title={s.names} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} style={`opacity:${hov == null || hov === i ? 1 : .45}`}>
            <i style={`width:9px;height:9px;border-radius:3px;background:${col(s, i)}`}></i>{t(s.key === '?' ? 'Unknown' : s.key)} <b>{pct(s.pct)}</b></span>)}
        </div>
      </Card>
      <Card title={t('What you really own')} style="grid-column:span 7" right={<span class="muted">{t('directly and inside funds')}</span>}>
        {X.companies.slice(0, 12).map(c => {
          const inner = <>
            <span style="display:flex;align-items:center;gap:12px;min-width:0"><Logo ticker={c.ticker} sym={c.sym} />
              <span style="display:flex;flex-direction:column;gap:3px;min-width:0"><span class="t1">{c.name || c.sym}</span>
                <span class="t2">{[c.direct > 0 ? t('directly') : '', via(c).length ? t('in {f}', { f: via(c).join(', ') }) : ''].filter(Boolean).join(' · ')} · {F.m(c.value * fx, 0)} {m.cur}</span></span></span>
            <span class="num" style="text-align:right">{F(c.pct, 2)} %</span>
            <span class="track" style="display:flex"><span style={`width:${c.direct / X.total * 100 / maxC * 100}%;background:var(--color-neutral-200)`}></span><span style={`width:${(c.value - c.direct) / X.total * 100 / maxC * 100}%;background:var(--color-neutral-600)`}></span></span>
          </>;
          return c.ticker ? <div class="barrow click" {...press(() => nav.go('instrument', c.ticker))}>{inner}</div> : <div class="barrow">{inner}</div>;
        })}
      </Card>
      <div style="grid-column:span 5;display:flex;flex-direction:column;gap:12px">
        <Card title={t('Currency')}><List items={X.currencies} label={k => k} /></Card>
        <Card title={t('Country of the company')}><List items={X.countries} label={region} /></Card>
      </div>
      <div style="grid-column:1/-1;padding:4px 8px"><Note>
        {t('Fund contents come from Yahoo Finance, which lists only the ten biggest holdings of each fund, so smaller overlaps don’t show. Country is where the company is registered.')}{X.error ? ' ' + t('Some instruments couldn’t be looked up.') : ''}</Note></div>
    </div>
  );
}

// ── dividends in the next 12 months ──────────────────────────
function Forecast({ m }) {
  const res = useLib('forecast', {}, [m.d.positions.map(p => p.ticker + p.qty).join()], ['dividends', 'calendar', 'account']);
  const X = res.data, F = m.fmt, { nav } = useApp();
  if (!X) return <Loading />;
  if (!X.events.length) return <Card><Empty icon="ph-coins" title={t('No dividends expected')} text={t('None of your holdings has paid in the last 12 months. Accumulating funds reinvest dividends inside the fund.')} /></Card>;
  const fx = X.fx || 1, money = (v, d = 0) => F.m(v * fx, d) + ' ' + m.cur;
  const key = x => x.y + '-' + String(x.m + 1).padStart(2, '0'), by = Object.fromEntries(X.months.map(x => [key(x), x.amount]));
  const next = X.events.filter(e => e.time > Date.now()).slice(0, 8), change = X.last12 > 0 ? (X.total / X.last12 - 1) * 100 : null;
  return (
    <div class="grid">
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Expected in 12 months')} value={money(X.total)} color={UP} sub={t('after foreign tax')} />
        <Kpi label={t('Per month on average')} value={money(X.perMonth)} />
        <Kpi label={t('Received in the last 12 months')} value={money(X.last12)} sub={change == null ? '' : t('{x} expected next', { x: F.signed(change, 0) + ' %' })} />
        <Kpi label={t('Net yield')} value={F(X.yield, 2) + ' %'} sub={t('of the current value')} />
      </div>
      <Card title={t('By month')} style="grid-column:1/-1">
        <Bars months={X.months.map(key)} height={170} fmt={F} cur={m.cur} series={[{ label: t('Expected'), color: UP, get: k => (by[k] || 0) * fx }]} />
      </Card>
      <Card title={t('Coming up')} style="grid-column:span 6">
        {next.map(e => (
          <div class="lrow click" {...press(() => nav.go('instrument', e.ticker))}><SymCell sym={e.sym} name={e.name} ticker={e.ticker} />
            <span class="t2" style="width:110px;text-align:right">≈ {dfmt(e.time, { day: 'numeric', month: 'short', year: 'numeric' })}</span>
            <span class="num" style={`width:96px;text-align:right;color:${UP}`}>{money(e.amount)}</span></div>))}
      </Card>
      <Card title={t('Who pays the most')} style="grid-column:span 6">
        {X.by.slice(0, 8).map(p => (
          <div class="lrow click" {...press(() => nav.go('instrument', p.ticker))}><SymCell sym={p.sym} name={p.name} ticker={p.ticker} />
            {p.how === 'yield' && <Chip>{t('from yield')}</Chip>}
            <span class="t2" style="width:64px;text-align:right">{p.value ? F(p.amount / p.value * 100, 1) + ' %' : ''}</span>
            <span class="num" style="width:96px;text-align:right">{money(p.amount)}</span></div>))}
      </Card>
      <div style="grid-column:1/-1;padding:4px 8px"><Note>
        {t('An estimate, not a promise: payments of the last 12 months repeated for the shares you hold now. Holdings you have had for less than a year are topped up to a full year, those that haven’t paid yet use the published yield.')}{X.complete ? '' : ' ' + t('Your dividend history is still downloading.')}</Note></div>
    </div>
  );
}

// ── rebalancing calculator ───────────────────────────────────
function Rebalance({ m }) {
  const { settings, set } = useApp();
  const F = m.fmt, P = m.d.positions, T = settings.targets || {};
  const [cash, setCash] = useState(Math.floor(m.d.cash || 0));
  const [mode, setMode] = useState('buy');
  if (!P.length) return <Card><Empty icon="ph-scales" title={t('No open positions yet.')} /></Card>;
  const rows = P.map(p => ({ ticker: p.ticker, value: p.value })), r = rebalance({ rows, targets: T, cash, mode }), at = Object.fromEntries(r.rows.map(x => [x.ticker, x]));
  const any = P.some(p => T[p.ticker] != null), need = any ? cashToTarget(rows, T) : null;
  const put = (tk, v) => { const n = { ...T }; if (v == null || v === '' || !Number.isFinite(Number(v))) delete n[tk]; else n[tk] = Math.min(100, Math.max(0, Number(v))); set({ targets: n }); };
  const only = fn => { const n = { ...T }; for (const p of P) { const v = fn(p); if (v == null) delete n[p.ticker]; else n[p.ticker] = v; } set({ targets: n }); };
  const money = v => F.m(v, 0) + ' ' + m.cur;
  return (
    <div class="grid">
      <Card style="grid-column:1/-1" title={t('Target weights')} right={<>
        <button type="button" class="link" onClick={() => only(p => Math.round(p.weight * 10) / 10)}>{t('Use current')}</button>
        <button type="button" class="link" onClick={() => only(() => Math.round(1000 / P.length) / 10)}>{t('All equal')}</button>
        {any && <button type="button" class="link" onClick={() => only(() => null)}>{t('Clear')}</button>}</>}>
        <div style="display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:18px">
          <Seg label={t('How')} value={mode} onChange={setMode} options={[['buy', t('Only buy')], ['full', t('Buy and sell')]]} />
          <label style="display:flex;align-items:center;gap:10px" class={'t2' + (settings.privacy ? ' hide-amt' : '')}>{t('New money to invest')}<NumberInput label={t('New money to invest')} value={cash} onChange={v => setCash(Math.max(0, Number(v) || 0))} min={0} step={1000} /> {m.cur}</label>
          <span style="flex:1"></span>
          {!any && <span class="t2">{t('Give at least one holding a target to see what to buy.')}</span>}
          {any && <span class="t2" style={r.over ? `color:${DOWN}` : ''}>{r.over ? t('Targets add up to {x} %, they are scaled down to 100 %', { x: F(r.sum, 1) }) : t('{x} % assigned', { x: F(r.sum, 1) })}</span>}
        </div>
        <div class="lhead"><span class="sc">{t('Instrument')}</span><span style="width:120px;text-align:right">{t('Value')}</span><span style="width:70px;text-align:right">{t('Now')}</span>
          <span style="width:106px;text-align:center">{t('Target')}</span><span style="width:150px;text-align:right">{t('What to do')}</span><span style="width:70px;text-align:right">{t('After')}</span></div>
        {P.map(p => {
          const x = at[p.ticker], move = Math.abs(x.move) < 1 ? 0 : x.move, own = T[p.ticker] != null;
          return (
            <div class="lrow"><SymCell sym={p.sym} name={p.name} ticker={p.ticker} />
              <span class="num" style="width:120px;text-align:right">{F.m(p.value, 0)}</span>
              <span class="num" style="width:70px;text-align:right">{F(x.now, 1)} %</span>
              <span style="width:106px;display:flex;justify-content:center"><NumberInput label={t('Target') + ' ' + p.sym} value={own ? T[p.ticker] : ''} placeholder={F(x.target, 1)} onChange={v => put(p.ticker, v)} min={0} max={100} step={1} suffix="%" /></span>
              <span class="num" style={`width:150px;text-align:right;color:${!any || !move ? 'var(--color-neutral-500)' : move > 0 ? UP : DOWN}`}>{!any || !move ? '—' : (move > 0 ? t('Buy') : t('Sell')) + ' ' + money(Math.abs(move))}</span>
              <span class="num" style="width:70px;text-align:right">{any ? F(x.after, 1) + ' %' : '—'}</span></div>
          );
        })}
      </Card>
      {any && <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Away from the plan now')} value={F(r.drift, 1) + ' %'} sub={t('share of the portfolio in the wrong place')} />
        <Kpi label={t('Away after this')} value={F(r.driftAfter, 1) + ' %'} color={r.driftAfter < r.drift - 0.05 ? UP : undefined} />
        <Kpi label={t('To buy')} value={money(r.bought)} />
        {mode === 'full' ? <Kpi label={t('To sell')} value={money(r.sold)} sub={t('selling can be taxed')} />
          : <Kpi label={t('Needed without selling')} value={need == null ? '—' : money(need)} sub={need == null ? t('a target of 0 % needs a sale') : t('to hit all targets by buying')} />}
      </div>}
      <div style="grid-column:1/-1;padding:4px 8px"><Note>{t('Only a calculator. The app never places orders, you do that in Trading 212. Holdings without a target share what is left.')}</Note></div>
    </div>
  );
}
