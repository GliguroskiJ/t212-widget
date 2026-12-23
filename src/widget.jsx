import { render } from 'preact';
import { useState, useEffect, useRef, useMemo, useCallback } from 'preact/hooks';
import {
  DOWN, applyTheme, ditheredBg, applyMotion, moodOf, onSystemTheme, agoStr, hhmm, linePath
} from './shared.js';
import {
  F, useNow, Dot, ClosedChip, BigValue, FillChart, Chart, RangeChips, Btn, useModel,
  Stat, GrowBar, axisLabels, Mini, Alloc, errorCopy, Connect, rovingKeys
} from './ui.jsx';
import { t, setLang } from './i18n.js';
import { marketStatus } from '../main/market.js';

const api = window.api;
const POPOVER = new URLSearchParams(location.search).get('mode') === 'popover';
const SIZE_KEY = POPOVER ? 'popoverSize' : 'size';


// ── widget menu (dots-three) ─────────────────────────────────
function CornerMenu({ settings }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const off = e => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const esc = e => { if (e.key === 'Escape') setOpen(false); };
    window.addEventListener('mousedown', off); window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('mousedown', off); window.removeEventListener('keydown', esc); };
  }, [open]);
  const act = fn => () => { setOpen(false); fn(); };
  const sizes = [['small', 'S', 'Small'], ['medium', 'M', 'Medium'], ['large', 'L', 'Large'], ['rail', 'R', 'Rail']];
  return (
    <div ref={ref} class="ia">
      <button type="button" class={'corner ia' + (open ? ' on' : '')} title={t('Menu')} onClick={() => setOpen(o => !o)}>
        <i class="ph ph-dots-three" style="font-size:15px"></i></button>
      {open && (
        <div class="menu ia">
          <button class="mi" onClick={act(() => api.refresh())}><i class="ph ph-arrow-clockwise"></i>{t('Refresh now')}</button>
          <div class="msep"></div>
          <div class="mlabel">{t('Widget size')}</div>
          <div class="msizes">
            {sizes.map(([k, s, tt]) => (
              <button class={'msz' + (settings[SIZE_KEY] === k ? ' on' : '')} title={t(tt)} onClick={() => api.setSettings({ [SIZE_KEY]: k })}>{s}</button>
            ))}
          </div>
          {!POPOVER && <>
          <button class="mi" onClick={act(() => api.setSettings({ lockPosition: !settings.lockPosition }))}>
            <i class={'ph ' + (settings.lockPosition ? 'ph-lock-simple-open' : 'ph-lock-simple')}></i>{settings.lockPosition ? t('Unlock position') : t('Lock position')}</button>
          <button class="mi" onClick={act(() => api.setSettings({ alwaysOnTop: !settings.alwaysOnTop }))}>
            <i class="ph ph-push-pin"></i>{settings.alwaysOnTop ? t('Don\u2019t keep on top') : t('Keep on top')}</button>
          </>}
          <button class="mi" onClick={act(() => api.setSettings({ privacy: !settings.privacy }))}><i class={'ph ' + (settings.privacy ? 'ph-eye' : 'ph-eye-slash')}></i>{settings.privacy ? t('Show amounts') : t('Hide amounts')}</button>
          <button class="mi" onClick={act(() => api.openApp())}><i class="ph ph-app-window"></i>{t('Open app')}</button>
          <button class="mi" onClick={act(() => api.openSettings())}><i class="ph ph-gear-six"></i>{t('Settings…')}</button>
          <div class="msep"></div>
          {!POPOVER && <button class="mi" onClick={act(() => api.hideWidget())}><i class="ph ph-eye-slash"></i>{t('Hide widget')}</button>}
          <button class="mi danger" onClick={act(() => api.quit())}><i class="ph ph-power"></i>{t('Quit')}</button>
        </div>
      )}
    </div>
  );
}


// value, change and "today" — the same block in every size
function Head({ m, st, closed, now, size, dec, label = true }) {
  return (
    <div style="display:flex;flex-direction:column;gap:11px;min-width:0">
      {label && <span class="wlabel">{closed ? t('At close') : t('Portfolio')}<span style="flex:1"></span>
        {closed ? <ClosedChip /> : <Dot color={m.trend} />}</span>}
      <BigValue m={m} size={size} dec={dec} dim={closed} />
      <span class="wchg" style={`color:${closed ? 'var(--color-neutral-300)' : m.flashC}`}>{m.chgPctStr} %<span>{m.chgAbsStr}</span><small>{m.chgLabel}</small></span>
    </div>
  );
}
const foot = (closed, st, now) => (closed ? `${t('Opens in {x}', { x: st.market.opensIn || '—' })} · ${st.market.names}` : t('Updated {x}', { x: agoStr(st.lastSync, now) }));

