// Pies page.
import { UP, DOWN, tint } from '../shared.js';
import { t } from '../i18n.js';
import { F, GrowBar } from '../ui.jsx';
import { api, useApp, useLib, dfmt, Card, More, Kpi, Chip, Spinner, Empty, Gate, OTHER, catColor, Donut, SymCell, Fact, press } from '../kit.jsx';

// ── pies ─────────────────────────────────────────────────────
const PIE_STATUS = () => ({ AHEAD: [t('Ahead'), UP], ON_TRACK: [t('On track'), 'var(--color-accent-300)'], BEHIND: [t('Behind'), DOWN] });

export function Pies({ m, id }) {
  const { st, nav } = useApp();
  const res = useLib('pies', {}, [], ['pies', 'account']);
  if (id != null) return <PieDetail id={id} m={m} />;
  const list = res.data || [];
  return (
    <div class="grid">
      <div style="grid-column:1/-1">
        <Gate status={st.lib && st.lib.pies} perm="Pies – Read" loading={res.loading && !res.data} retry={() => api.lib('retry', { kind: 'pies' })}>
          {list.length ? (
            <div class="pies">
              {list.map(p => {
                const [sl, sc] = PIE_STATUS()[p.status] || [p.status, 'var(--color-neutral-400)'];
                const up = (p.result || 0) >= 0;
                return (
                  <div class="card click pie" {...press(() => nav.go('pies', p.id))}>
                    <div style="display:flex;align-items:center;gap:10px">
                      <span class="sym"><i class="ph ph-chart-pie-slice" style="font-size:14px"></i></span>
                      <span style={`font:500 13.5px/1.2 ${F};color:var(--color-neutral-100);flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap`}>{p.name || t('Pie #{id}', { id: p.id })}</span>
                      {p.status && <Chip color={sc}>{sl}</Chip>}
                    </div>
                    <div style="display:flex;align-items:baseline;gap:6px;margin-top:16px">
                      <span style={`font:560 24px/1 ${F};letter-spacing:-.02em;font-variant-numeric:tabular-nums`}>{m.fmt.m((p.value || 0) * (m.d.fx || 1), 0)}</span>
                      <span class="muted">{m.cur}</span>
                      <span style="flex:1"></span>
                      <span class="num" style={`color:${up ? UP : DOWN}`}>{m.fmt.ms((p.result || 0) * (m.d.fx || 1), 0)} · {m.fmt.signed(p.resultPct || 0, 2)} %</span>
                    </div>
                    {p.goal ? <>
                      <div style="height:4px;border-radius:2px;background:rgba(var(--ink-rgb),.07);overflow:hidden;margin-top:14px"><GrowBar color="linear-gradient(to right,var(--color-accent-700),var(--color-accent-400))" w={Math.min(100, (p.progress || 0) * 100) + '%'} /></div>
                      <span class="t2" style="margin-top:7px">{t('{p} % of goal {g}', { p: m.fmt((p.progress || 0) * 100, 0), g: m.fmt.m(p.goal * (m.d.fx || 1), 0) })}{p.endDate ? ' · ' + dfmt(p.endDate) : ''}</span>
                    </> : <span class="t2" style="margin-top:14px">{t('No goal set')}</span>}
                    <div style="display:flex;gap:16px;margin-top:14px;padding-top:12px;border-top:1px solid rgba(var(--ink-rgb),.07)">
                      <Fact label={t('Invested')} value={m.fmt.m((p.invested || 0) * (m.d.fx || 1), 0)} />
                      <Fact label={t('Cash')} value={m.fmt.m((p.cash || 0) * (m.d.fx || 1), 0)} />
                      <Fact label={t('Dividends')} value={p.dividends ? m.fmt.m((p.dividends.gained || 0) * (m.d.fx || 1), 0) : '—'} />
                      <Fact label={t('Holdings')} value={p.count == null ? '…' : p.count} />
                    </div>
                  </div>
                );
              })}
            </div>
          ) : <Card><Empty icon="ph-chart-pie-slice" title={res.err ? t('Couldn’t load pies') : t('No pies')} text={res.err ? res.err.message : t('Pies you create in Trading 212 show up here.')} /></Card>}
        </Gate>
      </div>
    </div>
  );
}

