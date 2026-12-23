// Activity page.
import { useState, useEffect } from 'preact/hooks';
import { UP, DOWN, agoStr } from '../shared.js';
import { t } from '../i18n.js';
import { Seg } from '../settings-tabs.jsx';
import { api, useApp, useLib, Card, Kpi, Spinner, Empty, Gate, CAT, toast, Bars, lastMonths, SymCell, ActivityRow, PendingRow, press } from '../kit.jsx';

// ── activity ─────────────────────────────────────────────────
export function Activity({ m, tab: arg0 }) {
  const { st, nav } = useApp();
  // route arg: "orders" or "orders|AAPL" (opened from an instrument → pre-filtered)
  const [tab0, q0] = String(arg0 || '').split('|');
  const [tab, setTab] = useState(tab0 || 'orders');
  useEffect(() => { if (tab0) setTab(tab0); }, [tab0]);
  const [q, setQ] = useState(q0 || '');
  const [type, setType] = useState('');
  const [limit, setLimit] = useState(60);
  useEffect(() => { setLimit(60); setType(''); }, [tab]);
  const list = useLib('activity', { kind: tab, q, type, limit }, [tab, q, type, limit], [tab, 'account']);
  const stats = useLib('stats', {}, [], ['orders', 'dividends', 'transactions', 'account']);
  const S = stats.data;
  const fx = m.d.fx || 1;
  const L = st.lib || {};
  const ks = L[tab] || {};
  const cur = m.cur;
  const money = (v, d = 0) => m.fmt.m(v * fx, d) + ' ' + cur;
  const months = lastMonths(24);
  const typeOpts = tab === 'orders' ? [['', t('All')], ['BUY', t('Buys')], ['SELL', t('Sells')], ['UNFILLED', t('Not executed')]]
    : tab === 'transactions' ? [['', t('All')], ['IN', t('Deposits')], ['OUT', t('Withdrawals')], ['INTEREST_ON_FREE_CASH', t('Interest')]] : null;
  const permName = { orders: 'History – Orders', dividends: 'History – Dividends', transactions: 'History – Transactions' }[tab];
  return (
    <div class="grid">
      <div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <Seg value={tab} onChange={v => nav.go('activity', v)} options={[['orders', t('Trades')], ['dividends', t('Dividends')], ['transactions', t('Deposits & withdrawals')]]} />
        <span style="flex:1"></span>
        <span class="muted" style="display:flex;align-items:center;gap:7px">
          {ks.state === 'syncing' && <Spinner size={11} />}
          {ks.state === 'syncing' ? t('Downloading… {n} so far', { n: ks.count || 0 }) : ks.syncedAt ? t('{n} items · synced {x}', { n: ks.count || 0, x: agoStr(ks.syncedAt, Date.now()) }) : ''}
        </span>
        <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" disabled={L.syncing} onClick={() => { api.lib('sync', { kinds: [tab] }); toast(t('Syncing history…'), 'ph-arrows-clockwise'); }}><i class="ph ph-arrows-clockwise"></i>{t('Sync')}</button>
      </div>
      <Gate status={ks} perm={permName} retry={() => api.lib('retry', { kind: tab })}>
        {S && tab === 'dividends' && <>
          <div class="kpis" style="grid-column:1/-1">
            <Kpi label={t('This year')} value={money(S.dividends.ytd)} />
            <Kpi label={t('Last 12 months')} value={money(S.dividends.last12)} sub={t('≈ {v} a month', { v: money(S.dividends.last12 / 12) })} />
            <Kpi label={t('All-time')} value={money(S.dividends.total)} sub={t('{n} payments', { n: S.dividends.count })} />
            <Kpi label={t('Yield on cost')} value={m.d.totalCost ? m.fmt(S.dividends.last12 * fx / m.d.totalCost * 100, 2) + ' %' : '—'} sub={t('last 12 months ÷ cost')} />
          </div>
          <Card title={t('Dividends by month')} style="grid-column:span 8">
            <Bars months={months} fmt={m.fmt} cur={cur} series={[{ label: t('Dividends'), color: CAT[1], get: k => (S.dividends.byMonth[k] || 0) * fx }]} />
          </Card>
          <Card title={t('Top payers')} style="grid-column:span 4">
            {S.dividends.byTicker.slice(0, 6).map(x => (
              <div class="lrow click" {...press(() => nav.go('instrument', x.ticker))}>
                <SymCell sym={x.sym} name={x.name} ticker={x.ticker} />
                <span class="num">{m.fmt.m(x.amount * fx, 0)} {cur}</span>
              </div>))}
          </Card>
        </>}
        {S && tab === 'transactions' && <>
          <div class="kpis" style="grid-column:1/-1">
            <Kpi label={t('Deposited')} value={money(S.cash.deposits)} sub={t('incl. transfers from other accounts')} />
            <Kpi label={t('Withdrawn')} value={money(S.cash.withdrawals)} sub={t('incl. card payments and transfers')} />
            <Kpi label={t('Net deposits')} value={money(S.cash.net)} sub={t('portfolio now {v}', { v: m.fmt.m(m.d.value, 0) })} />
            <Kpi label={t('Interest')} value={money(S.cash.interest)} color={S.cash.interest > 0 ? UP : undefined} sub={S.cash.fees ? t('fees {v}', { v: money(S.cash.fees, 2) }) : ''} />
          </div>
          <Card title={t('Deposits & withdrawals by month')} style="grid-column:1/-1">
            <Bars months={months} fmt={m.fmt} cur={cur} series={[
              { label: t('Deposits'), color: UP, get: k => (S.cash.byMonth[k] ? S.cash.byMonth[k].in : 0) * fx },
              { label: t('Withdrawals'), color: DOWN, get: k => (S.cash.byMonth[k] ? S.cash.byMonth[k].out : 0) * fx }]} />
          </Card>
        </>}
        {S && tab === 'orders' && (
          <div class="kpis" style="grid-column:1/-1">
            <Kpi label={t('Trades')} value={S.orders.count} sub={t('{b} buys · {s} sells', { b: S.orders.buys, s: S.orders.sells }) + (S.orders.unfilled ? ' · ' + t('{n} not executed', { n: S.orders.unfilled }) : '')} />
            <Kpi label={t('Bought')} value={money(S.orders.bought)} />
            <Kpi label={t('Sold')} value={money(S.orders.sold)} />
            <Kpi label={t('Realised P/L')} value={(S.orders.realized >= 0 ? '+' : '') + money(S.orders.realized)} color={S.orders.realized >= 0 ? UP : DOWN} sub={t('from sells in the history')} />
            <Kpi label={t('Fees & taxes')} value={money(S.orders.fees, 2)} sub={t('FX fees, stamp duty…')} />
          </div>
        )}
        <Card style="grid-column:1/-1" title={tab === 'orders' ? t('Trades') : tab === 'dividends' ? t('Payments') : t('Movements')} right={
          <div style="display:flex;gap:10px;align-items:center">
            {typeOpts && <Seg value={type} onChange={setType} options={typeOpts} size={10.5} />}
            {tab !== 'transactions' && <div class="search sm"><i class="ph ph-magnifying-glass"></i><input class="input" placeholder={t('Filter')} value={q} onInput={e => setQ(e.currentTarget.value)} /></div>}
          </div>}>
          {list.data && list.data.items.length ? <>
            {list.data.items.map(x => <ActivityRow x={{ ...x, kind: tab }} fmt={m.fmt} fx={fx} cur={cur} />)}
            {list.data.total > list.data.items.length && (
              <div style="display:flex;justify-content:center;padding-top:12px">
                <button class="btn btn-secondary" style="font-size:12.5px" onClick={() => setLimit(l => l + 100)}>{t('Show more ({n} left)', { n: list.data.total - list.data.items.length })}</button>
              </div>)}
          </> : <Empty icon="ph-clock-counter-clockwise" title={ks.state === 'syncing' || list.loading ? t('Downloading your history…') : q ? t('Nothing matches “{q}”', { q }) : t('Nothing here yet')}
            text={ks.state === 'syncing' ? t('The first download can take a few minutes — Trading 212 allows 20 history requests a minute.') : ''} />}
        </Card>
      </Gate>
    </div>
  );
}

export function Orders({ m }) {
  const { st } = useApp();
  const res = useLib('pending', {}, [], ['account']);
  const [busy, setBusy] = useState(false);
  const refresh = async () => { setBusy(true); await api.lib('pending', { force: true }); res.reload(); setTimeout(() => setBusy(false), 5200); };
  const list = res.data || [];
  return (
    <div class="grid">
      <Card style="grid-column:1/-1" title={t('Pending orders')} right={<>
        <span class="muted">{t('Read-only — manage orders in Trading 212.')}</span>
        <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" disabled={busy} onClick={refresh}>{busy ? <Spinner size={11} /> : <i class="ph ph-arrows-clockwise"></i>}{t('Refresh')}</button></>}>
        <Gate inCard status={st.lib && st.lib.pending} perm="Orders – Read" loading={res.loading && !res.data} retry={refresh}>
          {res.err && !list.length ? <Empty icon="ph-warning-circle" title={t('Couldn’t load orders')} text={res.err.message} />
            : list.length ? list.map(o => <PendingRow o={o} fmt={m.fmt} />)
              : <Empty icon="ph-check-circle" title={t('No pending orders')} text={t('Limit, stop and other waiting orders show up here.')} />}
        </Gate>
      </Card>
    </div>
  );
}