function Small({ m, st, now, closed }) {
  return (
    <div class="wsize" style="width:300px;height:304px;padding:22px 0 0">
      <div style="padding:0 22px"><Head m={m} st={st} closed={closed} size={36} /></div>
      <FillChart values={m.values} tipFor={m.tipFor} pad={8} sw={2} color={m.trend} gid="gS" closed={closed} animKey={st.range} marker mr={3} pr={5} tail={20} wrapStyle="margin-top:10px" />
      <span class="wfoot" style="padding:10px 22px 17px">{foot(closed, st, now)}</span>
    </div>
  );
}

function Medium({ m, st, now, closed, settings }) {
  const setRange = r => api.setSettings({ range: r });
  return (
    <div class="wsize" style="width:620px;height:304px;padding:22px 0 0">
      <div style="display:flex;align-items:flex-start;gap:20px;padding:0 24px">
        <Head m={m} st={st} closed={closed} size={42} dec label={false} />
        <span style="flex:1"></span>
        <div style="display:flex;flex-direction:column;align-items:flex-end;gap:10px;padding-right:14px">
          <RangeChips range={settings.range} onPick={setRange} list={['1D', '1W', '1M', '6M', 'YTD', '1Y']} size={11.5} padX={8} />
          <span class="wfoot" style="display:flex;align-items:center;gap:6px">{closed ? <><i class="ph ph-moon"></i>{t('Opens in {x}', { x: st.market.opensIn || '—' })}</> : <><Dot color={m.trend} />{agoStr(st.lastSync, now)}</>}</span>
        </div>
      </div>
      <FillChart values={m.values} tipFor={m.tipFor} pad={10} sw={2} color={m.trend} gid="gM" marker mr={3.2} pr={5.5} tail={24}
        draw={1.2} fade={1.3} fadeDelay={.35} closed={closed} animKey={settings.range} wrapStyle="margin-top:6px" />
      <div class="wstrip">
        {m.positions.slice(0, 3).map(p => (
          <span title={p.name}><b>{p.sym}</b><em style={`color:${p.color}`}>{p.pctStr} %</em></span>
        ))}
        {!m.positions.length && <span>{t('No open positions')}</span>}
        <span style="flex:1"></span>
        <span class="cash">{t('Free cash')}<b>{m.cashStr} {m.cur}</b></span>
      </div>
    </div>
  );
}


// one holding: name, weight bar, value and return
const RailRow = ({ p }) => (
  <div class="wrow" title={p.name}>
    <span class="t1">{p.sym}</span><span class="wv">{p.valStr}</span><span class="wp" style={`color:${p.color}`}>{p.pctStr} %</span>
    <span class="wbarr"><GrowBar color={p.color} w={p.barW} dur={1.1} /></span>
  </div>
);
function Rail({ m, st, now, closed, settings }) {
  return (
    <div class="wsize" style="width:320px;height:704px;padding:24px 0 20px">
      <div style="padding:0 22px"><Head m={m} st={st} closed={closed} size={38} /></div>
      <Chart values={m.values} tipFor={m.tipFor} w={320} h={132} pad={10} sw={2} color={m.trend} gid="gR" marker mr={3} pr={5} tail={22} draw={1.2} closed={closed} animKey={settings.range} />
      <div class="scroll" style="flex:1;min-height:0;padding:12px 14px 0;display:flex;flex-direction:column;gap:2px">
        {m.positions.map(p => <RailRow p={p} />)}
        {!m.positions.length && <span class="wfoot" style="padding:8px">{t('No open positions')}</span>}
      </div>
      <div style="display:flex;justify-content:space-between;padding:16px 22px 0">
        <Stat label={t('Cash')} value={`${m.cashStr} ${m.cur}`} />
        <div style="text-align:right"><Stat label={t('Dividends YTD')} value={m.divFull} title={m.divTitle} /></div>
      </div>
      <span class="wfoot" style="padding:12px 22px 0">{foot(closed, st, now)}</span>
    </div>
  );
}