function PieDetail({ id, m }) {
  const { nav } = useApp();
  const res = useLib('pie', { id }, [id], ['pies']);
  const p = res.data;
  const fx = m.d.fx || 1;
  if (!p) return <Card><div style="display:flex;justify-content:center;padding:40px">{res.err ? <span class="muted">{res.err.message}</span> : <Spinner size={18} />}</div></Card>;
  const top = Math.max(1, ...p.instruments.map(i => Math.max(i.current || 0, i.expected || 0)));   // the bars share one scale
  const [sl] = PIE_STATUS()[p.status] || [p.status || '', 'var(--color-neutral-400)'];
  return (
    <div class="grid">
      <div class="kpis" style="grid-column:1/-1">
        <Kpi label={p.name || t('Pie #{id}', { id: p.id })} value={m.fmt.m((p.value || 0) * fx, 0) + ' ' + m.cur} sub={p.status ? sl : ''} color={undefined} />
        <Kpi label={t('Result')} value={m.fmt.ms((p.result || 0) * fx, 0) + ' ' + m.cur} color={(p.result || 0) >= 0 ? UP : DOWN} sub={m.fmt.signed(p.resultPct || 0, 2) + ' %'} />
        <Kpi label={t('Invested')} value={m.fmt.m((p.invested || 0) * fx, 0) + ' ' + m.cur} sub={p.created ? t('since {d}', { d: dfmt(p.created) }) : ''} />
        <Kpi label={t('Goal')} value={p.goal ? m.fmt.m(p.goal * fx, 0) + ' ' + m.cur : '—'} sub={p.goal ? t('{p} % reached', { p: m.fmt((p.progress || 0) * 100, 0) }) + (p.endDate ? ' · ' + dfmt(p.endDate) : '') : t('No goal set')} />
        <Kpi label={t('Dividends')} value={p.dividends ? m.fmt.m((p.dividends.gained || 0) * fx, 2) + ' ' + m.cur : '—'}
          sub={p.dividendAction ? (p.dividendAction === 'REINVEST' ? t('reinvested') : t('paid to cash')) : ''} />
      </div>
      <Card title={t('Composition')} style="grid-column:span 8" right={<><span class="muted">{t('current vs. target share')}</span><More onClick={() => nav.go('pies')}>{t('All pies')}</More></>}>
        {p.instruments.map((i, ix) => (
          <div class="lrow click" {...press(() => nav.go('instrument', i.ticker))}>
            <SymCell sym={i.sym} name={i.name} ticker={i.ticker} />
            {i.issues.length > 0 && <Chip color={DOWN} bg={tint(DOWN)}><i class="ph ph-warning"></i>{i.issues.map(x => x.name.replace(/_/g, ' ').toLowerCase()).join(', ')}</Chip>}
            <span style="width:150px;display:flex;flex-direction:column;gap:4px">
              <span style="position:relative;height:5px;border-radius:3px;background:rgba(var(--ink-rgb),.07)">
                <span style={`position:absolute;left:0;top:0;bottom:0;border-radius:3px;width:${(i.current || 0) / top * 100}%;background:${ix < 5 ? catColor(ix) : OTHER}`}></span>
                <span style={`position:absolute;top:-3px;bottom:-3px;width:2px;border-radius:1px;left:calc(${(i.expected || 0) / top * 100}% - 1px);background:var(--color-neutral-200)`} title={t('target')}></span>
              </span>
              <span class="t2" style="display:flex;justify-content:space-between"><span>{m.fmt(i.current || 0, 1)} %</span><span>{t('target {p} %', { p: m.fmt(i.expected || 0, 1) })}</span></span>
            </span>
            <span class="num" style="width:100px;text-align:right">{m.fmt.m((i.value || 0) * fx, 0)}</span>
            <span class="num" style={`width:74px;text-align:right;color:${(i.result || 0) >= 0 ? UP : DOWN}`}>{m.fmt.signed(i.resultPct || 0, 2)} %</span>
          </div>
        ))}
      </Card>
      <Card title={t('Allocation')} style="grid-column:span 4">
        <Donut items={p.instruments.map(i => ({ label: i.sym, value: i.value || 0 }))} fmt={m.fmt} center={(p.value || 0) * fx} size={150} />
      </Card>
    </div>
  );
}
