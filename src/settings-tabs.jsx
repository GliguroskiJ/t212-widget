// Settings of the whole app — rendered as the Settings page of the app window.
// The Widget tab holds what only concerns the desktop widget / menu-bar panel.
import { createContext } from 'preact';
import { useState, useEffect, useRef, useLayoutEffect, useContext } from 'preact/hooks';
import { THEMES, themeDef, UP, DOWN, agoStr, ACCENT_PRESETS, DEFAULT_ACCENT, ditheredBg, TEXT_PRESETS, resolveText, SOLID_PRESETS, GRADIENT_PRESETS, DEFAULT_BG, DEFAULT_GRADIENT } from './shared.js';
import { t } from './i18n.js';
import { updErr } from './updtext.js';
import { marketStatus } from '../main/market.js';
import { rovingKeys } from './ui.jsx';
import { navItems, moveKey, toggleHidden } from './navorder.js';

const api = window.api;
let MAC = false;
export const setMac = v => { MAC = !!v; };
const F = 'var(--font)';
export const SETTINGS_TABS = () => [['account', t('Account'), 'ph-key'], ['appearance', t('Appearance'), 'ph-palette'], ['data', t('Data'), 'ph-database'], ['system', t('System'), 'ph-desktop'], ['widget', t('Widget'), 'ph-squares-four']];

// ── primitives (Nocturne) ────────────────────────────────────
// a row's title names the control in it for screen readers
const RowTitle = createContext('');
export function Seg({ value, options, onChange, size = 12.5, label }) {
  const row = useContext(RowTitle);
  return (
    <div class="chips" role="radiogroup" aria-label={label || row || undefined} onKeyDown={rovingKeys}>
      {options.map(([v, l]) => (
        <button type="button" role="radio" aria-checked={v === value} tabIndex={v === value ? 0 : -1} onClick={() => onChange(v)} class={'chip seg' + (v === value ? ' on' : '')} style={`font-size:${size}px`}>{l}</button>
      ))}
    </div>
  );
}

export function Switch({ on, onChange, label }) {
  const row = useContext(RowTitle);
  return (
    <button type="button" role="switch" aria-checked={!!on} aria-label={label || row || undefined} class={'sw' + (on ? ' on' : '')} onClick={() => onChange(!on)}>
      <span class="knob"></span>
    </button>
  );
}