function Large({ m, st, now, closed, settings }) {
  const view = settings.largeView || 'chart';
  const setView = v => api.setSettings({ largeView: v });
  const [openRow, setOpenRow] = useState(null);
  const views = [['chart', t('Chart')], ['positions', t('Positions')], ['alloc', t('Allocation')]];
  return (
    <div class="wsize" style="width:620px;height:620px;padding:26px 0 22px">
      <div style="display:flex;align-items:flex-start;gap:20px;padding:0 26px">
        <Head m={m} st={st} closed={closed} size={50} dec label={false} />
        <span style="flex:1"></span>
        <span class="wfoot" style="display:flex;align-items:center;gap:6px;padding:6px 18px 0 0">{closed ? <ClosedChip /> : <><Dot color={m.trend} />{agoStr(st.lastSync, now)}</>}</span>
      </div>
      <div style="display:flex;align-items:center;padding:20px 26px 0">
        <div class="chips ia" role="tablist" onKeyDown={rovingKeys}>
          {views.map(([k, l]) => <button type="button" role="tab" aria-selected={view === k} tabIndex={view === k ? 0 : -1} class={'chip seg' + (view === k ? ' on' : '')} style="font-size:12.5px" onClick={() => setView(k)}>{l}</button>)}
        </div>
        <span style="flex:1"></span>
        {view === 'chart' && <RangeChips range={settings.range} onPick={r => api.setSettings({ range: r })} list={['1D', '1W', '1M', '6M', 'YTD', '1Y', 'ALL']} size={11.5} padX={8} />}
      </div>

      {view === 'chart' && (
        <div key="chart" style="display:flex;flex-direction:column;flex:1;min-height:0;animation:nfade .3s ease both">
          <FillChart values={m.values} tipFor={m.tipFor} pad={16} sw={2.2} color={m.trend} gid="gL" marker mr={3.6} pr={6} tail={26}
            draw={1.3} fade={1.3} fadeDelay={.35} closed={closed} animKey={settings.range} wrapStyle="margin-top:12px" />
          <div class="wfoot" style="display:flex;justify-content:space-between;padding:8px 26px 0">{axisLabels(m.d.series, settings.range).map(l => <span>{l}</span>)}</div>
        </div>
      )}

      {view === 'positions' && (
        <div key="pos" class="scroll" style="display:flex;flex-direction:column;flex:1;min-height:0;gap:2px;padding:14px 16px 0;animation:nfade .3s ease both">
          {m.positions.map(p => {
            const open = openRow === p.ticker, flip = () => setOpenRow(o => (o === p.ticker ? null : p.ticker));
            return (
              <div class={'wpos ia' + (open ? ' on' : '')} role="button" tabIndex={0} aria-expanded={open} onClick={flip} onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); flip(); } }}>
                <div style="display:flex;align-items:center;gap:12px">
                  <span style="flex:1;min-width:0;display:flex;flex-direction:column;gap:4px"><span class="t1">{p.sym}</span><span class="t2">{p.name}</span></span>
                  <svg viewBox="0 0 72 22" width="72" height="22" preserveAspectRatio="none" style="display:block;flex:none" aria-hidden="true">
                    <path d={linePath(p.spark.length > 1 ? p.spark : [1, 1], 72, 22, 2)} fill="none" stroke={p.color} stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" style="animation:ndraw .9s ease both"></path>
                  </svg>
                  <span class="num" style="width:92px;text-align:right">{p.valStr}</span>
                  <span class="num" style={`width:72px;text-align:right;color:${p.color}`}>{p.pctStr} %</span>
                </div>
                {open && (
                  <div style="display:flex;gap:30px;margin-top:12px;animation:nfade .25s ease both">
                    <Mini label={t('Qty')} value={m.fmt.m(p.qty, p.qty % 1 ? 4 : 0)} />
                    <Mini label={t('Avg price')} value={`${m.fmt(p.avg, 2)} ${p.avgCur}`} />
                    <Mini label={t('P/L')} value={`${m.fmt.ms(p.pl, 0)} ${m.cur}`} color={p.color} />
                    <Mini label={t('Weight')} value={`${p.allocStr} %`} />
                  </div>
                )}
              </div>
            );
          })}
          {!m.positions.length && <span class="wfoot" style="padding:10px">{t('No open positions yet.')}</span>}
        </div>
      )}

      {view === 'alloc' && <div style="flex:1;min-height:0;display:flex;padding:0 26px"><Alloc m={m} /></div>}

      <div style="display:flex;gap:26px;padding:18px 26px 0">
        <Stat label={t('Free cash')} value={`${m.cashStr} ${m.cur}`} />
        <Stat label={t('All-time')} value={`${m.allTimeStr} ${m.cur}`} color={m.allTimeColor} />
        <Stat label={t('Dividends YTD')} value={m.divStr} title={m.divTitle} />
        <span style="flex:1"></span>
        {closed && <Stat label={st.market.names} value={t('Opens in {x}', { x: st.market.opensIn || '—' })} />}
      </div>
    </div>
  );
}


