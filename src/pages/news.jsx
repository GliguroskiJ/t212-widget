// News page.
import { useState, useEffect, useRef } from 'preact/hooks';
import { t } from '../i18n.js';
import { Switch } from '../settings-tabs.jsx';
import { api, press, useApp, useLib, dtfmt, Card, Spinner, Empty, Logo } from '../kit.jsx';
import { relTime } from '../alerts.jsx';

// ── news ─────────────────────────────────────────────────────
const NEWS_GROUPS = () => [['news', t('News outlets')], ['analysis', t('Analysis & research')], ['press', t('Press releases')], ['cz', t('Czech media')], ['other', t('Other sources')]];

function NewsSources({ onClose }) {
  const { settings, set } = useApp();
  const res = useLib('newsSources', {}, [JSON.stringify(settings.newsSources || {}), JSON.stringify(settings.newsFeeds || {})], ['news']);
  const d = res.data;
  if (!d) return <div style="display:flex;justify-content:center;padding:20px"><Spinner /></div>;
  const off = settings.newsSources || {};
  const toggle = (k, on) => { const n = { ...off }; if (on) delete n[k]; else n[k] = false; set({ newsSources: n }); };
  const group = (g, on) => { const n = { ...off }; for (const x of d.sources) if (x.group === g) { if (on) delete n[x.key]; else n[x.key] = false; } set({ newsSources: n }); };
  const feed = (k, on) => set({ newsFeeds: { ...d.feeds, [k]: on } });
  const FEEDS = [['yahoo', 'Yahoo Finance', t('Reuters, AP, Zacks, Simply Wall St, GuruFocus, GlobeNewswire and more')],
    ['google', 'Google News', t('Bloomberg, CNBC, FT, WSJ, MarketWatch… — stocks only')],
    ['googleCz', 'Google News CZ', t('Patria, Kurzy.cz, E15, Seznam Zprávy… — stocks only')]];
  return (
    <div class="nsrc">
      <div class="nsrc-feeds">
        {FEEDS.map(([k, name, desc]) => (
          <label class="nfeed"><span style="display:flex;flex-direction:column;gap:3px;min-width:0"><span class="t1">{name}</span><span class="t2" style="white-space:normal">{desc}</span></span>
            <Switch on={d.feeds[k] !== false} onChange={v => feed(k, v)} /></label>
        ))}
      </div>
      {NEWS_GROUPS().map(([g, label]) => {
        const list = d.sources.filter(x => x.group === g);
        if (!list.length) return null;
        const allOn = list.every(x => x.on);
        return (
          <div class="nsrc-group">
            <div class="nsrc-head"><span>{label}</span><button type="button" class="link" onClick={() => group(g, !allOn)}>{allOn ? t('Turn all off') : t('Turn all on')}</button></div>
            <div class="nsrc-list">
              {list.map(x => (
                <div class={'nsrc-item' + (x.on ? '' : ' off')} {...press(() => toggle(x.key, !x.on))} role="checkbox" aria-checked={!!x.on}>
                  <span class="ncheck"><i class={'ph ' + (x.on ? 'ph-check' : '')}></i></span>
                  <span class="t1" style="min-width:0;overflow:hidden;text-overflow:ellipsis">{x.name}</span>
                  {x.count > 0 && <span class="ncount">{x.count}</span>}
                </div>
              ))}
            </div>
          </div>
        );
      })}
      <div style="display:flex;justify-content:flex-end;margin-top:4px"><button class="btn btn-secondary" style="font-size:12px" onClick={onClose}><i class="ph ph-check"></i>{t('Done')}</button></div>
    </div>
  );
}

function NewsTile({ x, syms, focus, onSource }) {
  const ref = useRef(null);
  const [meta, setMeta] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (x.hasMeta && !x.hasImg) { setMeta({ summary: x.summary, image: null }); return; }
    let live = true;
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return;
      io.disconnect();
      api.lib('newsMeta', { id: x.id }).then(r => { if (live) setMeta(r || { summary: x.summary, image: null }); });
    }, { rootMargin: '300px' });
    io.observe(el);
    return () => { live = false; io.disconnect(); };
  }, [x.id]);
  useEffect(() => { if (focus && ref.current) ref.current.scrollIntoView({ block: 'center', behavior: 'smooth' }); }, [focus]);
  const summary = (meta && meta.summary) || x.summary;
  const tk = x.tickers[0];
  return (
    <article ref={ref} class={'ntile' + (focus ? ' focus' : '')}>
      <div class="nimg">
        {meta && meta.image ? <img src={meta.image} alt="" draggable={false} loading="lazy" />
          : <div class="nph"><Logo ticker={tk} sym={syms[tk] || tk} lg /></div>}
      </div>
      <div class="nbody">
        <div class="nmeta"><button type="button" class="npub" title={t('Only this source')} onClick={() => onSource(x.pub, x.publisher)}>{x.publisher}</button><span>·</span><span title={dtfmt(x.time)}>{relTime(x.time)}</span></div>
        <h3 class="ntitle">{x.title}</h3>
        {summary ? <p class="nsum">{summary}</p> : (!meta && x.src !== 'google' ? <p class="nsum nskel"><span></span><span></span></p> : null)}
        <div class="nfoot">
          <span class="ntks">{x.tickers.slice(0, 3).map(k => <span class="ntk">{syms[k] || k.split('_')[0]}</span>)}</span>
          <button class="btn btn-secondary" style="font-size:12px;padding:5px 11px" onClick={() => api.lib('openNews', { id: x.id })}>{t('Read')}<i class="ph ph-arrow-up-right"></i></button>
        </div>
      </div>
    </article>
  );
}

