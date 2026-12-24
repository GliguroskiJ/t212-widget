// Overview: the value and its line, key figures, holdings, allocation, movers and recent activity.
import { useState, useMemo } from 'preact/hooks';
import { UP, DOWN, tint } from '../shared.js';
import { t } from '../i18n.js';
import { FillChart, RangeChips, BigValue, axisLabels } from '../ui.jsx';
import { Seg } from '../settings-tabs.jsx';
import { useApp, useLib, press, Card, More, Kpi, Chip, Spinner, Empty, Sparkline, Donut, SymCell, marketName, ActivityRow } from '../kit.jsx';

const APP_RANGES = ['1D', '1W', '1M', '6M', 'YTD', '1Y', 'ALL'];
export const QUOTES_EVERY = 5 * 60e3;
export const quoteArgs = positions => ({ positions: positions.map(p => ({ ticker: p.ticker, isin: p.isin, price: p.price })) });

const stored = (k, d) => { try { return localStorage.getItem(k) ?? d; } catch { return d; } };
const store = (k, v) => { try { localStorage.setItem(k, v); } catch {} };

function Hero({ m, closed, range, setRange }) {
  const { d } = m;
  const nd = useLib('netDeposits', {}, [], ['transactions', 'account']);
  const [showNd, setShowNd] = useState(() => stored('t212.nd') === '1');
  const toggleNd = () => setShowNd(v => { store('t212.nd', v ? '0' : '1'); return !v; });
  const fx = d.fx || 1;
  const ndPts = nd.data && nd.data.pts && nd.data.pts.length ? nd.data.pts : null;
  const ndAt = ts => { if (!ndPts) return null; let v = 0; for (const p of ndPts) { if (p[0] <= ts) v = p[1]; else break; } return v * fx; };
  const series = d.series || [];
  const values2 = showNd && ndPts && series.length ? series.map(p => ndAt(p[0])) : null;
  const tipFor = i => {
    const tip = m.tipFor(i);
    if (tip && showNd && ndPts && series[i]) tip.extra = t('net deposits {v}', { v: m.fmt.m(ndAt(series[i][0]), 0) + ' ' + m.cur });
    return tip;
  };
  return (
    <section class="hero" aria-label={t('Total value')}>
      <div class="hero-top">
        <div class="hero-v">
          <BigValue m={m} size={64} dim={closed} />
          <div class="hero-c" style={`color:${m.trend}`}>
            <span>{m.chgAbsStr}</span><span>{m.chgPctStr} %</span>
            <small>{m.chgLabel}{closed ? ' · ' + t('markets closed') : ''}</small>
          </div>
        </div>
        <div class="hero-tools">
          {ndPts && <button type="button" class={'ndtog' + (showNd ? ' on' : '')} aria-pressed={showNd} onClick={toggleNd} title={t('Show net deposits as a dashed line')}>
            <span class="ndline"></span>{t('Net deposits')}</button>}
          <RangeChips range={range} onPick={setRange} list={APP_RANGES} size={12} padX={11} />
        </div>
      </div>
      <FillChart values={m.values} values2={values2} tipFor={tipFor} rangeFor={m.rangeFor} pad={16} sw={2} color={m.trend} gid="gApp" gop={.22} marker mr={3.4} pr={6}
        draw={1.2} closed={closed} animKey={range} wrapStyle="flex:none;height:clamp(210px,34vh,360px);margin:14px 0 0;overflow:visible" tail={28} />
      <div class="axis">{axisLabels(d.series, range).map(l => <span>{l}</span>)}</div>
    </section>
  );
}

