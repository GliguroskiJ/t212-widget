// Notifications page.
import { useState } from 'preact/hooks';
import { t } from '../i18n.js';
import { Seg } from '../settings-tabs.jsx';
import { api, useApp, useLib, Card, Spinner, Empty, toast, SymCell, NumberInput } from '../kit.jsx';
import { notifRoute, NotifRow, alertRules, RuleChip } from '../alerts.jsx';

export function NotificationsPage({ m }) {
  const { nav } = useApp();
  const [kind, setKind] = useState('');
  const res = useLib('notifications', { kind }, [kind], ['notifications']);
  const [busy, setBusy] = useState(false);
  const data = res.data || { items: [], alerts: {} };
  const open = x => { api.lib('notifRead', { ids: [x.id] }); nav.go(...notifRoute(x)); };
  const alerts = Object.entries(data.alerts || {});
  const held = (m.d && m.d.positions) || [];
  const [addTk, setAddTk] = useState('');
  const [addPct, setAddPct] = useState('3');
  return (
    <div class="grid">
      <Card style="grid-column:span 8" title={t('Notifications')} right={<>
        <Seg value={kind} onChange={setKind} size={12} options={[['', t('All')], ['news', t('News')], ['alert', t('Alerts')], ['event', t('Events')], ['mine', t('Reminders')]]} />
        <button type="button" class="tb" title={t('Check now')} aria-label={t('Check now')} disabled={busy} onClick={async () => { setBusy(true); await api.lib('checkNow'); res.reload(); setBusy(false); }}>{busy ? <Spinner size={12} /> : <i class="ph ph-arrow-clockwise"></i>}</button>
        <button type="button" class="tb" title={t('Mark all read')} aria-label={t('Mark all read')} onClick={() => api.lib('notifRead', { ids: 'all' })}><i class="ph ph-checks"></i></button></>}>
        {data.items.length ? data.items.map(x => <NotifRow x={x} fmt={m.fmt} onOpen={open} />)
          : <Empty icon="ph-bell" title={res.loading ? t('Loading…') : t('No notifications yet')} text={t('News about your companies, your price alerts and today’s results or dividend dates appear here.')} />}
      </Card>
      <Card style="grid-column:span 4" title={t('Price alerts')}>
        <span class="t2" style="white-space:normal;line-height:1.5;margin-bottom:12px">{t('Get notified when an instrument moves more than the set % today, crosses a price you choose, or moves away from your average buy price. Checked every 5 minutes while the app runs.')}</span>
        {alerts.map(([tk, a]) => (
          <div class="arule">
            <div class="lrow" style="border:0;padding-bottom:6px">
              <span style="flex:1;min-width:0;display:flex"><SymCell sym={a.sym} name={a.name} ticker={tk} /></span>
              <button type="button" class="tb" title={t('Remove all rules')} aria-label={t('Remove all rules')} onClick={() => api.lib('setAlert', { ticker: tk, clear: true }).then(() => { res.reload(); toast(t('Alert removed'), 'ph-bell-slash'); })}><i class="ph ph-trash"></i></button>
            </div>
            <div class="achips">{alertRules(a, m.fmt).map(r => <RuleChip r={r} />)}</div>
          </div>
        ))}
        <div class="aadd">
          <select class="input" aria-label={t('Choose a holding…')} value={addTk} onChange={e => setAddTk(e.currentTarget.value)}>
            <option value="">{t('Choose a holding…')}</option>
            {held.filter(p => !(data.alerts[p.ticker] && data.alerts[p.ticker].rules && data.alerts[p.ticker].rules.day)).map(p => <option value={p.ticker}>{p.sym} · {p.name}</option>)}
          </select>
          <NumberInput label={t('Price alerts') + ' %'} value={addPct} onChange={setAddPct} min={0.5} max={50} step={0.5} suffix="%" />
          <button class="btn btn-primary" style="font-size:12px" disabled={!addTk || !(Number(addPct) > 0)} onClick={() => {
            const p = held.find(x => x.ticker === addTk);
            api.lib('setAlert', { ticker: addTk, pct: Number(addPct), sym: p.sym, name: p.name, isin: p.isin }).then(() => { setAddTk(''); res.reload(); toast(t('Alert set'), 'ph-bell'); });
          }}><i class="ph ph-plus"></i>{t('Add')}</button>
        </div>
        <span class="t2" style="white-space:normal;line-height:1.5;margin-top:10px">{t('Adds a daily-move rule. Price levels and % from your purchase price are set on the instrument’s page (bell icon).')}</span>
      </Card>
    </div>
  );
}
