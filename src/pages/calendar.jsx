// Calendar page.
import { useState } from 'preact/hooks';
import { UP, agoStr, inkOf } from '../shared.js';
import { t, locale } from '../i18n.js';
import { api, useApp, useLib, dfmt, Card, Spinner, Empty, Logo, EV, dayKey, press } from '../kit.jsx';

export function CalendarPage({ m }) {
  const { nav } = useApp();
  const res = useLib('calendar', {}, [], ['calendar', 'dividends', 'account']);
  const now = new Date();
  const [view, setView] = useState(new Date(now.getFullYear(), now.getMonth(), 1));
  const [sel, setSel] = useState(null);
  const [show, setShow] = useState({ earnings: true, exdiv: true, divpay: true, paid: true });
  const data = res.data || { events: [] };
  const evs = data.events.filter(e => show[e.type]);
  const byDay = {};
  for (const e of evs) (byDay[dayKey(e.time)] = byDay[dayKey(e.time)] || []).push(e);
  const first = new Date(view.getFullYear(), view.getMonth(), 1);
  const off = (first.getDay() + 6) % 7;
  const cells = [...Array(42)].map((_, i) => new Date(view.getFullYear(), view.getMonth(), 1 - off + i));
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const wk = [...Array(7)].map((_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(locale(), { weekday: 'short' }).replace('.', ''));
  const upcoming = data.events.filter(e => e.type !== 'paid' && e.time >= today.getTime()).slice(0, 14);
  const fx = m.d.fx || 1;
  const E = EV();
  const selList = sel ? (byDay[sel] || []) : null;
  return (
    <div class="grid">
      <Card style="grid-column:span 8" title={view.toLocaleDateString(locale(), { month: 'long', year: 'numeric' })} right={<>
        <button type="button" class="tb" aria-label={t('Previous month')} onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() - 1, 1))}><i class="ph ph-caret-left"></i></button>
        <button class="btn btn-ghost" style="font-size:12px" onClick={() => setView(new Date(now.getFullYear(), now.getMonth(), 1))}>{t('Today')}</button>
        <button type="button" class="tb" aria-label={t('Next month')} onClick={() => setView(v => new Date(v.getFullYear(), v.getMonth() + 1, 1))}><i class="ph ph-caret-right"></i></button></>}>
        <div class="calf">
          {Object.entries(E).map(([k, [l, ic, c]]) => (
            <button class={'calchip' + (show[k] ? ' on' : '')} onClick={() => setShow(s => ({ ...s, [k]: !s[k] }))}><span style={`background:${c}`}></span>{l}</button>
          ))}
        </div>
        <div class="calgrid">
          {wk.map(w => <span class="calwk">{w}</span>)}
          {cells.map(d => {
            const k = dayKey(d), list = byDay[k] || [];
            const out = d.getMonth() !== view.getMonth();
            return (
              <button class={'calday' + (out ? ' out' : '') + (+d === +today ? ' today' : '') + (sel === k ? ' sel' : '') + (list.length ? ' has' : '')} onClick={() => setSel(s => (s === k ? null : k))}>
                <span class="caln">{d.getDate()}</span>
                <span class="calev">{list.slice(0, 3).map(e => <span class="calpill" style={`--c:${E[e.type][2]}`} title={E[e.type][0] + ' · ' + e.sym}>{e.sym}</span>)}
                  {list.length > 3 && <span class="calmore">+{list.length - 3}</span>}</span>
              </button>
            );
          })}
        </div>
      </Card>
      <Card style="grid-column:span 4" title={selList ? dfmt(selList[0] ? selList[0].time : cells.find(d => dayKey(d) === sel) || Date.now()) : t('Upcoming')}
        right={selList ? <button type="button" class="link" onClick={() => setSel(null)}>{t('Upcoming')}<i class="ph ph-caret-right"></i></button> : (data.running ? <Spinner size={12} /> : <button class="tb" title={t('Refresh')} onClick={() => api.lib('calendar', { refresh: true }).then(() => res.reload())}><i class="ph ph-arrow-clockwise"></i></button>)}>
        {(selList || upcoming).length ? (selList || upcoming).map(e => {
          const [l, ic, c] = E[e.type];
          return (
            <div class="lrow click" {...press(() => nav.go('instrument', e.ticker))}>
              <Logo ticker={e.ticker} sym={e.sym} badge={ic} badgeColor={c} />
              <span style="display:flex;flex-direction:column;gap:3px;min-width:0;flex:1">
                <span class="t1">{e.sym} · <span style={`color:${inkOf(c)};font-weight:500`}>{l}</span></span>
                <span class="t2">{dfmt(e.time, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}{e.estimate ? ' · ' + t('estimate') : ''}
                  {e.type === 'earnings' && e.eps != null ? ' · ' + t('EPS est. {v}', { v: m.fmt(e.eps, 2) }) : ''}</span>
              </span>
              {e.type === 'paid' && <span class="num" style={`color:${UP}`}>+{m.fmt.m((e.amount || 0) * fx, 2)} {m.cur}</span>}
            </div>
          );
        }) : <Empty icon="ph-calendar-dots" title={res.loading || data.running ? t('Collecting dates…') : selList ? t('Nothing on this day') : t('Nothing coming up')}
          text={data.error ? t('Yahoo Finance didn’t answer ({e}). Trying again later.', { e: data.error }) : t('Results and dividend dates of your holdings, collected from Yahoo Finance twice a day. ETFs usually have none.')} />}
        {data.at && <span class="t2" style="margin-top:10px">{t('Updated {x}', { x: agoStr(data.at, Date.now()) })}</span>}
      </Card>
    </div>
  );
}