export function Overview({ m, closed }) {
  const { settings, setAppRange, st, nav } = useApp();
  const d = m.d, F = m.fmt;
  const stats = useLib('stats', {}, [], ['orders', 'dividends', 'transactions', 'account']);
  const act = useLib('recent', { limit: 6 }, [], ['orders', 'dividends', 'transactions', 'account']);
  const quotes = useLib('quotes', quoteArgs(d.positions), [d.positions.map(p => p.ticker).join()], [], QUOTES_EVERY);
  const [allocBy, setAllocBy] = useState('holding');
  const fx = d.fx || 1, S = stats.data, cur = d.currency;
  const money = v => (v == null ? '—' : F.m(v, 0) + ' ' + cur);
  const signed = v => F.ms(v, 0) + ' ' + cur;
  const allocItems = useMemo(() => {
    if (allocBy === 'holding') return d.positions.map(p => ({ label: p.sym, value: p.value }));
    const key = allocBy === 'currency' ? p => p.avgCur || '?' : p => marketName(p.ticker);
    const acc = {};
    for (const p of d.positions) acc[key(p)] = (acc[key(p)] || 0) + p.value;
    if (d.cash > 0 && allocBy === 'currency') { const k = t('Cash') + ' ' + d.accountCurrency; acc[k] = (acc[k] || 0) + d.cash; }
    return Object.entries(acc).map(([label, value]) => ({ label, value }));
  }, [allocBy, d.positions, d.cash]);
  const q = quotes.data || {};
  const movers = d.positions.filter(p => q[p.ticker]).map(p => ({ ...p, day: q[p.ticker].pct })).sort((a, b) => Math.abs(b.day) - Math.abs(a.day)).slice(0, 6);
  return (
    <div class="grid">
      <Hero m={m} closed={closed} range={settings.appRange || '1M'} setRange={setAppRange} />
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Free cash')} value={money(d.cash)} sub={d.reserved || d.inPies ? t('{a} reserved · {b} in pies', { a: F.m(d.reserved || 0, 0), b: F.m(d.inPies || 0, 0) }) : t('available to invest')} />
        <Kpi label={t('Invested')} value={money(d.invested)} sub={t('cost {v}', { v: money(d.totalCost) })} />
        <Kpi label={t('Unrealised P/L')} value={signed(d.unrealizedPL)} color={d.unrealizedPL >= 0 ? UP : DOWN} sub={F.signed(d.totalCost ? d.unrealizedPL / d.totalCost * 100 : 0, 2) + ' %'} onClick={() => nav.go('holdings')} />
        <Kpi label={t('Realised P/L')} value={signed(d.realizedPL)} color={d.realizedPL >= 0 ? UP : DOWN} sub={t('all-time {v} · {p} %', { v: m.allTimeStr, p: m.allTimePctStr })} onClick={() => nav.go('activity', 'orders')} />
        <Kpi label={t('Dividends YTD')} value={m.divStr} title={m.divTitle} sub={S && S.dividends.count ? t('{v} in total', { v: money(S.dividends.total * fx) }) : t('this calendar year')} onClick={() => nav.go('activity', 'dividends')} />
        <Kpi label={t('Net deposits')} value={S && (S.cash.complete || S.cash.net) ? money(S.cash.net * fx) : '—'}
          sub={S && (S.cash.deposits || S.cash.withdrawals) ? t('in {a} · out {b}', { a: F.m(S.cash.deposits * fx, 0), b: F.m(S.cash.withdrawals * fx, 0) }) : (st.lib && st.lib.transactions && st.lib.transactions.state === 'forbidden' ? t('needs History – Transactions') : t('loading history…'))}
          onClick={() => nav.go('activity', 'transactions')} />
      </div>

      <Card title={t('Holdings')} right={<More onClick={() => nav.go('holdings')}>{t('All {n}', { n: d.positions.length })}</More>} style="grid-column:span 7">
        {d.positions.length > 0 && <div class="lhead"><span class="sc">{t('Instrument')}</span><span style="width:90px;text-align:center" title={t('Last session, open → close')}>{t('Today')}</span>
          <span style="width:110px;text-align:right">{t('Value')} ({m.cur})</span><span style="width:76px;text-align:right">{t('Return')}</span></div>}
        {d.positions.slice(0, 7).map(p => {
          const qd = q[p.ticker], has = qd && qd.day && qd.day.length > 1;
          const open = has ? (qd.open != null ? qd.open : qd.day[0]) : 0, up = has && qd.day[qd.day.length - 1] >= open;
          return (
            <div class="lrow click" {...press(() => nav.go('instrument', p.ticker))}>
              <SymCell sym={p.sym} name={p.name} ticker={p.ticker} />
              {has ? <Sparkline values={qd.day} base={open} color={up ? UP : DOWN} w={90} h={26} /> : <span style="width:90px"></span>}
              <span class="num" style="width:110px;text-align:right">{F.m(p.value, 0)}</span>
              <span class="num" style={`width:76px;text-align:right;color:${p.plPct >= 0 ? UP : DOWN}`}>{F.signed(p.plPct, 2)} %</span>
            </div>
          );
        })}
        {!d.positions.length && <Empty icon="ph-chart-pie-slice" title={t('No open positions yet.')} />}
      </Card>
      <Card title={t('Allocation')} style="grid-column:span 5" right={<Seg label={t('Allocation')} value={allocBy} onChange={setAllocBy} size={12} options={[['holding', t('Holding')], ['currency', t('Currency')], ['market', t('Market')]]} />}>
        <Donut items={allocItems} fmt={F} center={allocBy === 'currency' ? d.invested + d.cash : d.invested} centerLabel={allocBy === 'currency' ? t('With cash') : t('Invested')} />
        <div style="margin-top:14px;display:flex;justify-content:flex-end"><More onClick={() => nav.go('analysis', 'exposure')}>{t('Look inside your funds')}</More></div>
      </Card>

      <Card title={t('Today’s movers')} style="grid-column:span 5" right={quotes.loading && !quotes.data ? <Spinner size={12} /> : <span class="muted">{t('vs. previous close')}</span>}>
        {movers.length ? movers.map(p => (
          <div class="lrow click" {...press(() => nav.go('instrument', p.ticker))}>
            <SymCell sym={p.sym} name={p.name} ticker={p.ticker} />
            <span class="num" style="text-align:right;color:var(--color-neutral-400)">{F(q[p.ticker].last, 2)} {q[p.ticker].currency || ''}</span>
            <span style="width:82px;display:flex;justify-content:flex-end"><Chip color={p.day >= 0 ? UP : DOWN} bg={tint(p.day >= 0 ? UP : DOWN)}>{F.signed(p.day, 2)} %</Chip></span>
          </div>
        )) : <Empty icon="ph-pulse" title={quotes.loading ? t('Loading prices…') : t('No price data')} text={quotes.loading ? '' : t('Day moves come from Yahoo Finance and may be missing for some instruments.')} />}
      </Card>
      <Card title={t('Recent activity')} style="grid-column:span 7" right={<More onClick={() => nav.go('activity')}>{t('Activity')}</More>}>
        {act.data && act.data.length ? act.data.map(x => <ActivityRow x={x} fmt={F} fx={fx} cur={cur} compact />)
          : <Empty icon="ph-clock-counter-clockwise" title={act.loading || (st.lib && st.lib.syncing) ? t('Downloading your history…') : t('No activity yet')}
            text={t('Trades, dividends and deposits appear here once the history is downloaded.')} />}
      </Card>
    </div>
  );
}