// ── states ───────────────────────────────────────────────────
const DIMS = { small: [300, 304], medium: [620, 304], large: [620, 620], rail: [320, 704] };

// the silhouette of the size that is coming, nothing more
function Loading({ size }) {
  const [w, h] = DIMS[size];
  const big = size === 'large';
  const rows = size === 'rail' ? 6 : 0;
  return (
    <div class="wsize" role="status" aria-label={t('Loading…')} style={`width:${w}px;height:${h}px;padding:${big ? 28 : 24}px 24px`}>
      <div class="skel" style={`width:${size === 'small' || size === 'rail' ? 190 : big ? 290 : 240}px;height:${big ? 44 : 34}px;border-radius:12px`}></div>
      <div class="skel" style="width:130px;height:14px;margin-top:14px"></div>
      <div class="skel" style={`width:100%;${rows ? 'height:120px' : 'flex:1'};margin-top:24px;border-radius:16px`}></div>
      {Array.from({ length: rows }, () => <div class="skel" style="width:100%;height:38px;border-radius:12px;margin-top:10px"></div>)}
      <span class="wfoot" style="margin-top:16px">{t('Loading your portfolio…')}</span>
    </div>
  );
}


function ErrorBlock({ st, now, compact }) {
  const c = errorCopy(st.error);
  const secs = st.error && st.error.retryAt ? Math.max(0, Math.round((st.error.retryAt - now) / 1000)) : null;
  const hasData = !!st.data;
  return (
    <div style={`display:flex;flex-direction:column;justify-content:center;gap:${compact ? 9 : 12}px`}>
      <div style="display:flex;align-items:center;gap:9px">
        <i class="ph ph-warning-circle" style={`font-size:17px;color:${DOWN}`}></i>
        <span style={`font:600 ${compact ? 14 : 16}px/1.2 ${F};color:var(--color-neutral-100)`}>{c.title}</span>
      </div>
      <p style={`font:450 ${compact ? 12 : 13}px/1.5 ${F};color:var(--color-neutral-400);margin:0;max-width:52ch`}>
        {c.network ? t('No answer from Trading 212 — check your internet connection.') : <>{t('Trading 212 returned')} <span style={`color:${DOWN}`}>{c.code}</span>.</>}
        {' '}{c.hint}{hasData ? ' ' + t('Values are from the last successful sync and are no longer live.') : ''}</p>
      <div style="display:flex;gap:9px;margin-top:4px">
        <Btn kind="primary" onClick={() => api.openSettings('account')}>{t('Reconnect')}</Btn>
        <Btn kind="ghost" onClick={() => api.refresh()} style="color:var(--color-neutral-400)">{t('Retry')}</Btn>
      </div>
      {secs != null && <span class="wfoot">{t('Next automatic retry in {n} s', { n: secs })}</span>}
    </div>
  );
}

function ErrorView({ size, m, st, now }) {
  const [w, h] = DIMS[size];
  const narrow = size === 'small' || size === 'rail';
  const last = m.d && (
    <div style="display:flex;flex-direction:column;gap:9px;opacity:.7">
      <span class="wlabel">{t('Last known · {t}', { t: hhmm(st.lastSync) })}</span>
      <BigValue m={m} size={size === 'small' ? 26 : 34} dim />
    </div>
  );
  return (
    <div class="wsize" style={`width:${w}px;height:${h}px;padding:${narrow ? 22 : 26}px;${narrow ? '' : 'justify-content:space-between'}`}>
      {last}
      <div style={narrow ? `margin-top:${last ? 'auto' : '18px'}` : last ? '' : 'margin:auto 0'}><ErrorBlock st={st} now={now} compact={narrow} /></div>
    </div>
  );
}


