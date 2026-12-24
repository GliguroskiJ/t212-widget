'use strict';
// Return maths on the recorded portfolio history.  Points are [time, value, P/L, estimated?].
// Money put in or taken out is what the value moved without the P/L moving:
//   flow_i = (value_i − value_{i−1}) − (P/L_i − P/L_{i−1})
// so nothing here depends on the downloaded cash history and deposits never count as a gain.

const DAY = 86400e3;
const num = v => (Number.isFinite(v) ? v : 0);

function flowsOf(pts) {
  const out = [];
  for (let i = 1; i < pts.length; i++) out.push([pts[i][0], num(pts[i][1] - pts[i - 1][1]) - num(pts[i][2] - pts[i - 1][2])]);
  return out;
}

// Modified Dietz: the gain over the money that was actually working, each deposit weighted by the
// share of the period it was in. `pts` starts at the base point and ends now. → fraction or 0
function dietz(pts, gain) {
  if (pts.length < 2) return 0;
  const t0 = pts[0][0], span = pts[pts.length - 1][0] - t0;
  let cap = num(pts[0][1]);
  if (span > 0) for (const [t, f] of flowsOf(pts)) cap += f * (1 - (t - t0) / span);
  return cap > 0 ? gain / cap : 0;
}

// one point per local day (the last one of the day)
function daily(pts) {
  const out = [];
  let last = '';
  for (const p of pts) {
    const d = new Date(p[0]);
    const k = d.getFullYear() + '-' + d.getMonth() + '-' + d.getDate();
    if (k === last) out[out.length - 1] = p; else { out.push(p); last = k; }
  }
  return out;
}

// money the account earned outside the price moves: [[t, amount]] ascending — dividends and interest, minus account fees
const INCOME = ['INTEREST_ON_FREE_CASH', 'LENDING_INTEREST', 'FEE'];
function incomeOf(dividends, transactions) {
  return dividends.map(d => [d.time, d.amount || 0])
    .concat(transactions.filter(x => INCOME.includes(x.type)).map(x => [x.time, x.type === 'FEE' ? -Math.abs(x.amount || 0) : x.amount || 0]))
    .filter(x => x[0] && x[1]).sort((a, b) => a[0] - b[0]);
}
// time-weighted growth: [[t, factor since the first point]]. `income` = [[t, amount]] ascending: dividends and interest,
// which Trading 212 keeps outside its P/L (and so do the rebuilt points, see fullhistory.js)
function growth(pts, income = []) {
  const out = [];
  let f = 1, j = 0;
  pts.forEach((p, i) => {
    if (i) {
      const a = pts[i - 1];
      let inc = 0;
      while (j < income.length && income[j][0] <= p[0]) { if (income[j][0] > a[0]) inc += income[j][1]; j++; }
      const dpl = num(p[2] - a[2]);
      const flow = num(p[1] - a[1]) - dpl - inc;         // the income is in the value already, it isn't a deposit
      const base = num(a[1]) + Math.max(0, flow);
      const r = base > 0 ? (dpl + inc) / base : 0;
      f *= 1 + Math.max(-0.95, Math.min(5, r));
    } else while (j < income.length && income[j][0] <= p[0]) j++;
    out.push([p[0], f]);
  });
  return out;
}

// last value at or before t in an ascending [[t, v]] series (null before the first point)
function at(series, t) {
  let lo = 0, hi = series.length - 1, r = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (series[m][0] <= t) { r = m; lo = m + 1; } else hi = m - 1; }
  return r < 0 ? null : series[r][1];
}

function drawdown(g) {
  let peak = -Infinity, peakT = null, worst = { pct: 0, from: null, to: null };
  for (const [t, v] of g) {
    if (v > peak) { peak = v; peakT = t; }
    const d = v / peak - 1;
    if (d < worst.pct) worst = { pct: d, from: peakT, to: t };
  }
  const now = g.length ? g[g.length - 1][1] / peak - 1 : 0;
  return { ...worst, now };
}

// calendar months: [{ y, m, r }] from growth points (the first month may be partial)
function monthly(g) {
  const out = [];
  let base = g.length ? g[0][1] : 1;
  g.forEach(([t, v], i) => {
    const d = new Date(t), y = d.getFullYear(), m = d.getMonth();
    const last = out[out.length - 1];
    if (!last || last.y !== y || last.m !== m) { if (i) base = g[i - 1][1]; out.push({ y, m, r: v / base - 1 }); }
    else last.r = v / base - 1;
  });
  return out;
}

// yearly volatility from daily growth (trading days only: flat days are weekends)
function volatility(g) {
  const r = [];
  for (let i = 1; i < g.length; i++) { const x = g[i][1] / g[i - 1][1] - 1; if (Math.abs(x) > 1e-9) r.push(x); }
  if (r.length < 20) return null;
  const m = r.reduce((a, b) => a + b, 0) / r.length;
  return Math.sqrt(r.reduce((a, b) => a + (b - m) ** 2, 0) / (r.length - 1)) * Math.sqrt(252);
}

