// Tax page.
import { useState } from 'preact/hooks';
import { UP, DOWN, tint } from '../shared.js';
import { t } from '../i18n.js';
import { Seg } from '../settings-tabs.jsx';
import { useApp, useLib, dfmt, Card, More, Kpi, Chip, Spinner, Empty, SymCell, press, api, toast } from '../kit.jsx';

// ── taxes (Czech Republic) ──
const STATUS_TAX = () => ({ value: [t('Exempt (limit)'), UP], time: [t('Exempt (3 years)'), UP], taxable: [t('Taxable'), DOWN] });

export function TaxPage({ m }) {
  const { nav } = useApp();
  const [year, setYear] = useState(new Date().getFullYear() - (new Date().getMonth() < 3 ? 1 : 0));
  const res = useLib('tax', { year }, [year], ['orders', 'dividends', 'transactions', 'account']);
  const r = res.data;
  const L = useApp().st.lib || {};
  const money = (v, d = 0) => (v == null ? '—' : m.fmt.m(v, d) + ' ' + ((r && r.currency) || 'Kč'));
  const years = r && r.years && r.years.length ? r.years : [year];
  if (!r) return <Card><div style="display:flex;justify-content:center;padding:40px"><Spinner size={18} /></div></Card>;
  const S = r.sales, D = r.dividends;
  const missing = ['orders', 'dividends', 'transactions'].filter(k => L[k] && L[k].state === 'forbidden');
  return (
    <div class="grid">
      <div style="grid-column:1/-1;display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        <Seg value={year} onChange={setYear} options={years.slice(0, 6).map(y => [y, String(y)])} />
        <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={() => api.lib('taxCsv', { year }).then(x => { if (x && x.saved) toast(t('File saved'), 'ph-file-csv'); else if (x && x.error) toast(x.error.message, 'ph-warning-circle'); })}><i class="ph ph-download-simple"></i>{t('Export for Excel')}</button>
        <span style="flex:1"></span>
        <span class="muted" style="max-width:480px;text-align:right;line-height:1.45">{r.account === 'CZK' ? t('A guide for the Czech tax return, not tax advice. Amounts are converted by Trading 212; the law uses ČNB rates.') : t('A guide for the Czech tax return, not tax advice.')}</span>
      </div>
      {missing.length > 0 && <Card style="grid-column:1/-1"><Empty icon="ph-lock-simple" title={t('Some history is missing')} text={t('The API key lacks: {p}. Without it the overview is incomplete.', { p: missing.map(k => ({ orders: 'History – Orders', dividends: 'History – Dividends', transactions: 'History – Transactions' }[k])).join(', ') })} /></Card>}
      {r.currency !== 'CZK' && <Card style="grid-column:1/-1"><Empty icon="ph-warning" title={t('Account currency is {c}', { c: r.currency })} text={t('The 100 000 Kč limit and Czech tax are in CZK — convert the amounts below with ČNB rates.')} /></Card>}
      {r.account !== 'CZK' && r.rate && r.rate.rate && <div style="grid-column:1/-1;padding:0 8px"><p class="warnline" style="margin:0"><i class="ph ph-info"></i><span>
        {t('Converted from {c} with the tax office’s yearly rate, {r} Kč for {y}.', { c: r.account, r: m.fmt(r.rate.rate, 2), y: year })}{r.rate.exact ? '' : ' ' + t('The rate for this year isn’t out yet, the last known one is used.')}</span></p></div>}
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={t('Sales proceeds')} value={money(S.gross)} sub={S.valueTest ? t('under 100 000 Kč — all exempt') : t('over the 100 000 Kč limit')} color={S.valueTest ? UP : undefined} />
        <Kpi label={t('Taxable profit (§10)')} value={money(S.taxBase)} color={S.taxBase > 0 ? DOWN : UP} sub={S.profit < 0 ? t('loss {v} — only offsets gains of the same year', { v: m.fmt.m(S.profit, 0) }) : t('tax 15 % ≈ {v}', { v: money(S.taxBase * 0.15) })} />
        <Kpi label={t('Foreign dividends (gross)')} value={money(D.gross)} sub={t('withheld abroad ≈ {v}', { v: money(D.withheld) })} />
        <Kpi label={t('Tax on dividends to pay')} value={money(D.tax)} color={D.tax > 0 ? DOWN : UP} sub={t('15 % minus foreign tax credit')} />
        <Kpi label={t('Interest (§8)')} value={money(r.interest, 2)} sub={t('interest on cash from Trading 212')} />
      </div>
      <Card style="grid-column:1/-1" title={t('Sales in {y}', { y: year })} right={<span class="muted">{t('matched FIFO to purchases')}</span>}>
        {S.rows.length ? <>
          <div class="lhead"><span class="sc">{t('Instrument')}</span><span style="width:96px;text-align:right">{t('Held')}</span>
            <span style="width:110px;text-align:right">{t('Proceeds')}</span><span style="width:100px;text-align:right">{t('P/L')}</span><span style="width:150px;text-align:right">{t('Status')}</span></div>
          {S.rows.map(x => {
            const [sl, sc] = STATUS_TAX()[x.status];
            return (
              <div class="lrow click" {...press(() => nav.go('instrument', x.ticker))}>
                <SymCell sym={x.sym} name={dfmt(x.time) + ' · ' + m.fmt.m(x.qty, x.qty % 1 ? 4 : 0) + ' ' + t('pcs')} ticker={x.ticker} />
                <span class="num" style="width:96px;text-align:right;color:var(--color-neutral-400)">{x.days == null ? '?' : x.days >= 365 ? m.fmt(x.days / 365, 1) + ' ' + t('yrs') : x.days + ' ' + t('days')}</span>
                <span class="num" style="width:110px;text-align:right">{m.fmt.m(x.proceeds, 0)}</span>
                <span class="num" style={`width:100px;text-align:right;color:${x.pl == null ? 'var(--color-neutral-500)' : x.pl >= 0 ? UP : DOWN}`}>{x.pl == null ? t('unknown') : m.fmt.ms(x.pl, 0)}</span>
                <span style="width:150px;display:flex;justify-content:flex-end"><Chip color={sc} bg={tint(sc)}>{sl}</Chip></span>
              </div>
            );
          })}
          {S.unknownCost && <span class="t2" style="white-space:normal;margin-top:10px">{t('Some sold shares were bought before the downloaded history — their purchase price is missing; add it from your own records.')}</span>}
        </> : <Empty icon="ph-receipt" title={t('No sales in {y}', { y: year })} />}
      </Card>
      <Card style="grid-column:span 7" title={t('Dividends by country of the issuer')} right={<span class="muted">{t('withholding estimated')}</span>}>
        {D.rows.length ? <>
          <div class="lhead"><span class="sc">{t('Country')}</span><span style="width:70px;text-align:right">{t('Rate')}</span><span style="width:100px;text-align:right">{t('Received')}</span>
            <span style="width:100px;text-align:right">{t('Gross')}</span><span style="width:100px;text-align:right">{t('To pay in CZ')}</span></div>
          {D.rows.map(x => (
            <div class="lrow">
              <span class="sc" style="display:flex;flex-direction:column;gap:3px"><span class="t1">{x.country} · {x.count}×</span>{x.domestic && <span class="t2" style="white-space:normal;line-height:1.35">{t('taxed in CZ at source — not in the return')}</span>}</span>
              <span class="num" style="width:70px;text-align:right;color:var(--color-neutral-400)">{m.fmt(x.rate * 100, 1)} %</span>
              <span class="num" style="width:100px;text-align:right">{m.fmt.m(x.net, 2)}</span>
              <span class="num" style="width:100px;text-align:right">{m.fmt.m(x.gross, 2)}</span>
              <span class="num" style={`width:100px;text-align:right;color:${x.czTax > 0 ? DOWN : 'var(--color-neutral-400)'}`}>{x.domestic ? '—' : m.fmt.m(x.czTax, 2)}</span>
            </div>
          ))}
        </> : <Empty icon="ph-coins" title={t('No dividends in {y}', { y: year })} />}
      </Card>
      <Card style="grid-column:span 5" title={t('For the tax return')}>
        <div class="taxsum">
          <span class="lbl">{t('§10 — sale of securities')}</span>
          <div><span>{t('Taxable income')}</span><b>{money(S.taxProceeds)}</b></div>
          <div><span>{t('Expenses (purchase price)')}</span><b>{money(S.taxCost)}</b></div>
          <div><span>{t('Exempt income')}</span><b>{money(S.gross - S.taxProceeds)}</b></div>
          <span class="lbl" style="margin-top:12px">{t('§8 — foreign dividends (separate base, 15 %)')}</span>
          <div><span>{t('Gross dividends')}</span><b>{money(D.gross, 2)}</b></div>
          <div><span>{t('Tax paid abroad (credit)')}</span><b>{money(D.credit, 2)}</b></div>
          <span class="lbl" style="margin-top:12px">{t('§8 — interest')}</span>
          <div><span>{t('Interest received')}</span><b>{money(r.interest, 2)}</b></div>
        </div>
        <span class="t2" style="white-space:normal;line-height:1.5;margin-top:12px">{t('Rules used: value test 100 000 Kč a year, time test over 3 years{c}. Withholding is estimated by the issuer’s country (US 15 % with W-8BEN) — check the exact amounts in Trading 212’s annual statement or a CSV report.', { c: S.timeCap ? t(' (in {y} up to 40 mil. Kč)', { y: year }) : '' })}</span>
        <More onClick={() => nav.go('reports')}>{t('CSV report for the year')}</More>
      </Card>
      <Card style="grid-column:1/-1" title={t('Soon tax-free')} right={<span class="muted">{t('3-year test, next 12 months')}</span>}>
        {r.soon.length ? r.soon.map(x => (
          <div class="lrow click" {...press(() => nav.go('instrument', x.ticker))}>
            <SymCell sym={x.sym} name={m.fmt.m(x.qty, x.qty % 1 ? 4 : 0) + ' ' + t('pcs') + ' · ' + t('bought {d}', { d: dfmt(x.buyTime) })} ticker={x.ticker} />
            <span style="display:flex;flex-direction:column;align-items:flex-end;gap:4px">
              <span class="num">{dfmt(x.freeFrom)}</span>
              <span class="num" style={`font-size:11px;color:${x.gain >= 0 ? UP : DOWN}`}>{m.fmt.ms(x.gain, 0)}</span>
            </span>
          </div>
        )) : <Empty icon="ph-hourglass" title={t('Nothing in the next 12 months')} text={t('Lots of your holdings that pass the 3-year test show up here, with the date and the current gain.')} />}
      </Card>
    </div>
  );
}
