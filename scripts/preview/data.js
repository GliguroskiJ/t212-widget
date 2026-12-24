'use strict';
// Made-up two years of an account, run through the app's own calculations, for the design previews (mock.js reads it).
const { analyse } = require('../../main/perf');
const { forecast, exposure } = require('../../main/insight');
const { rangeStart } = require('../../main/t212');

const DAY = 86400e3;
const rng = seed => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const norm = r => (r() + r() + r() + r() - 2) * 1.7;

module.exports = function previewData(now = Date.now()) {
  const r = rng(20261), D = 760, end = 1284640.5;
  const walk = (drift, vol) => { let v = 1; return Array.from({ length: D + 1 }, () => (v *= 1 + drift + norm(r) * vol)); };
  const idx = walk(0.00052, 0.0062), own = idx.map((v, i) => v * (1 + 0.09 * i / D + 0.02 * Math.sin(i / 60)));
  const flows = [], points = [];
  let units = 0, paid = 0;
  for (let i = 0; i <= D; i++) {
    const t = now - (D - i) * DAY;
    if (i % 30 === 0) { const a = i ? 22000 + Math.round(r() * 8) * 1000 : 420000; units += a / own[i]; paid += a; flows.push([t, a]); }
    points.push([t, units * own[i], units * own[i] - paid]);
  }
  const k = end / points[D][1];
  for (const p of points) { p[1] *= k; p[2] *= k; }
  for (const f of flows) f[1] = f[1] * k;
  const bench = idx.map((v, i) => [now - (D - i) * DAY, v]);
  const income = Array.from({ length: 24 }, (_, i) => [now - (720 - i * 30) * DAY, 300 + i * 22]);
  const analysis = {};
  for (const range of ['1M', '6M', 'YTD', '1Y', 'ALL']) {
    const from = rangeStart(range, now);
    let fl = flows;
    if (from) { const b = points.filter(p => p[0] <= from).pop() || points[0]; fl = [[b[0], b[1]], ...flows.filter(f => f[0] > b[0])]; }
    analysis[range] = { ...analyse({ points, from, income, flows: fl, bench, value: end, now }), range, currency: 'CZK', fx: 1, benchmark: { key: 'world', name: 'MSCI World', error: null } };
  }
  const POS = [['VWCEd_EQ', 'VWCE', 'Vanguard FTSE All-World', 354560, 2164, 'EUR', 'IE00BK5BQT80', 'VWCE.DE'], ['NVDA_US_EQ', 'NVDA', 'NVIDIA Corp', 236410, 112, 'USD', 'US67066G1040', 'NVDA'], ['MSFT_US_EQ', 'MSFT', 'Microsoft Corp', 181120, 48, 'USD', 'US5949181045', 'MSFT'],
    ['AAPL_US_EQ', 'AAPL', 'Apple Inc', 145240, 64, 'USD', 'US0378331005', 'AAPL'], ['CEZ_CZ_EQ', 'CEZ', 'ČEZ a.s.', 118190, 124, 'CZK', 'CZ0005112300', 'CEZ.PR'], ['TSLA_US_EQ', 'TSLA', 'Tesla Inc', 87350, 38, 'USD', 'US88160R1014', 'TSLA']]
    .map(([ticker, sym, name, value, qty, cur, isin, y]) => ({ ticker, sym, name, value, qty, cur, isin, y }));
  const st = (sector, country = 'United States') => ({ fund: false, sector, country, sectors: {}, top: [] });
  const profiles = { NVDA: st('Technology'), MSFT: st('Technology'), AAPL: st('Technology'), 'CEZ.PR': st('Utilities', 'Czech Republic'), TSLA: st('Consumer Cyclical'),
    'VWCE.DE': { fund: true, sectors: { Technology: .27, 'Financial Services': .17, Industrials: .11, 'Consumer Cyclical': .105, Healthcare: .09, 'Communication Services': .085, 'Consumer Defensive': .055, Energy: .036, 'Basic Materials': .033, Utilities: .026, 'Real Estate': .02 },
      top: [['NVDA', 'NVIDIA Corp', .046], ['AAPL', 'Apple Inc', .041], ['MSFT', 'Microsoft Corp', .038], ['AMZN', 'Amazon.com Inc', .024], ['GOOGL', 'Alphabet Inc Class A', .019], ['AVGO', 'Broadcom Inc', .015], ['META', 'Meta Platforms Inc', .014], ['TSLA', 'Tesla Inc', .012]] } };
  const divs = [];
  for (const [tk, per, n] of [['AAPL_US_EQ', 5.2, 4], ['MSFT_US_EQ', 17, 4], ['CEZ_CZ_EQ', 41, 1], ['NVDA_US_EQ', .22, 4]]) { const p = POS.find(x => x.ticker === tk); for (let i = 0; i < n; i++) divs.push({ ticker: tk, time: now - (20 + i * 91) * DAY, qty: p.qty * .8, amount: p.qty * .8 * per }); }
  return {
    analysis,
    forecast: { ...forecast({ dividends: divs, positions: POS, yields: { TSLA_US_EQ: { yield: 0 } }, now }), complete: true, currency: 'CZK', fx: 1 },
    exposure: { ...exposure({ positions: POS, profiles }), error: null, fx: 1, currency: 'CZK' }
  };
};
