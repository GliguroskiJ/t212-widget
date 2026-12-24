// Watchlist page.
import { useState, useEffect } from 'preact/hooks';
import { UP, DOWN, tint } from '../shared.js';
import { t } from '../i18n.js';
import { api, useApp, useLib, Card, Chip, Empty, Sparkline, SymCell, press } from '../kit.jsx';
import { useWatchlist, NewsToggle } from '../alerts.jsx';

function WatchRow({ r, q, fmt, onRemove }) {
  const { nav } = useApp();
  const pr = useLib('prices', { ticker: r.ticker, isin: r.isin, range: '1M', refPrice: r.price }, [r.ticker]);
  const vals = pr.data && pr.data.pts && pr.data.pts.length > 1 ? pr.data.pts.map(p => p[1]) : null;
  const m1 = vals ? (vals[vals.length - 1] / vals[0] - 1) * 100 : null;
  const day = q ? q.pct : null;
  return (
    <div class="lrow click" {...press(() => nav.go('instrument', r.ticker))} role="group" aria-label={`${r.sym} ${r.name || ''}`}>
      <SymCell sym={r.sym} name={r.name} ticker={r.ticker} />
      <span style="width:84px;display:flex;justify-content:flex-start">{r.held ? <Chip>{t('held')}</Chip> : String(r.ticker).startsWith('yf:') ? <Chip>{t('watch only')}</Chip> : null}</span>
      {vals ? <Sparkline values={vals} color={m1 >= 0 ? UP : DOWN} w={90} h={24} /> : <span style="width:90px"></span>}
      <span class="num" style="width:120px;text-align:right">{q ? fmt(q.last, 2) + ' ' + (q.currency || '') : pr.data && pr.data.last ? fmt(pr.data.last, 2) : '—'}</span>
      <span style="width:84px;display:flex;justify-content:flex-end">{day == null ? <span class="muted">—</span> : <Chip color={day >= 0 ? UP : DOWN} bg={tint(day >= 0 ? UP : DOWN)}>{fmt.signed(day, 2)} %</Chip>}</span>
      <span class="num" style={`width:74px;text-align:right;color:${m1 == null ? 'var(--color-neutral-600)' : m1 >= 0 ? UP : DOWN}`}>{m1 == null ? '—' : fmt.signed(m1, 1) + ' %'}</span>
      <span style="width:34px;display:flex;justify-content:flex-end"><NewsToggle ticker={r.ticker} sym={r.sym} name={r.name} isin={r.isin} held={r.held} small /></span>
      <span style="width:34px;display:flex;justify-content:flex-end">{onRemove && <button class="tb" title={t('Remove from watchlist')} onClick={e => { e.stopPropagation(); onRemove(); }}><i class="ph ph-x"></i></button>}</span>
    </div>
  );
}

export function WatchlistPage({ m }) {
  const w = useWatchlist();
  const held = (m.d && m.d.positions) || [];
  const rows = held.map(p => ({ ticker: p.ticker, sym: p.sym, name: p.name, isin: p.isin, price: p.price, held: true }))
    .concat(w.list.filter(x => !held.some(p => p.ticker === x.ticker)).map(x => ({ ...x, held: false })));
  const quotes = useLib('quotes', { positions: rows.map(r => ({ ticker: r.ticker, isin: r.isin, price: r.price })) }, [rows.map(r => r.ticker).join()], [], 5 * 60e3);
  const qq = quotes.data || {};
  const [q, setQ] = useState('');
  const [res, setRes] = useState([]);
  useEffect(() => {
    if (!q.trim()) { setRes([]); return; }
    const h = setTimeout(() => api.lib('search', { q, held: held.map(p => p.ticker) }).then(r => setRes(Array.isArray(r) ? r.slice(0, 8) : [])), 150);
    return () => clearTimeout(h);
  }, [q]);
  const head = (
    <div class="lhead"><span class="sc">{t('Instrument')}</span><span style="width:84px"></span><span style="width:90px;text-align:center">{t('Last month')}</span>
      <span style="width:120px;text-align:right">{t('Price')}</span><span style="width:84px;text-align:right">{t('Today')}</span><span style="width:74px;text-align:right">{t('1M')}</span><span style="width:34px;text-align:right">{t('News')}</span><span style="width:34px"></span></div>
  );
  const own = rows.filter(r => !r.held);
  return (
    <div class="grid">
      <Card style="grid-column:1/-1" title={t('Add to watchlist')}>
        <div class="search" style="max-width:520px"><i class="ph ph-magnifying-glass"></i>
          <input class="input" placeholder={t('Search any stock, ETF or index')} value={q} onInput={e => setQ(e.currentTarget.value)} /></div>
        {res.length > 0 && <div style="margin-top:10px;display:flex;flex-direction:column">
          {res.map(r => {
            const inList = r.held || w.has(r.ticker);
            return (
              <div class="lrow">
                <SymCell sym={r.sym} name={r.name} ticker={r.ticker} />
                <span class="muted" style="width:140px;text-align:right">{r.type || ''} {r.external ? r.exchange || '' : r.currency || ''}</span>
                <span style="width:120px;display:flex;justify-content:flex-end">{inList ? <Chip>{r.held ? t('held') : t('in watchlist')}</Chip>
                  : <button class="btn btn-primary" style="font-size:12px;padding:4px 10px" onClick={() => { w.add(r); setQ(''); }}><i class="ph ph-star"></i>{t('Add')}</button>}</span>
              </div>
            );
          })}
        </div>}
      </Card>
      <Card style="grid-column:1/-1" title={t('Watching')} right={<span class="muted">{t('Turn news on per instrument with the newspaper icon.')}</span>}>
        {own.length > 0 ? <>{head}{own.map(r => <WatchRow r={r} q={qq[r.ticker]} fmt={m.fmt} onRemove={() => w.remove(r.ticker)} />)}</>
          : <Empty icon="ph-star" title={t('Nothing added yet')} text={t('Search above, or use the star on any instrument page.')} />}
      </Card>
      <Card style="grid-column:1/-1" title={t('Your holdings')} right={<span class="muted">{t('always included')}</span>}>
        {held.length ? <>{head}{rows.filter(r => r.held).map(r => <WatchRow r={r} q={qq[r.ticker]} fmt={m.fmt} />)}</> : <Empty icon="ph-chart-pie-slice" title={t('No open positions yet.')} />}
      </Card>
    </div>
  );
}
