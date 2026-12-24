// Reports page.
import { useState, useEffect } from 'preact/hooks';
import { UP, DOWN } from '../shared.js';
import { t } from '../i18n.js';
import { F } from '../ui.jsx';
import { api, useApp, useLib, dfmt, Card, Chip, Spinner, Empty, Gate, toast, DateInput, isoDay } from '../kit.jsx';

export function Reports({ m }) {
  const { st } = useApp();
  const res = useLib('exports', {}, [], ['exports', 'account']);
  const yearStart = new Date(new Date().getFullYear(), 0, 1).getTime();
  const [from, setFrom] = useState(isoDay(yearStart));
  const [to, setTo] = useState(isoDay(Date.now()));
  const [inc, setInc] = useState({ orders: true, dividends: true, transactions: true, interest: true });
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(0);
  const [msg, setMsg] = useState(null);
  const [dl, setDl] = useState({});
  const list = res.data || [];
  const pending = list.some(r => ['Queued', 'Processing', 'Running'].includes(r.status));
  useEffect(() => {
    if (!pending) return;
    const i = setInterval(() => { api.lib('exports', { force: true }).then(() => res.reload()); }, 62e3);
    return () => clearInterval(i);
  }, [pending]);
  const create = async () => {
    setMsg(null); setBusy(true);
    const f = new Date(from + 'T00:00:00').getTime(), tt = new Date(to + 'T23:59:59').getTime();
    const r = await api.lib('requestExport', { from: f, to: tt, ...inc });
    if (r && r.error) setMsg({ ok: false, text: r.error.message });
    else { toast(t('Report requested'), 'ph-file-csv'); setMsg({ ok: true, text: t('Report requested — Trading 212 prepares it in a minute or two.') }); setTimeout(() => { api.lib('exports', { force: true }).then(() => res.reload()); }, 8000); }
    // Trading 212 allows one report request per 30 s — show the wait instead of a dead button
    const until = Date.now() + 31e3;
    setWait(31);
    const iv = setInterval(() => { const s = Math.ceil((until - Date.now()) / 1000); setWait(s > 0 ? s : 0); if (s <= 0) { clearInterval(iv); setBusy(false); } }, 1000);
  };
  const download = async r => {
    setDl(x => ({ ...x, [r.id]: 'busy' }));
    const out = await api.lib('download', { id: r.id });
    setDl(x => ({ ...x, [r.id]: out && out.saved ? 'done' : out && out.error ? 'err' : null }));
  };
  const presets = [[t('This year'), yearStart, Date.now()], [t('Last year'), new Date(new Date().getFullYear() - 1, 0, 1).getTime(), yearStart - 1], [t('Last 12 months'), Date.now() - 365 * 86400e3, Date.now()]];
  const STAT = { Finished: [t('Ready'), UP], Failed: [t('Failed'), DOWN], Canceled: [t('Cancelled'), 'var(--color-neutral-500)'] };
  return (
    <div class="grid">
      <Card title={t('New CSV report')} style="grid-column:span 5">
        <div style="display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;gap:6px;flex-wrap:wrap">{presets.map(([l, a, b]) => <button class="btn btn-secondary" style="font-size:11.5px;padding:4px 9px" onClick={() => { setFrom(isoDay(a)); setTo(isoDay(b)); }}>{l}</button>)}</div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div style="display:flex;flex-direction:column;gap:6px"><span class="lbl">{t('From')}</span><DateInput value={from} max={to} onChange={setFrom} /></div>
            <div style="display:flex;flex-direction:column;gap:6px"><span class="lbl">{t('To')}</span><DateInput value={to} min={from} onChange={setTo} align="right" /></div>
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            {[['orders', t('Trades')], ['dividends', t('Dividends')], ['transactions', t('Deposits & withdrawals')], ['interest', t('Interest')]].map(([k, l]) => (
              <label class="check"><input type="checkbox" checked={inc[k]} onChange={e => setInc(x => ({ ...x, [k]: e.currentTarget.checked }))} /><span>{l}</span></label>
            ))}
          </div>
          <div style="display:flex;align-items:center;gap:12px">
            <button class="btn btn-primary" style="font-size:13px" disabled={busy || !from || !to || !Object.values(inc).some(Boolean)} onClick={create}>{busy && !wait ? <Spinner size={12} /> : <i class="ph ph-file-csv"></i>}{t('Create report')}</button>
            {wait > 0 && <span class="muted">{t('Next report possible in {n} s', { n: wait })}</span>}
            {!Object.values(inc).some(Boolean) && <span class="muted">{t('Tick at least one type of data')}</span>}
          </div>
          {msg && <span style={`display:flex;gap:7px;align-items:flex-start;font:400 11.5px/1.5 ${F};color:${msg.ok ? 'var(--color-neutral-400)' : DOWN}`}><i class={'ph ' + (msg.ok ? 'ph-hourglass' : 'ph-warning-circle')} style="font-size:14px;flex:none"></i>{msg.text}</span>}
          <span class="t2" style="line-height:1.5;white-space:normal">{t('The same CSV as Trading 212 → History → Export. It is saved where you choose; the app keeps no copy.')}</span>
        </div>
      </Card>
      <Card title={t('Reports')} style="grid-column:span 7" right={pending ? <span class="muted" style="display:flex;gap:6px;align-items:center"><Spinner size={11} />{t('preparing…')}</span> : null}>
        <Gate inCard status={st.lib && st.lib.exports} perm="History – Orders / Dividends / Transactions" loading={res.loading && !res.data}>
          {list.length ? list.map(r => {
            const [sl, sc] = STAT[r.status] || [t('Preparing'), 'var(--color-accent-300)'];
            const inc = r.include || {};
            const parts = [inc.includeOrders && t('Trades'), inc.includeDividends && t('Dividends'), inc.includeTransactions && t('Transactions'), inc.includeInterest && t('Interest')].filter(Boolean);
            return (
              <div class="lrow">
                <span class="ico"><i class="ph ph-file-csv"></i></span>
                <span style="display:flex;flex-direction:column;gap:3px;flex:1;min-width:0">
                  <span class="t1">{dfmt(r.from)} – {dfmt(r.to)}</span>
                  <span class="t2">{parts.join(' · ') || '—'} · #{r.id}</span>
                </span>
                <span style="width:110px;display:flex;justify-content:flex-end"><Chip color={sc}>{sl}</Chip></span>
                <span style="width:120px;display:flex;justify-content:flex-end">
                  {r.status === 'Finished' && r.link && <button class="btn btn-secondary" style="font-size:12px;padding:5px 10px" disabled={dl[r.id] === 'busy'} onClick={() => download(r)}>
                    {dl[r.id] === 'busy' ? <Spinner size={11} /> : dl[r.id] === 'done' ? <i class="ph ph-check" style={`color:${UP}`}></i> : <i class="ph ph-download-simple"></i>}{t('Download')}</button>}
                </span>
              </div>
            );
          }) : <Empty icon="ph-file-csv" title={res.err ? t('Couldn’t load reports') : t('No reports yet')} text={res.err ? res.err.message : t('Create one on the left — it appears here when it is ready.')} />}
        </Gate>
      </Card>
    </div>
  );
}