export function Row({ title, desc, children, top }) {
  return (
    <div class="row" style={top ? 'align-items:flex-start' : ''}>
      <div style="display:flex;flex-direction:column;gap:4px;min-width:0;flex:1">
        <span style={`font:570 13.5px/1.25 ${F};color:var(--color-neutral-100)`}>{title}</span>
        {desc && <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500);max-width:68ch`}>{desc}</span>}
      </div>
      <div style="flex:none;display:flex;align-items:center;gap:8px"><RowTitle.Provider value={typeof title === 'string' ? title : ''}>{children}</RowTitle.Provider></div>
    </div>
  );
}

export const Section = ({ label, children }) => (
  <div style="display:flex;flex-direction:column;gap:2px">
    <h2 class="card-title" style="margin:8px 0 10px">{label}</h2>
    {children}
  </div>
);

const Dot = ({ color, breathe }) => <span class={breathe ? 'breathe' : ''} style={`width:6px;height:6px;border-radius:50%;flex:none;background:${color}`}></span>;

const Perm = ({ on, name, why, warn, err, recheck }) => {
  const [busy, setBusy] = useState(false);
  const msg = err ? (err.code === 401 || err.code === 403
    ? t('Trading 212 refused it ({c}) — tick \u201c{p}\u201d on the key', { c: err.code, p: name })
    : t('couldn\u2019t load ({c}) — will retry', { c: err.code ? err.code : t('network') })) : why;
  return (
    <div style="display:flex;align-items:flex-start;gap:8px">
      <i class={'ph ' + (warn ? 'ph-warning-circle' : on ? 'ph-check-circle' : 'ph-minus-circle')} style={`font-size:15px;margin-top:1px;color:${warn ? DOWN : on ? UP : 'var(--color-neutral-600)'}`}></i>
      <div style="display:flex;flex-direction:column;gap:2px;min-width:0">
        <span style={`font:500 12px/1.3 ${F};color:${on ? 'var(--color-neutral-200)' : 'var(--color-neutral-500)'}`}>{name}</span>
        <span title={err ? err.message : ''} style={`font:400 11px/1.3 ${F};color:${warn ? DOWN : 'var(--color-neutral-500)'}`}>{msg}</span>
        {err && recheck && <a href="#" style="font-size:11px;margin-top:2px" onClick={async e => { e.preventDefault(); setBusy(true); await recheck(); setTimeout(() => setBusy(false), 1500); }}>{busy ? t('Checking…') : t('Check again')}</a>}
      </div>
    </div>
  );
};

// ── tabs ─────────────────────────────────────────────────────
export function AccountTab({ s, st, set, lib }) {
  const [env, setEnv] = useState(s.env);
  const [key, setKey] = useState('');
  const [secret, setSecret] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  useEffect(() => setEnv(s.env), [s.env]);
  const connected = st && st.connected;
  const d = st && st.data;
  const connect = async () => {
    setMsg(null); setBusy(true);
    const r = await api.connect({ env, key, secret });
    setBusy(false);
    if (r.ok) { setKey(''); setSecret(''); setMsg({ ok: true, text: t('Connected · {c} account{id}', { c: r.currency, id: r.id ? ' #' + r.id : '' }) }); }
    else setMsg({ ok: false, text: r.message });
  };
  let statusLine;
  if (!connected) statusLine = <><Dot color="var(--color-neutral-600)" /><span>{t('Not connected')}</span></>;
  else if (st.status === 'error') statusLine = <><Dot color={DOWN} /><span>{t('Connection problem — {m}', { m: st.error ? st.error.message : '' })}</span></>;
  else statusLine = <><Dot color={UP} breathe /><span>{t('Connected')} · {s.env === 'demo' ? t('Practice') : t('Live')}{d ? ` · ${t('{c} account', { c: d.accountCurrency })}${d.accountId ? ' #' + d.accountId : ''}` : ''}{st.lastSync ? ` · ${t('synced {x}', { x: agoStr(st.lastSync, Date.now()) })}` : ''}</span></>;
  return (
    <>
      <div class="status">
        <span style={`display:flex;align-items:center;gap:8px;font:400 12px/1.4 ${F};color:var(--color-neutral-300);min-width:0`}>{statusLine}</span>
        <span style="flex:1"></span>
        {connected && <button type="button" class="btn btn-ghost" style="font-size:12.5px;color:var(--color-neutral-400)" onClick={() => { api.disconnect(); setMsg(null); }}>{t('Disconnect')}</button>}
      </div>
      <Section label={t('API key pair')}>
        <div class="perm">
          <span style={`font:500 12px/1.3 ${F};color:var(--color-neutral-200)`}>{t('Which API key permissions to tick')}</span>
          <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>{t('Trading 212 → Settings → API (Beta) → Generate API key. The app only reads data — never tick anything that can trade.')}</span>
          <div class="perm-grid">
            <Perm on name="Account data" why={t('total value, cash, P/L')} />
            <Perm on name="Portfolio" why={t('positions and allocation')} />
            {[['History – Orders', 'orders', t('trades, fills, fees (Activity)')], ['History – Dividends', 'dividends', t('dividends, Dividends YTD')],
              ['History – Transactions', 'transactions', t('deposits, withdrawals, interest')], ['Orders – Read', 'pending', t('pending orders')],
              ['Pies – Read', 'pies', t('your pies')], ['Metadata', 'instruments', t('instrument search, trading hours')]].map(([name, k, why]) => {
              const x = lib && lib[k];
              const bad = x && (x.state === 'forbidden' || x.state === 'error') ? x : null;
              return <Perm on={!x || x.state !== 'forbidden'} name={name} why={why} warn={!!bad} err={bad} recheck={() => api.lib('retry', { kind: k })} />;
            })}
            <Perm name={t('Everything else')} why={t('Orders – Execute, Pies – Write — leave off')} />
          </div>
          <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>
            {st && st.encrypted ? (MAC ? t('Keys are encrypted in the macOS Keychain.') : t('Keys are encrypted on this PC with Windows DPAPI.')) : t('Keys are stored locally on this PC.')}
            {' '}<a href="#" onClick={e => { e.preventDefault(); api.openExternal('https://helpcentre.trading212.com/hc/en-us/articles/14584770928157-Trading-212-API-key'); }}>{t('How to create a key')}</a></span>
        </div>
        <form onSubmit={e => { e.preventDefault(); connect(); }} style="display:flex;flex-direction:column;gap:14px">
          <div style="display:flex;align-items:center;gap:14px">
            <label class="lbl" style="width:auto">{t('Environment')}</label>
            <Seg value={env} onChange={setEnv} options={[['live', t('Live')], ['demo', t('Practice')]]} />
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
            <div style="display:flex;flex-direction:column;gap:5px">
              <label class="lbl" style="display:flex;align-items:center;height:11px">{t('API key')}</label>
              <input class="input mono" type="text" spellcheck={false} value={key} placeholder={connected ? t('Saved — paste to replace') : t('Paste API key')} onInput={e => setKey(e.currentTarget.value)} style="font-size:12px" />
            </div>
            <div style="display:flex;flex-direction:column;gap:5px">
              <label class="lbl" style="display:flex;align-items:center;height:11px;gap:5px">{t('Secret key')}<i class="ph ph-lock-simple" style="font-size:11px;color:var(--color-accent-400)"></i></label>
              <div style="position:relative;display:flex;align-items:center">
                <input class="input mono" type={show ? 'text' : 'password'} spellcheck={false} value={secret} placeholder={connected ? '••••••••••••' : t('Paste secret')} onInput={e => setSecret(e.currentTarget.value)} style="padding-right:30px;font-size:12px" />
                <button type="button" class="tb" aria-label={t('Show the secret key')} aria-pressed={show} onClick={() => setShow(v => !v)} style="position:absolute;right:5px"><i class={'ph ' + (show ? 'ph-eye-slash' : 'ph-eye')}></i></button>
              </div>
            </div>
          </div>
          <div style="display:flex;gap:12px;align-items:center;min-height:32px">
            <button type="submit" class="btn btn-primary" disabled={busy || !key.trim() || !secret.trim()} style="font-size:13px">{connected ? t('Replace key') : t('Connect')}</button>
            {busy && <span style="display:flex;gap:8px;align-items:center">
              <span style="width:15px;height:15px;border-radius:50%;border:1.5px solid var(--color-accent-500);border-top-color:transparent;animation:nspin .9s linear infinite;box-sizing:border-box"></span>
              <span style={`font:400 11.5px/1 ${F};color:var(--color-neutral-400)`}>{t('Verifying key pair · fetching account currency')}</span></span>}
            {!busy && msg && <span style={`display:flex;gap:7px;align-items:center;font:400 11.5px/1.4 ${F};color:${msg.ok ? UP : DOWN}`}>
              <i class={'ph ' + (msg.ok ? 'ph-check-circle' : 'ph-warning-circle')} style="font-size:14px;flex:none"></i>{msg.text}</span>}
          </div>
        </form>
      </Section>
    </>
  );
}

const SIZE_CARDS = [
  ['small', 'Small', '1 × 1', 300, 304],
  ['medium', 'Medium', '2 × 1', 620, 304],
  ['large', 'Large', '2 × 2', 620, 620],
  ['rail', 'Rail', 'side panel', 320, 704]
];

export function WidgetTab({ s, set }) {
  return (
    <>
      <Section label={MAC ? t('Desktop widget size') : t('Size')}>
        <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-bottom:8px">
          {SIZE_CARDS.map(([k, label, sub, w, h]) => {
            const sc = 64 / 704;
            const mw = Math.round(w * sc), mh = Math.round(h * sc);
            return (
              <button type="button" class={'szc' + (s.size === k ? ' on' : '')} onClick={() => set({ size: k })}>
                <div style="height:70px;display:flex;align-items:center;justify-content:center">
                  <div class="szmini" style={`width:${mw}px;height:${mh}px;background:url(${ditheredBg(s.theme, s.accent, s.tint || 0, mw, mh, 0, .45, { radius: 5 })}) 0 0/100% 100%`}></div>
                </div>
                <span style={`font:500 12px/1 ${F};color:var(--color-neutral-200)`}>{t(label)}</span>
                <span style={`font:400 10.5px/1 ${F};color:var(--color-neutral-500)`}>{t(sub)} · {w}×{h}</span>
              </button>
            );
          })}
        </div>
      </Section>
      <Section label={t('What it shows')}>
        <Row title={t('Chart range')} desc={t('Of the widget only — also sets the period of the change next to the value. The app has its own.')}>
          <Seg value={s.range} onChange={v => set({ range: v })} options={['1D', '1W', '1M', '6M', 'YTD', '1Y', 'ALL'].map(r => [r, t(r)])} size={12} /></Row>
        <Row title={t('Large widget opens on')} desc={t('The view shown in the 2 × 2 widget.')}>
          <Seg value={s.largeView} onChange={v => set({ largeView: v })} options={[['chart', t('Chart')], ['positions', t('Positions')], ['alloc', t('Allocation')]]} /></Row>
        <Row title={t('Widget opacity')} desc={t('Lets the desktop show through the whole widget, text included.')}>
          <input type="range" class="rng" aria-label={t('Widget opacity')} min="50" max="100" step="5" value={Math.round((s.opacity || 1) * 100)} onInput={e => set({ opacity: Number(e.currentTarget.value) / 100 })} style={`--p:${(Math.round((s.opacity || 1) * 100) - 50) * 2}%`} />
          <span class="tnum" style={`width:46px;text-align:right;font:400 12px/1 ${F};color:var(--color-neutral-300)`}>{Math.round((s.opacity || 1) * 100)} %</span></Row>
      </Section>
      {MAC && <Section label={t('Menu bar')}>
        <Row title={t('Show portfolio in')} desc={t('Menu bar = click the icon at the top of the screen. Desktop = floating widget like on Windows.')}>
          <Seg value={s.macMode || 'menubar'} onChange={v => set({ macMode: v })} options={[['menubar', t('Menu bar')], ['desktop', t('Desktop')], ['both', t('Both')]]} /></Row>
        <Row title={t('Panel size')} desc={t('Size of the panel that opens from the menu bar.')}>
          <Seg value={s.popoverSize || 'medium'} onChange={v => set({ popoverSize: v })} options={[['small', t('Small')], ['medium', t('Medium')], ['large', t('Large')], ['rail', t('Rail')]]} /></Row>
        <Row title={t('Text next to the icon')}>
          <Seg value={s.menuBarText || 'value'} onChange={v => set({ menuBarText: v })} options={[['value', t('Value')], ['change', t('Day change')], ['none', t('Icon only')]]} /></Row>
      </Section>}
      <Section label={t('On the desktop')}>
        <Row title={t('Show widget')} desc={t('Hide it without quitting — the app keeps running in the tray.')}><Switch on={s.showWidget} onChange={v => set({ showWidget: v })} /></Row>
        <Row title={t('Keep on top')} desc={t('Float above other windows instead of sitting on the desktop.')}><Switch on={s.alwaysOnTop} onChange={v => set({ alwaysOnTop: v })} /></Row>
        <Row title={t('Lock position')} desc={t('Stops the widget from being dragged by accident.')}><Switch on={s.lockPosition} onChange={v => set({ lockPosition: v })} /></Row>
        <Row title={t('Widget position')} desc={t('Move it back to the top-right corner of the main screen.')}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={() => api.resetPosition()}>{t('Reset position')}</button></Row>
      </Section>
    </>
  );
}

function ColourPicker({ s, set }) {
  const acc = (s.accent || DEFAULT_ACCENT).toLowerCase();
  const [hex, setHex] = useState(acc);
  useEffect(() => setHex(acc), [acc]);
  const isPreset = ACCENT_PRESETS.some(([c]) => c === acc);
  const commitHex = v => {
    let h = v.trim().toLowerCase(); if (!h.startsWith('#')) h = '#' + h;
    if (/^#[0-9a-f]{3}$/.test(h)) h = '#' + h.slice(1).split('').map(c => c + c).join('');
    if (/^#[0-9a-f]{6}$/.test(h)) set({ accent: h }); else setHex(acc);
  };
  return (
    <div class="row" style="flex-direction:column;align-items:stretch;gap:12px">
      <div style="display:flex;align-items:center;gap:20px">
        <div style="display:flex;flex-direction:column;gap:4px;flex:1">
          <span style={`font:570 13.5px/1.25 ${F};color:var(--color-neutral-100)`}>{t('Accent colour')}</span>
          <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>{t('Tile, chips, tabs, highlights and glows. Gains and losses stay green / red.')}</span>
        </div>
        <div style="display:flex;align-items:center;gap:8px">
          <span class="acc-prev" style={`background:${acc}`}></span>
          <input class="input mono" aria-label={t('Accent colour')} value={hex} spellcheck={false} maxLength={7} onInput={e => setHex(e.currentTarget.value)}
            onBlur={e => commitHex(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
            style="width:92px;min-height:30px;padding:4px 8px;font-size:12px;text-transform:lowercase" />
        </div>
      </div>
      <div style="display:flex;align-items:center;gap:10px">
        {ACCENT_PRESETS.map(([c, name]) => (
          <button type="button" class={'dotc' + (c === acc ? ' on' : '')} title={t(name)} onClick={() => set({ accent: c })} style={`--c:${c}`}></button>
        ))}
        <label class={'dotc custom' + (!isPreset ? ' on' : '')} title={t('Custom colour')} style={!isPreset ? `--c:${acc}` : ''}>
          <i class="ph ph-eyedropper"></i>
          <input type="color" value={acc} onInput={e => set({ accent: e.currentTarget.value })} />
        </label>
        <span style="flex:1"></span>
        {acc !== DEFAULT_ACCENT && <button type="button" class="btn btn-ghost" style="font-size:12px;color:var(--color-neutral-400)" onClick={() => set({ accent: DEFAULT_ACCENT, tint: 0 })}>{t('Reset')}</button>}
      </div>
    </div>
  );
}

function TextColour({ s, set }) {
  const cur = s.textColor || 'auto';
  const isPreset = TEXT_PRESETS.some(([c]) => c === cur);
  const sw = ditheredBg(s.theme, s.accent, s.tint || 0, 44, 32);
  return (
    <div class="row" style="flex-direction:column;align-items:stretch;gap:12px">
      <div style="display:flex;flex-direction:column;gap:4px">
        <span style={`font:570 13.5px/1.25 ${F};color:var(--color-neutral-100)`}>{t('Text colour')}</span>
        <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>{t('Auto picks dark text on light backgrounds. Applies to the app, the widget and its menu.')}</span>
      </div>
      <div style="display:flex;flex-wrap:wrap;gap:8px">
        {TEXT_PRESETS.map(([c, name]) => {
          const col = c === 'auto' ? resolveText('auto', s.theme) : c;
          const on = cur === c;
          return (
            <button type="button" class={'txc' + (on ? ' on' : '')} title={t(name)} onClick={() => set({ textColor: c })}>
              <span class="txs" style={`background:url(${sw}) 0 0/100% 100%;color:${col}`}>Aa</span>
              <span class="txl">{t(name)}</span>
            </button>
          );
        })}
        <label class={'txc' + (!isPreset ? ' on' : '')} title={t('Custom colour')}>
          <span class="txs" style={`background:url(${sw}) 0 0/100% 100%;color:${!isPreset ? cur : 'var(--color-neutral-300)'}`}><i class="ph ph-eyedropper"></i></span>
          <span class="txl">{!isPreset ? cur : t('Custom colour')}</span>
          <input type="color" value={!isPreset ? cur : '#e9e9ed'} onInput={e => set({ textColor: e.currentTarget.value })} />
        </label>
      </div>
    </div>
  );
}

function ColorDot({ value, on, onPick, title }) {
  return <button type="button" class={'dotc' + (on ? ' on' : '')} title={title || value} onClick={() => onPick(value)} style={`--c:${value}`}></button>;
}
function CustomDot({ value, on, onPick }) {
  return (
    <label class={'dotc custom' + (on ? ' on' : '')} title={t('Custom colour')} style={on ? `--c:${value}` : ''}>
      <i class="ph ph-eyedropper"></i>
      <input type="color" value={value} onInput={e => onPick(e.currentTarget.value)} />
    </label>
  );
}

function SolidPicker({ s, set }) {
  const cur = (s.bgColor || DEFAULT_BG).toLowerCase();
  const preset = SOLID_PRESETS.includes(cur);
  return (
    <div class="row" style="flex-direction:column;align-items:stretch;gap:12px">
      <div style="display:flex;flex-direction:column;gap:4px">
        <span style={`font:570 13.5px/1.25 ${F};color:var(--color-neutral-100)`}>{t('Background colour')}</span>
        <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>{t('One plain colour. Text switches to dark automatically on light colours.')}</span>
      </div>
      <div style="display:flex;align-items:center;gap:10px;flex-wrap:wrap">
        {SOLID_PRESETS.map(c => <ColorDot value={c} on={c === cur} onPick={v => set({ bgColor: v })} />)}
        <CustomDot value={cur} on={!preset} onPick={v => set({ bgColor: v })} />
      </div>
    </div>
  );
}

function GradientPicker({ s, set }) {
  const cols = (s.bgColors && s.bgColors.length >= 2 ? s.bgColors : DEFAULT_GRADIENT).slice(0, 3);
  const setAt = (i, v) => { const n = cols.slice(); n[i] = v; set({ bgColors: n }); };
  const same = (a, b) => a.length === b.length && a.every((x, i) => x.toLowerCase() === b[i].toLowerCase());
  return (
    <div class="row" style="flex-direction:column;align-items:stretch;gap:14px">
      <div style="display:flex;flex-direction:column;gap:4px">
        <span style={`font:570 13.5px/1.25 ${F};color:var(--color-neutral-100)`}>{t('Gradient colours')}</span>
        <span style={`font:450 12.5px/1.5 ${F};color:var(--color-neutral-500)`}>{t('Two or three colours blended across the background, from the top left corner.')}</span>
      </div>
      <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
        {cols.map((c, i) => (
          <label class="gstop" title={t('Colour {n}', { n: i + 1 })}>
            <span class="gsw" style={`background:${c}`}></span>
            <span class="mono" style="font-size:11.5px;color:var(--color-neutral-300)">{c}</span>
            <input type="color" value={c} onInput={e => setAt(i, e.currentTarget.value)} />
            {cols.length > 2 && <button type="button" class="gx" title={t('Remove')} onClick={e => { e.preventDefault(); set({ bgColors: cols.filter((_, j) => j !== i) }); }}><i class="ph ph-x"></i></button>}
          </label>
        ))}
        {cols.length < 3 && <button type="button" class="btn btn-ghost" style="font-size:12px" onClick={() => set({ bgColors: cols.concat(['#1d3c78']) })}><i class="ph ph-plus"></i>{t('Third colour')}</button>}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        {GRADIENT_PRESETS.map(g => (
          <button type="button" class={'gpre' + (same(g, cols) ? ' on' : '')} onClick={() => set({ bgColors: g.slice() })}
            style={`background:linear-gradient(135deg,${g.join(',')})`}></button>
        ))}
      </div>
    </div>
  );
}

export function AppearanceTab({ s, set, nav }) {
  const tintable = !['solid', 'gradient'].includes(s.theme);
  return (
    <>
      <Section label={t('Background')}>
        <div class="thgrid four">
          {Object.keys(THEMES).map(k => {
            const on = s.theme === k;
            const def = themeDef(k);
            const pic = key => `url(${ditheredBg(key, s.accent, tintable ? s.tint || 0 : 0, 120, 72, 0, .45, { radius: 12, mood: { color: UP, level: .75 } })}) 0 0/100% 100%`;
            if (k === 'system') return (
              <button type="button" class={'thc' + (on ? ' on' : '')} onClick={() => set({ theme: k })} title={t(THEMES[k].label)}>
                <span class="ths both" style={`background:${pic('studio')};box-shadow:${(themeDef('studio').edge || '').split(',')[0]}`}>
                  <i style={`background:${pic('daylight')}`}></i>
                  <span style={`color:${resolveText('auto', 'studio')};font:560 14px/1 ${F};letter-spacing:-.02em`}>1,284</span>
                </span>
                <span class="txl">{t(THEMES[k].label)}</span>
              </button>
            );
            return (
              <button type="button" class={'thc' + (on ? ' on' : '')} onClick={() => set({ theme: k })} title={t(THEMES[k].label)}>
                <span class="ths" style={`background:${pic(k)};box-shadow:${(def.edge || '').split(',')[0]}`}>
                  <span style={`color:${resolveText(s.textColor, k)};font:560 14px/1 ${F};letter-spacing:-.02em`}>1,284</span>
                </span>
                <span class="txl">{t(THEMES[k].label)}</span>
              </button>
            );
          })}
        </div>
        {s.theme === 'solid' && <SolidPicker s={s} set={set} />}
        {s.theme === 'gradient' && <GradientPicker s={s} set={set} />}
      </Section>
      <Section label={t('Colour')}>
        <ColourPicker s={s} set={set} />
        {tintable && <Row title={t('Tint the background')} desc={t('How much the background takes on the accent colour. 0 % = its own colour, 100 % = fully in the accent.')}>
          <input type="range" class="rng" aria-label={t('Tint the background')} min="0" max="100" step="5" value={Math.round((s.tint || 0) * 100)} onInput={e => set({ tint: Number(e.currentTarget.value) / 100 })} style={`--p:${Math.round((s.tint || 0) * 100)}%`} />
          <span class="tnum" style={`width:46px;text-align:right;font:400 12px/1 ${F};color:var(--color-neutral-300)`}>{Math.round((s.tint || 0) * 100)} %</span></Row>}
      </Section>
      <Section label={t('Text colour')}>
        <TextColour s={s} set={set} />
      </Section>
      <Section label={t('Effects')}>
        <Row title={t('Motion')} desc={t('Subtle keeps number roll-ups but stops breathing and pulsing; Off shows final values immediately.')}>
          <Seg value={s.motion} onChange={v => set({ motion: v })} options={[['full', t('Full')], ['subtle', t('Subtle')], ['off', t('Off')]]} /></Row>
      </Section>
      {nav && <MenuEditor s={s} set={set} nav={nav} />}
    </>
  );
}

// ── sidebar menu: order + visibility ─────────────────────────
// FLIP: children with data-k slide from where they were to where they are now. Positions are kept
// relative to the container (scroll-proof); `snap()` records an explicit "before" (e.g. a dropped row).
export function useFlip(ref, sig) {
  const last = useRef(null);
  const pending = useRef(null);
  const prevSig = useRef(sig);
  const measure = () => {
    const box = ref.current.getBoundingClientRect(), m = {};
    for (const el of ref.current.children) if (el.dataset.k) m[el.dataset.k] = el.getBoundingClientRect().top - box.top;
    return m;
  };
  useLayoutEffect(() => {
    if (!ref.current) return;
    const base = pending.current || (prevSig.current !== sig ? last.current : null);
    pending.current = null; prevSig.current = sig;
    // plain re-renders (clock ticks, a drag in progress) leave inline transforms alone
    if (!base) { if (!ref.current.querySelector('[data-k][style*="transform"]')) last.current = measure(); return; }
    for (const el of ref.current.children) if (el.dataset.k) el.style.transform = '';
    const now = measure();
    last.current = now;
    if (document.body.classList.contains('m-off')) return;
    for (const el of ref.current.children) {
      const k = el.dataset.k;
      if (!k || !el.animate) continue;
      if (base[k] == null) { el.animate([{ opacity: 0, transform: 'translateX(-6px)' }, { opacity: 1, transform: 'none' }], { duration: 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); continue; }
      const dy = base[k] - now[k];
      if (Math.abs(dy) >= 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 300, easing: 'cubic-bezier(.2,.8,.2,1)' });
    }
  });
  return { snap: () => { if (ref.current) pending.current = measure(); } };
}

// the sidebar's "Edit menu" asks for this section: scroll to it (now, or once it mounts)
let menuWanted = false;
export const openMenuEditor = () => { menuWanted = true; window.dispatchEvent(new Event('t212-menu-edit')); };

export function MenuEditor({ s, set, nav }) {
  const items = navItems(nav, s.navOrder, s.navHidden);
  const sig = items.map(i => i.key).join();
  const sec = useRef(null), list = useRef(null);
  const flip = useFlip(list, sig);
  const [drag, setDrag] = useState(null);
  const [glow, setGlow] = useState(false);
  const refocus = useRef(null);
  const custom = (s.navOrder || []).length > 0 || (s.navHidden || []).length > 0;
  const hiddenN = items.filter(i => i.hidden).length;
  useEffect(() => {
    const show = () => {
      if (!menuWanted || !sec.current) return;
      menuWanted = false;
      setTimeout(() => { sec.current && sec.current.scrollIntoView({ block: 'start', behavior: 'smooth' }); setGlow(true); setTimeout(() => setGlow(false), 1400); }, 60);
    };
    show();
    window.addEventListener('t212-menu-edit', show);
    return () => window.removeEventListener('t212-menu-edit', show);
  }, []);
  useLayoutEffect(() => {
    if (!refocus.current || !list.current) return;
    const b = list.current.querySelector(`[data-k="${refocus.current[0]}"] .${refocus.current[1]}`);
    refocus.current = null;
    if (b && document.activeElement !== b) b.focus({ preventScroll: true });
  }, [sig]);
  const move = (k, to, focusCls) => { flip.snap(); refocus.current = focusCls ? [k, focusCls] : null; set({ navOrder: moveKey(nav, s.navOrder, k, to) }); };

  // drag with pointer events (works the same in Electron on Windows and macOS, no ghost image)
  const down = (e, k, idx) => {
    if (e.button !== 0 || !list.current) return;
    e.preventDefault();
    const handle = e.currentTarget;
    const rows = [...list.current.children];
    const tops = rows.map(r => r.getBoundingClientRect().top);
    const step = rows.length > 1 ? tops[1] - tops[0] : rows[0].getBoundingClientRect().height;
    const el = rows[idx], y0 = e.clientY;
    let to = idx;
    try { handle.setPointerCapture(e.pointerId); } catch {}
    setDrag(k);
    const mv = ev => {
      const dy = Math.max(-idx * step - 6, Math.min((rows.length - 1 - idx) * step + 6, ev.clientY - y0));
      el.style.transform = `translateY(${dy}px)`;
      to = Math.max(0, Math.min(rows.length - 1, idx + Math.round(dy / step)));
      rows.forEach((r, i) => {
        if (i === idx) return;
        const sh = idx < to && i > idx && i <= to ? -step : idx > to && i < idx && i >= to ? step : 0;
        r.style.transform = sh ? `translateY(${sh}px)` : '';
      });
    };
    const end = () => {
      handle.removeEventListener('pointermove', mv); handle.removeEventListener('pointerup', end); handle.removeEventListener('pointercancel', end);
      flip.snap();
      setDrag(null);
      if (to !== idx) set({ navOrder: moveKey(nav, s.navOrder, k, to) });
    };
    handle.addEventListener('pointermove', mv); handle.addEventListener('pointerup', end); handle.addEventListener('pointercancel', end);
  };
  const keyMove = (e, k, idx) => {
    if (e.key === 'ArrowUp' && idx > 0) { e.preventDefault(); move(k, idx - 1, 'ngrip'); }
    else if (e.key === 'ArrowDown' && idx < items.length - 1) { e.preventDefault(); move(k, idx + 1, 'ngrip'); }
  };
  return (
    <div ref={sec} id="menu-editor" style="scroll-margin-top:8px">
      <Section label={t('Menu')}>
        <Row title={t('Sidebar tabs')} desc={t('Drag to reorder, switch off what you don’t use. Hidden pages still open from notifications and links. Overview always stays. Tip: right-click the sidebar.')}>
          {hiddenN > 0 && <span class="muted" style="font-size:11.5px;white-space:nowrap">{t('{n} hidden', { n: hiddenN })}</span>}
          <button type="button" class="btn btn-ghost" style="font-size:12px" disabled={!custom} onClick={() => { flip.snap(); set({ navOrder: [], navHidden: [] }); }}>
            <i class="ph ph-arrow-counter-clockwise"></i>{t('Reset to default')}</button>
        </Row>
        <div ref={list} class={'nedit' + (drag ? ' dragging' : '') + (glow ? ' glow' : '')} role="list">
          {items.map((it, i) => (
            <div key={it.key} data-k={it.key} role="listitem" class={'nrow' + (it.hidden ? ' off' : '') + (drag === it.key ? ' drag' : '')}>
              <button type="button" class="ngrip" title={t('Drag to reorder (or use ↑ ↓)')} aria-label={t('Move {x}', { x: it.label })}
                onPointerDown={e => down(e, it.key, i)} onKeyDown={e => keyMove(e, it.key, i)}><i class="ph ph-dots-six-vertical"></i></button>
              <i class={'ph ' + it.icon + ' nico'}></i>
              <span class="nlab">{it.label}</span>
              {it.locked && <span class="nlock"><i class="ph ph-lock-simple"></i>{t('Always shown')}</span>}
              <span style="flex:1"></span>
              <span class="nmv">
                <button type="button" class="tb nup" title={t('Move up')} disabled={i === 0} onClick={() => move(it.key, i - 1, 'nup')}><i class="ph ph-caret-up"></i></button>
                <button type="button" class="tb ndn" title={t('Move down')} disabled={i === items.length - 1} onClick={() => move(it.key, i + 1, 'ndn')}><i class="ph ph-caret-down"></i></button>
              </span>
              {it.locked ? <span class="sw on locked" title={t('Always shown')} aria-disabled="true"><span class="knob"></span></span>
                : <Switch on={!it.hidden} label={it.label} onChange={v => set({ navHidden: toggleHidden(s.navHidden, it.key, !v) })} />}
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}

export function DataTab({ s, set, st, info, lib }) {
  const [cleared, setCleared] = useState(false);
  const [wiped, setWiped] = useState(false);
  const mk = marketStatus(new Date(), st && st.marketCodes);
  const kinds = [['orders', t('Trades')], ['dividends', t('Dividends')], ['transactions', t('Deposits & withdrawals')]];
  return (
    <>
      <Section label={t('Numbers')}>
        <Row title={t('Display currency')} desc={t('Account = no conversion. Others use daily ECB rates (frankfurter.dev).')}>
          <Seg value={s.displayCurrency} onChange={v => set({ displayCurrency: v })} options={[['account', t('Account')], ['CZK', 'CZK'], ['EUR', 'EUR'], ['USD', 'USD'], ['GBP', 'GBP']]} size={11} /></Row>
        <Row title={t('Number format')}><Seg value={s.numberFormat} onChange={v => set({ numberFormat: v })} options={[['en', '1,284,640.50'], ['cs', '1 284 640,50']]} /></Row>
      </Section>
      <Section label={t('Sync')}>
        <Row title={t('Refresh every')} desc={t('Trading 212 allows one account request per 5 s — 30 s keeps well inside the limit.')}>
          <Seg value={s.refreshSeconds} onChange={v => set({ refreshSeconds: v })} options={[[10, '10 s'], [30, '30 s'], [60, '1 min'], [120, '2 min'], [300, '5 min']]} size={11} /></Row>
        <Row title={t('Pause when markets are closed')} desc={t('Uses the exchanges of your holdings ({x}). While they are closed the widget shows the closed state and syncs every 10 minutes.', { x: mk.names })}>
          <Switch on={s.pauseWhenClosed} onChange={v => set({ pauseWhenClosed: v })} /></Row>
      </Section>
      <Section label={t('Chart history')}>
        <Row title={t('Fill gaps in the chart')} desc={t('When the PC was off, the missing part is rebuilt from market prices (Yahoo Finance) using your current holdings.')}>
          <Switch on={s.fillGaps !== false} onChange={v => set({ fillGaps: v })} /></Row>
        <Row title={t('Clear chart history')} desc={t('Stored on this PC — about 1 MB even after years. The day change is measured from the last value before midnight.')}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={async () => { await api.clearHistory(); setCleared(true); setTimeout(() => setCleared(false), 2000); }}>
            {cleared ? <><i class="ph ph-check" style={`color:${UP}`}></i>{t('Cleared')}</> : t('Clear history')}</button></Row>
      </Section>
      <Section label={t('Account history')}>
        <Row title={t('Downloaded history')} desc={<span>{kinds.map(([k, label], i) => {
          const x = lib && lib[k];
          const txt = !x ? '—' : x.state === 'forbidden' ? t('no permission') : x.state === 'syncing' ? t('{n} · downloading…', { n: x.count || 0 }) : t('{n} items', { n: x.count || 0 });
          return <span>{i ? ' · ' : ''}{label} <span style="color:var(--color-neutral-300)">{txt}</span></span>;
        })}<br />{t('Synced in the background (Trading 212 allows 20 history requests a minute), then only new items are fetched.')}</span>}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" disabled={lib && lib.syncing} onClick={() => api.lib('sync')}>
            {lib && lib.syncing ? <span style="width:12px;height:12px;border-radius:50%;border:1.5px solid var(--color-accent-500);border-top-color:transparent;animation:nspin .9s linear infinite;box-sizing:border-box"></span> : <i class="ph ph-arrows-clockwise"></i>}{t('Sync now')}</button></Row>
        <Row title={t('Delete downloaded history')} desc={t('Removes trades, dividends and transactions saved on this computer. They are downloaded again on the next sync.')}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={async () => { await api.lib('wipe'); setWiped(true); setTimeout(() => setWiped(false), 2000); }}>
            {wiped ? <><i class="ph ph-check" style={`color:${UP}`}></i>{t('Deleted')}</> : t('Delete')}</button></Row>
      </Section>
      <Section label={t('Stored on this computer')}>
        <Row title={t('Data folder')} desc={info.dataDir}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={() => api.openDataFolder()}>{t('Open')}</button></Row>
      </Section>
    </>
  );
}

// ── updates ──────────────────────────────────────────────────
function updateLine(u, now) {
  if (!u) return t('Not checked yet');
  switch (u.status) {
    case 'checking': return t('Checking…');
    case 'available': return t('Version {v} is available.', { v: u.latest });
    case 'downloading': return t('Downloading {p} %', { p: Math.round((u.progress || 0) * 100) });
    case 'ready': return t('Installing — the widget restarts in a moment.');
    case 'none': return t('You have the latest version · checked {x}', { x: agoStr(u.checkedAt, now) });
    case 'error': return updErr(u.error);
    default: return t('Not checked yet');
  }
}

function Updates({ s, set, info }) {
  const [u, setU] = useState(info.update);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { api.onUpdate(setU); const i = setInterval(() => setNow(Date.now()), 15e3); return () => clearInterval(i); }, []);
  const busy = u && (u.status === 'checking' || u.status === 'downloading' || u.status === 'ready');
  const err = u && u.status === 'error';
  return (
    <Section label={t('Updates')}>
      <Row title={t('Version {v}', { v: info.version })} desc={<span style={err ? `color:${DOWN}` : ''}>{updateLine(u, now)}</span>}>
        {u && u.status === 'available'
          ? <button type="button" class="btn btn-primary" style="font-size:12.5px" onClick={() => api.installUpdate()}><i class="ph ph-download-simple"></i>{t('Install {v}', { v: u.latest })}</button>
          : <button type="button" class="btn btn-secondary" style="font-size:12.5px" disabled={busy} onClick={() => api.checkUpdate()}>
              {u && u.status === 'checking'
                ? <span style="width:12px;height:12px;border-radius:50%;border:1.5px solid var(--color-accent-500);border-top-color:transparent;animation:nspin .9s linear infinite;box-sizing:border-box"></span>
                : <i class="ph ph-arrows-clockwise"></i>}
              {t('Check for updates')}</button>}
      </Row>
      {u && u.status === 'downloading' && (
        <div style="height:3px;border-radius:2px;background:rgba(var(--ink-rgb),.07);overflow:hidden;margin:-4px 0 6px">
          <div style={`height:100%;width:${Math.round((u.progress || 0) * 100)}%;background:linear-gradient(to right,var(--color-accent-700),var(--color-accent-400));transition:width .3s ease`}></div>
        </div>
      )}
      <Row title={t('Check automatically')} desc={t('When the app starts (also after turning the PC on), after waking from sleep and every day at 12:00. Nothing is downloaded until you say yes.')}>
        <Switch on={s.autoUpdate !== false} onChange={v => set({ autoUpdate: v })} /></Row>
      {s.skippedVersion && <Row title={t('Skipped version')} desc={t('Version {v} won’t be offered automatically.', { v: s.skippedVersion })}>
        <button type="button" class="btn btn-ghost" style="font-size:12.5px" onClick={() => set({ skippedVersion: null })}>{t('Offer again')}</button></Row>}
    </Section>
  );
}

function OsNotify({ s, set }) {
  const n = { enabled: true, alert: true, news: true, event: true, note: true, week: true, ...(s.osNotify || {}) };
  const put = patch => set({ osNotify: { ...n, ...patch } });
  const [sent, setSent] = useState(false);
  return (
    <Section label={t('System notifications')}>
      <Row title={MAC ? t('Notifications in macOS') : t('Notifications in Windows')} desc={t('Price alerts you set; news and calendar for holdings and instruments with news switched on. Not shown while the app window is in front — the app has its own banners.')}>
        <Switch on={n.enabled} onChange={v => put({ enabled: v })} /></Row>
      {n.enabled && <>
        <Row title={t('Price alerts')} desc={t('When an instrument hits a price alert you set on its page (daily move, price level, % from your purchase).')}><Switch on={n.alert} onChange={v => put({ alert: v })} /></Row>
        <Row title={t('News')} desc={t('New stories tagged with the company. Several at once arrive as one summary.')}><Switch on={n.news} onChange={v => put({ news: v })} /></Row>
        <Row title={t('Calendar')} desc={t('Results, ex-dividend and dividend payout dates — the day before and on the day.')}><Switch on={n.event} onChange={v => put({ event: v })} /></Row>
        <Row title={t('Your reminders')} desc={t('Notes on an instrument with a date to come back to them.')}><Switch on={n.note} onChange={v => put({ note: v })} /></Row>
        <Row title={t('Weekly summary')} desc={t('How the week went, every Saturday morning.')}><Switch on={n.week} onChange={v => put({ week: v })} /></Row>
        <Row title={t('Test notification')} desc={MAC ? t('If nothing appears, allow notifications for T212 Widget in System Settings → Notifications.') : t('If nothing appears, check Settings → System → Notifications and Focus / Do not disturb.')}>
          <button type="button" class="btn btn-secondary" style="font-size:12.5px" onClick={async () => { await api.lib('testNote'); setSent(true); setTimeout(() => setSent(false), 2500); }}>
            <i class={'ph ' + (sent ? 'ph-check' : 'ph-bell-ringing')}></i>{sent ? t('Sent') : t('Send test')}</button></Row>
      </>}
    </Section>
  );
}

export function SystemTab({ s, set, info }) {
  return (
    <>
      <Section label={t('Language')}>
        <Row title={t('Language')} desc={t('App, widget and menus.')}><Seg value={s.language || 'cs'} onChange={v => set({ language: v })} options={[['cs', 'Čeština'], ['en', 'English']]} /></Row>
      </Section>
      <Section label={t('Privacy')}>
        <Row title={t('Hide amounts')} desc={t('Money turns into dots everywhere, percentages stay. For screen sharing or a train. Shortcut {k} in the app window.', { k: MAC ? '⌘⇧H' : 'Ctrl+Shift+H' })}><Switch on={s.privacy} onChange={v => set({ privacy: v })} /></Row>
      </Section>
      <Section label={MAC ? 'macOS' : t('Windows')}>
        <Row title={MAC ? t('Open at login') : t('Start with Windows')} desc={t('Launch in the background when you sign in — the widget appears, the app opens from the tray.')}><Switch on={s.startWithWindows} onChange={v => set({ startWithWindows: v })} /></Row>
      </Section>
      <OsNotify s={s} set={set} />
      <Updates s={s} set={set} info={info} />
      <Section label={t('App')}>
        <Row title="T212 Widget" desc={t('Unofficial desktop app using the Trading 212 public API. Read-only — it can\u2019t place or cancel orders.')}>
          <button type="button" class="btn btn-ghost" style={`font-size:12.5px;color:${DOWN}`} onClick={() => api.quit()}><i class="ph ph-power"></i>{t('Quit app')}</button></Row>
      </Section>
    </>
  );
}