// money-weighted return: flows [[t, amount]] (deposit > 0), worth `value` at `now` → { r, yearly } or null.
// Yearly from one year on. A shorter time isn't blown up to a year (+3 % in a month is not +43 % a year): it gets its own return.
function moneyReturn(flows, value, now) {
  const f = flows.filter(x => x[1]);
  if (!f.length || !(value >= 0)) return null;
  const span = now - Math.min(...f.map(x => x[0]));
  if (span < 2 * DAY) return null;
  const yearly = span >= 364 * DAY, unit = yearly ? 365 * DAY : span;
  const npv = r => f.reduce((a, [t, v]) => a + v * Math.pow(1 + r, (now - t) / unit), 0) - value;
  let lo = -0.99, hi = 10;
  if (npv(lo) > 0 || npv(hi) < 0) return null;
  for (let i = 0; i < 100; i++) { const m = (lo + hi) / 2; if (npv(m) > 0) hi = m; else lo = m; }
  return { r: (lo + hi) / 2, yearly };
}

// the same deposits and withdrawals put into the benchmark on the same days → its value now
function whatIf(flows, bench) {
  if (!bench.length) return null;
  const last = bench[bench.length - 1][1];
  let units = 0, used = 0, before = 0;
  for (const [t, a] of flows) {
    let px = at(bench, t);
    if (px == null) { px = bench[0][1]; before++; }
    units += a / px; used += a;
  }
  return { value: Math.max(0, units) * last, net: used, before };
}

const thin = (a, n) => (a.length <= n ? a : Array.from({ length: n }, (_, i) => a[Math.round(i * (a.length - 1) / (n - 1))]));

/**
 * Everything the Performance page shows.
 * @param {Array} points   recorded history (ascending)
 * @param {number} from    start of the chosen range (0 = everything)
 * @param {Array} income   [[t, amount]] dividends + interest, ascending
 * @param {Array} flows    [[t, amount]] deposits (+) and withdrawals (−), ascending; null = history not complete
 * @param {Array} bench    [[t, price in the account currency]] daily, ascending; null = not available
 */
function analyse({ points, from = 0, income = [], flows = null, bench = null, value, now = Date.now() }) {
  const all = daily(points.filter(p => Number.isFinite(p[1]) && Number.isFinite(p[2]) && p[1] > 0));
  if (all.length < 2) return null;
  let i0 = 0;
  while (i0 + 1 < all.length && all[i0 + 1][0] <= from) i0++;
  const sel = all.slice(i0);
  if (sel.length < 2) return null;
  const g = growth(sel, income);
  const start = g[0][0], total = g[g.length - 1][1] - 1;
  const years = (g[g.length - 1][0] - start) / (365 * DAY);
  const months = monthly(g);
  const full = months.slice(from ? 0 : 1);
  const rank = (full.length ? full : months).slice().sort((a, b) => a.r - b.r);
  let b = null;
  if (bench && bench.length > 1) {
    const b0 = at(bench, start) ?? bench[0][1];
    const line = g.map(([t]) => [t, (at(bench, t) ?? b0) / b0]);
    const bm = monthly(line);
    b = { total: (line[line.length - 1][1] - 1) * 100, line: thin(line, 260).map(([t, v]) => [t, (v - 1) * 100]), months: bm.map(x => ({ ...x, r: x.r * 100 })), drawdown: drawdown(line).pct * 100,
      whatIf: flows && flows.length ? whatIf(flows, bench) : null };
    if (b.whatIf) b.whatIf.diff = value - b.whatIf.value;
  }
  const dd = drawdown(g), money = flows ? moneyReturn(flows, value, now) : null;
  return {
    from: start, partial: from > 0 && start > from + 2 * DAY, estimated: sel.some(p => p[3]),
    line: thin(g, 260).map(([t, v]) => [t, (v - 1) * 100]),
    total: total * 100, yearly: years >= 1.1 ? (Math.pow(1 + total, 1 / years) - 1) * 100 : null,
    money: money && { r: money.r * 100, yearly: money.yearly },
    months: months.map(x => ({ ...x, r: x.r * 100 })),
    best: rank.length ? { ...rank[rank.length - 1], r: rank[rank.length - 1].r * 100 } : null, worst: rank.length ? { ...rank[0], r: rank[0].r * 100 } : null,
    upMonths: months.filter(x => x.r > 0).length,
    drawdown: { pct: dd.pct * 100, from: dd.from, to: dd.to, now: dd.now * 100 }, volatility: (v => (v == null ? null : v * 100))(volatility(g)),
    bench: b
  };
}

module.exports = { analyse, dietz, INCOME, incomeOf, flowsOf, growth, daily, drawdown, monthly, moneyReturn, whatIf, volatility, at };
