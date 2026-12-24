// Holdings page.
import { useState, useEffect } from 'preact/hooks';
import { UP, DOWN } from '../shared.js';
import { t } from '../i18n.js';
import { useApp, useLib, Card, Kpi, Empty, holdColor, Table, sortRows, SymCell } from '../kit.jsx';
import { quoteArgs, QUOTES_EVERY } from './overview.jsx';

// ── holdings ─────────────────────────────────────────────────
export function Holdings({ m }) {
  const { nav } = useApp();
  const d = m.d;
  const [q, setQ] = useState('');
  const [sort, setSort] = useState({ key: 'value', dir: -1 });
  const quotes = useLib('quotes', quoteArgs(d.positions), [d.positions.map(p => p.ticker).join()], [], QUOTES_EVERY);
  const qq = quotes.data || {};
  const rows = sortRows(d.positions.filter(p => !q || (p.sym + ' ' + p.name + ' ' + (p.isin || '')).toLowerCase().includes(q.toLowerCase()))
    .map(p => ({ ...p, day: qq[p.ticker] ? qq[p.ticker].pct : null })), sort);
  const totPl = d.positions.reduce((a, p) => a + p.pl, 0);
  const cols = [
    { label: t('Instrument'), flex: 2.4, sort: 'sym', render: p => <SymCell sym={p.sym} name={p.name} ticker={p.ticker} /> },
    { label: t('Qty'), align: 'right', sort: 'qty', render: p => <span class="num">{m.fmt.m(p.qty, p.qty % 1 ? 4 : 0)}</span> },
    { label: t('Avg price'), align: 'right', sort: 'avg', flex: 1.2, render: p => <span class="num">{m.fmt(p.avg, 2)} <span class="muted">{p.avgCur}</span></span> },
    { label: t('Price'), align: 'right', sort: 'price', render: p => <span class="num">{m.fmt(p.price, 2)}</span> },
    { label: t('Today'), align: 'right', sort: 'day', render: p => p.day == null ? <span class="muted">{quotes.loading ? '…' : '—'}</span> : <span class="num" style={`color:${p.day >= 0 ? UP : DOWN}`}>{m.fmt.signed(p.day, 2)} %</span> },
    { label: t('Value'), align: 'right', sort: 'value', render: p => <span class="num" style="color:var(--color-neutral-100)">{m.fmt.m(p.value, 0)}</span> },
    { label: t('P/L'), align: 'right', sort: 'pl', render: p => <span class="num" style={`color:${p.pl >= 0 ? UP : DOWN}`}>{m.fmt.ms(p.pl, 0)}</span> },
    { label: '%', w: 74, align: 'right', sort: 'plPct', render: p => <span class="num" style={`color:${p.plPct >= 0 ? UP : DOWN}`}>{m.fmt.signed(p.plPct, 2)} %</span> },
    { label: t('Weight'), w: 80, align: 'right', sort: 'weight', render: p => (
      <span style="display:flex;align-items:center;gap:7px;justify-content:flex-end">
        <span style={`width:7px;height:7px;border-radius:2px;flex:none;background:${holdColor(p.ticker, d.positions)}`}></span>
        <span class="num">{m.fmt(p.weight, 1)} %</span></span>) }
  ];
  return (
    <div class="grid">
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Positions')} value={d.positions.length} sub={t('{m} markets', { m: d.markets })} />
        <Kpi label={t('Value')} value={m.fmt.m(d.invested, 0) + ' ' + m.cur} sub={t('cost {v}', { v: m.fmt.m(d.totalCost, 0) + ' ' + m.cur })} />
        <Kpi label={t('Unrealised P/L')} value={m.fmt.ms(totPl, 0) + ' ' + m.cur} color={totPl >= 0 ? UP : DOWN} sub={m.fmt.signed(d.totalCost ? totPl / d.totalCost * 100 : 0, 2) + ' %'} />
        <Kpi label={t('Best')} value={d.positions.length ? [...d.positions].sort((a, b) => b.plPct - a.plPct)[0].sym : '—'} color={UP}
          sub={d.positions.length ? m.fmt.signed([...d.positions].sort((a, b) => b.plPct - a.plPct)[0].plPct, 2) + ' %' : ''} />
        <Kpi label={t('Worst')} value={d.positions.length ? [...d.positions].sort((a, b) => a.plPct - b.plPct)[0].sym : '—'} color={DOWN}
          sub={d.positions.length ? m.fmt.signed([...d.positions].sort((a, b) => a.plPct - b.plPct)[0].plPct, 2) + ' %' : ''} />
      </div>
      <Card style="grid-column:1/-1" title={t('All positions')} right={
        <div class="search sm"><i class="ph ph-magnifying-glass"></i><input class="input" placeholder={t('Filter')} value={q} onInput={e => setQ(e.currentTarget.value)} /></div>}>
        <Table cols={cols} rows={rows} sort={sort} setSort={setSort} rowKey={p => p.ticker} onRow={p => nav.go('instrument', p.ticker)}
          empty={<Empty icon="ph-chart-pie-slice" title={q ? t('Nothing matches “{q}”', { q }) : t('No open positions yet.')} />} />
      </Card>
      {d.positions.length > 0 && (
        <Card style="grid-column:1/-1" title={t('Portfolio composition')} right={<span class="muted">{t('share of invested value')}</span>}>
          <WeightBar positions={d.positions} fmt={m.fmt} cur={m.cur} />
        </Card>
      )}
    </div>
  );
}