// ── app ──────────────────────────────────────────────────────
function App({ init }) {
  const [st, setSt] = useState(init.state);
  const [settings, setSettings] = useState(init.settings);
  const now = useNow(1000);
  useEffect(() => { api.onState(setSt); api.onSettings(setSettings); }, []);
  const [, sysTick] = useState(0);
  useEffect(() => onSystemTheme(() => { applied.current = ''; sysTick(n => n + 1); }), []);
  const themeKey = [settings.theme, settings.accent, settings.tint, settings.textColor, settings.bgColor, (settings.bgColors || []).join()].join('|');
  const applied = useRef('');
  if (applied.current !== themeKey) { applied.current = themeKey; applyTheme(settings.theme, settings.accent, settings.tint, settings.textColor, settings.bgColor, settings.bgColors); }
  setLang(settings.language || 'cs');
  useEffect(() => applyMotion(settings.motion), [settings.motion]);

  // click-through outside the card; manual dragging on the card
  useEffect(() => {
    let inside = null;
    const mv = e => {
      if (POPOVER) return;
      const i = !!(e.target && e.target.closest && e.target.closest('.wg'));
      if (i !== inside) { inside = i; api.setIgnoreMouse(!i); }
    };
    window.addEventListener('mousemove', mv);
    if (!POPOVER) api.setIgnoreMouse(true);
    return () => window.removeEventListener('mousemove', mv);
  }, []);
  const dragging = useRef(false);
  const onDown = useCallback(e => {
    if (POPOVER || e.button !== 0 || settings.lockPosition) return;
    if (e.target.closest('.ia, button, input, a, label, form, .menu')) return;
    dragging.current = true;
    e.currentTarget.setPointerCapture(e.pointerId);
    api.drag('start');
  }, [settings.lockPosition]);
  const onMove = useCallback(() => { if (dragging.current) api.drag('move'); }, []);
  const onUp = useCallback(e => {
    if (!dragging.current) return;
    dragging.current = false;
    try { e.currentTarget.releasePointerCapture(e.pointerId); } catch {}
    api.drag('end');
  }, []);

  // market clock runs locally so "Opens in" counts down live and flips exactly on time
  const market = useMemo(() => marketStatus(new Date(now), st.marketCodes), [Math.floor(now / 1000), (st.marketCodes || []).join()]);
  useEffect(() => {
    if (!POPOVER) return;
    const k = e => { if (e.key === 'Escape') api.hidePopover(); };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, []);
  const m = useModel(st, settings);
  const status = (st.status === 'live' || st.status === 'closed') && st.data
    ? (market.open || !settings.pauseWhenClosed ? 'live' : 'closed') : st.status;
  let size = settings[SIZE_KEY] || 'medium';
  let body;
  if (status === 'first-run') { size = 'medium'; body = <Connect st={st} settings={settings} />; }
  else if (!st.data && status !== 'error') body = <Loading size={size} />;
  else if (status === 'error') body = <ErrorView size={size} m={m} st={st} now={now} />;
  else {
    const closed = status === 'closed';
    const P = { m, st: { ...st, market, range: settings.range }, now, closed, settings };
    body = size === 'small' ? <Small {...P} /> : size === 'large' ? <Large {...P} /> : size === 'rail' ? <Rail {...P} /> : <Medium {...P} />;
  }
  const [w, h] = DIMS[size] || DIMS.medium;
  // the light at the top of the card is the day itself: colour = up or down, strength = how much
  const mood = status === 'live' || status === 'closed' ? moodOf(m.chgPct, status === 'closed') : null;
  const sys = settings.theme === 'system' ? document.documentElement.dataset.mode : '';
  const bg = useMemo(() => ditheredBg(settings.theme, settings.accent, settings.tint || 0, w, h, 0, .45, { mood }),
    [settings.theme, sys, settings.accent, settings.tint, settings.bgColor, (settings.bgColors || []).join(), w, h, mood && mood.color, mood && mood.level]);
  return (
    <div class="stage">
      <div key={size + (status === 'first-run' ? '-fr' : '')} class={'wg' + (settings.lockPosition || POPOVER ? '' : ' draggable')} style={`width:${w}px;height:${h}px;background:url(${bg}) 0 0/100% 100% no-repeat`}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
        {body}
        {status !== 'first-run' && <CornerMenu settings={settings} />}
      </div>
    </div>
  );
}

api.init().then(init => {
  applyTheme(init.settings.theme, init.settings.accent, init.settings.tint, init.settings.textColor, init.settings.bgColor, init.settings.bgColors);
  setLang(init.settings.language || 'cs');
  applyMotion(init.settings.motion);
  render(<App init={init} />, document.getElementById('root'));
});
