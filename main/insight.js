'use strict';
// Two views the Trading 212 API doesn't have: what dividends to expect in the next 12 months, and what the
// portfolio really consists of once funds are opened up (sectors, single companies, countries, currencies).

const DAY = 86400e3;
const YEAR = 365 * DAY;
const addYear = t => { const d = new Date(t); d.setFullYear(d.getFullYear() + 1); return d.getTime(); };

// ── dividend forecast ────────────────────────────────────────
// Every payment of the last 12 months is expected again a year later, with the amount per share it had and the
// shares held now. A holding that hasn't paid yet falls back to its published yield, spread over four payments.
// Amounts are net in the account currency, as Trading 212 paid them; the yield fallback is reduced by `wht`.
function forecast({ dividends, positions, yields = {}, wht = () => 0.15, now = Date.now() }) {
  const events = [], by = {};
  const add = (p, time, amount, how) => {
    events.push({ ticker: p.ticker, sym: p.sym, name: p.name, time, amount, how });
    const r = by[p.ticker] || (by[p.ticker] = { ticker: p.ticker, sym: p.sym, name: p.name, amount: 0, count: 0, how, value: p.value });
    r.amount += amount; r.count++;
  };
  for (const p of positions) {
    if (!(p.qty > 0)) continue;
    const mine = dividends.filter(d => d.ticker === p.ticker && d.time > now - YEAR && d.time <= now && d.amount > 0 && d.qty > 0);
    if (mine.length) { for (const d of mine) add(p, addYear(d.time), d.amount / d.qty * p.qty, 'history'); continue; }
    const y = yields[p.ticker];
    if (!y || !(y.yield > 0) || y.yield > 0.3) continue;
    const net = p.value * y.yield * (1 - wht(p));
    let first = y.next && y.next > now ? y.next : now + 45 * DAY;
    while (first > now + YEAR / 4) first -= YEAR / 4;
    for (let i = 0; i < 4; i++) add(p, first + i * YEAR / 4, net / 4, 'yield');
  }
  events.sort((a, b) => a.time - b.time);
  const months = [];
  const d0 = new Date(now);
  for (let i = 0; i < 13; i++) { const d = new Date(d0.getFullYear(), d0.getMonth() + i, 1); months.push({ y: d.getFullYear(), m: d.getMonth(), amount: 0 }); }
  for (const e of events) {
    const d = new Date(e.time);
    const b = months.find(x => x.y === d.getFullYear() && x.m === d.getMonth());
    if (b) b.amount += e.amount;
  }
  const total = events.reduce((a, e) => a + e.amount, 0);
  const value = positions.reduce((a, p) => a + (p.value || 0), 0);
  const paid = dividends.filter(d => d.time > now - YEAR && d.time <= now).reduce((a, d) => a + (d.amount || 0), 0);
  return { total, perMonth: total / 12, yield: value ? total / value * 100 : 0, last12: paid, events, months, by: Object.values(by).sort((a, b) => b.amount - a.amount),
    silent: positions.filter(p => p.qty > 0 && !by[p.ticker]).map(p => p.sym) };
}

// ── what is inside ───────────────────────────────────────────
const SECTOR = { realestate: 'Real Estate', consumer_cyclical: 'Consumer Cyclical', basic_materials: 'Basic Materials', consumer_defensive: 'Consumer Defensive', technology: 'Technology',
  communication_services: 'Communication Services', financial_services: 'Financial Services', utilities: 'Utilities', industrials: 'Industrials', energy: 'Energy', healthcare: 'Healthcare' };
const raw = v => (v && typeof v === 'object' ? v.raw ?? null : v ?? null);