export function NewsPage({ m, focus }) {
  const { settings } = useApp();
  const [ticker, setTicker] = useState('');
  const [source, setSource] = useState(null);
  const [limit, setLimit] = useState(48);
  const [showSrc, setShowSrc] = useState(false);
  const [busy, setBusy] = useState(false);
  const res = useLib('news', { ticker, source: source && source.key, limit }, [ticker, source && source.key, limit, JSON.stringify(settings.newsSources || {}), JSON.stringify(settings.newsSubs || {})], ['news']);
  const held = (m.d && m.d.positions) || [];
  const watch = (Array.isArray(settings.watchlist) ? settings.watchlist : []).filter(w => !held.some(h => h.ticker === w.ticker));
  const subs = settings.newsSubs && typeof settings.newsSubs === 'object' ? settings.newsSubs : {};
  const known = held.map(p => ({ ticker: p.ticker, sym: p.sym, held: true })).concat(watch.map(w => ({ ticker: w.ticker, sym: w.sym || w.ticker })))
    .concat(Object.entries(subs).filter(([tk]) => !held.some(h => h.ticker === tk) && !watch.some(w => w.ticker === tk)).map(([tk, v]) => ({ ticker: tk, sym: v.sym || tk })));
  const all = known.filter(p => (subs[p.ticker] ? subs[p.ticker].on : !!p.held));
  const syms = Object.fromEntries(known.map(p => [p.ticker, p.sym]));
  const d = res.data || { items: [], total: 0 };
  const refresh = async () => { setBusy(true); await api.lib('newsRefresh'); res.reload(); setBusy(false); };
  return (
    <div class="grid">
      <div class="bar" style="grid-column:1/-1">
        <div class="nchips" style="margin:0">
          <button type="button" aria-pressed={!ticker} class={'nchip' + (!ticker ? ' on' : '')} onClick={() => setTicker('')}>{t('All')}</button>
          {all.map(p => <button type="button" aria-pressed={ticker === p.ticker} class={'nchip' + (ticker === p.ticker ? ' on' : '')} onClick={() => setTicker(ticker === p.ticker ? '' : p.ticker)}>{p.sym}</button>)}
          {source && <button type="button" class="nchip on" title={t('All sources')} onClick={() => setSource(null)}>{source.name}<i class="ph ph-x"></i></button>}
        </div>
        <span style="flex:1"></span>
        <span class="muted">{d.lastRun ? t('updated {t}', { t: relTime(d.lastRun) }) : ''}</span>
        <button type="button" class="tb" title={t('Check now')} aria-label={t('Check now')} disabled={busy || d.running} onClick={refresh}>{busy || d.running ? <Spinner size={12} /> : <i class="ph ph-arrow-clockwise"></i>}</button>
        <button type="button" aria-expanded={showSrc} class="btn btn-secondary" style="font-size:12.5px" onClick={() => setShowSrc(v => !v)}><i class="ph ph-sliders-horizontal"></i>{t('Sources')}</button>
      </div>
      {showSrc && <Card style="grid-column:1/-1" title={t('Sources')} right={<span class="muted">{t('Articles from the sources you keep on also arrive as notifications.')}</span>}>
        <NewsSources onClose={() => setShowSrc(false)} />
      </Card>}
      {d.items.length ? (
        <div class="ngrid" style="grid-column:1/-1">
          {d.items.map(x => <NewsTile key={x.id} x={x} syms={syms} focus={focus === x.id} onSource={(key, name) => setSource({ key, name })} />)}
        </div>
      ) : (
        <Card style="grid-column:1/-1"><Empty icon="ph-newspaper" title={res.loading || d.running ? t('Loading…') : t('No news yet')}
          text={t('News about your holdings comes here. For other instruments, switch it on with the newspaper icon on their page. The first download takes a minute.')} /></Card>
      )}
      {d.total > d.items.length && <div style="grid-column:1/-1;display:flex;justify-content:center">
        <button class="btn btn-secondary" style="font-size:12.5px" onClick={() => setLimit(l => l + 48)}><i class="ph ph-arrow-down"></i>{t('Show more')} ({d.total - d.items.length})</button></div>}
    </div>
  );
}