// one horizontal bar split by holding, with a legend; hover shows the value
function WeightBar({ positions, fmt, cur }) {
  const { nav } = useApp();
  const [hov, setHov] = useState(null);
  const [on, setOn] = useState(false);
  useEffect(() => { const h = setTimeout(() => setOn(true), 80); return () => clearTimeout(h); }, []);
  const tot = positions.reduce((a, p) => a + Math.max(0, p.value), 0) || 1;
  const segs = positions.filter(p => p.value > 0).map(p => ({ ...p, w: (p.value / tot) * 100, color: holdColor(p.ticker, positions) }));
  const h = hov != null ? segs[hov] : null;
  return (
    <div>
      <div class="wbar" onMouseLeave={() => setHov(null)}>
        {segs.map((s, i) => (
          <button type="button" tabIndex={-1} aria-hidden="true" class="wseg" onMouseEnter={() => setHov(i)} onClick={() => nav.go('instrument', s.ticker)}
            style={`width:${on ? s.w : 0}%;background:${s.color};opacity:${hov == null || hov === i ? 1 : .35};transition-delay:${i * 40}ms`}
            title={`${s.sym} · ${fmt(s.w, 1)} %`}></button>
        ))}
      </div>
      <div style="height:18px;margin-top:8px;font:400 11.5px/18px var(--font);color:var(--color-neutral-400);font-variant-numeric:tabular-nums">
        {h ? <span><span style={`color:${h.color};font-weight:500`}>{h.sym}</span> · {h.name} · {fmt.m(h.value, 0)} {cur} · {fmt(h.w, 1)} %</span> : ''}
      </div>
      <div class="wlegend">
        {segs.map((s, i) => (
          <button class={'wleg' + (hov === i ? ' on' : '')} onMouseEnter={() => setHov(i)} onMouseLeave={() => setHov(null)} onClick={() => nav.go('instrument', s.ticker)}>
            <span style={`width:9px;height:9px;border-radius:3px;flex:none;background:${s.color}`}></span>
            <span style="color:var(--color-neutral-100);font-weight:500">{s.sym}</span>
            <span class="num" style="color:var(--color-neutral-400)">{fmt(s.w, 1)} %</span>
          </button>
        ))}
      </div>
    </div>
  );
}