// Yahoo quoteSummary (assetProfile, topHoldings, quoteType) → { fund, sector, country, sectors: {name: share}, top: [[symbol, name, share]] }
function profile(q) {
  if (!q) return null;
  const type = (q.quoteType && q.quoteType.quoteType) || '';
  const a = q.assetProfile || {}, th = q.topHoldings || {};
  const sectors = {};
  for (const o of th.sectorWeightings || []) for (const [k, v] of Object.entries(o || {})) { const x = Number(raw(v)); if (x > 0) sectors[SECTOR[k] || k] = x; }
  const top = (th.holdings || []).map(h => [String(h.symbol || '').toUpperCase(), h.holdingName || h.symbol || '', Number(raw(h.holdingPercent)) || 0]).filter(h => h[2] > 0).slice(0, 25);
  const fund = type === 'ETF' || type === 'MUTUALFUND' || top.length > 0;
  if (!fund && !a.sector && !a.country) return null;
  return { fund, sector: a.sector || null, country: a.country || null, sectors, top };
}

const COMPANY = /[,.]?\s+(inc|corp|corporation|co|company|plc|ag|se|sa|nv|n\.v|ltd|limited|holdings?|group|class [abc]|cl [abc])\.?$/i;
const nameKey = s => { let n = String(s || '').replace(/\(.*?\)/g, ' ').trim(), p; do { p = n; n = n.replace(COMPANY, '').trim(); } while (n !== p && n); return n.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ''); };

// positions: [{ ticker, sym, name, value, cur, isin, y (Yahoo symbol), fund? }], profiles: { yahooSymbol: profile }
function exposure({ positions, profiles, cash = 0 }) {
  const total = positions.reduce((a, p) => a + p.value, 0) || 1;
  const sum = (o, k, v, extra) => { const r = o[k] || (o[k] = { key: k, value: 0, direct: 0, via: {}, ...extra }); r.value += v; return r; };
  const sectors = {}, companies = {}, currencies = {}, countries = {}, types = {};
  let opened = 0, funds = 0;
  for (const p of positions) {
    const pr = profiles[p.y] || null;
    const fund = pr ? pr.fund : !!p.fund;
    sum(currencies, p.cur || '?', p.value);
    sum(types, fund ? 'fund' : 'stock', p.value);
    if (!fund) {
      sum(sectors, (pr && pr.sector) || '?', p.value).direct += p.value;
      const iso = /^[A-Z]{2}/.test(p.isin || '') ? p.isin.slice(0, 2) : '?';
      sum(countries, iso, p.value);
      sum(companies, nameKey(p.name) || p.sym, p.value, { sym: p.sym, name: p.name, ticker: p.ticker }).direct += p.value;
      continue;
    }
    funds += p.value;
    sum(countries, 'FUND', p.value);
    const w = pr ? Object.entries(pr.sectors) : [];
    const known = Math.min(1, w.reduce((a, [, x]) => a + x, 0));
    for (const [s, x] of w) { const r = sum(sectors, s, p.value * x); r.via[p.sym] = (r.via[p.sym] || 0) + p.value * x; }
    if (known < 0.995) { const r = sum(sectors, '?', p.value * (1 - known)); r.via[p.sym] = (r.via[p.sym] || 0) + p.value * (1 - known); }
    for (const [sym, name, x] of (pr && pr.top) || []) {
      const k = nameKey(name) || sym;
      const r = sum(companies, k, p.value * x, { sym, name, ticker: null });
      r.via[p.sym] = (r.via[p.sym] || 0) + p.value * x;
      opened += p.value * x;
    }
  }
  const list = o => Object.values(o).map(x => ({ ...x, pct: x.value / total * 100 })).sort((a, b) => b.value - a.value);
  const comp = list(companies);
  // concentration of the holdings themselves (Herfindahl) → "as if it were n equal positions"
  const hhi = positions.reduce((a, p) => a + (p.value / total) ** 2, 0);
  return { total, cash, sectors: list(sectors), companies: comp.slice(0, 15), currencies: list(currencies), countries: list(countries), types: list(types),
    funds: funds / total * 100, seen: funds ? opened / funds * 100 : null, effective: hhi ? 1 / hhi : 0, top5: positions.map(p => p.value).sort((a, b) => b - a).slice(0, 5).reduce((a, v) => a + v, 0) / total * 100 };
}

module.exports = { forecast, exposure, profile, nameKey };
