'use strict';
// Rebalancing calculator: how to get from the current weights to the target ones.
// It only calculates — the app is read-only and never places an order.

/**
 * @param {Array} rows     [{ ticker, value }] current holdings (or 0 for something new)
 * @param {Object} targets { ticker: % } — holdings without a target keep their share of the rest
 * @param {number} cash    new money to invest
 * @param {string} mode    'buy' = only spend the cash, never sell · 'full' = buy and sell to hit the targets
 * @returns {{ rows: Array, sum: number, over: boolean, bought: number, sold: number, drift: number, driftAfter: number }}
 */
function rebalance({ rows, targets = {}, cash = 0, mode = 'buy' }) {
  const has = t => Number.isFinite(targets[t]);
  const now = rows.reduce((a, r) => a + r.value, 0);
  const add = Math.max(0, cash || 0), total = now + add;
  const set = rows.filter(r => has(r.ticker)).reduce((a, r) => a + targets[r.ticker], 0);
  const free = rows.filter(r => !has(r.ticker)), freeNow = free.reduce((a, r) => a + r.value, 0);
  // what the targets leave over goes to the holdings without one, by their current size
  const rest = Math.max(0, 100 - set), k = set > 100 ? 100 / set : 1;
  const alone = !free.length && set > 0 && set < 100 ? 100 / set : 1;       // every holding has a target but they don't reach 100 %
  const goal = r => (has(r.ticker) ? targets[r.ticker] * k * alone : freeNow ? rest * r.value / freeNow : rest / (free.length || 1)) / 100;
  const out = rows.map(r => ({ ...r, now: now ? r.value / now * 100 : 0, target: goal(r) * 100, want: goal(r) * total, move: 0, isSet: has(r.ticker) }));
  if (mode === 'full') for (const r of out) r.move = r.want - r.value;
  else if (add > 0) {
    // the cash goes to whatever is missing the most, in proportion to what is missing
    const gaps = out.map(r => Math.max(0, r.want - r.value)), need = gaps.reduce((a, b) => a + b, 0);
    out.forEach((r, i) => { r.move = need > 0 ? add * gaps[i] / need : add * r.target / 100; });
  }
  const end = out.reduce((a, r) => a + r.value + r.move, 0);
  for (const r of out) r.after = end ? (r.value + r.move) / end * 100 : 0;
  const off = key => out.reduce((a, r) => a + Math.abs(r[key] - r.target), 0) / 2;
  return { rows: out, sum: set, over: set > 100.005, bought: out.reduce((a, r) => a + Math.max(0, r.move), 0), sold: out.reduce((a, r) => a + Math.max(0, -r.move), 0), drift: off('now'), driftAfter: off('after') };
}

// buying only: how much cash brings every holding to its target without selling anything
function cashToTarget(rows, targets) {
  const r = rebalance({ rows, targets, cash: 0, mode: 'full' });
  let total = 0;
  for (const x of r.rows) if (x.target > 0) total = Math.max(total, x.value / (x.target / 100));
  const now = rows.reduce((a, x) => a + x.value, 0);
  return r.rows.some(x => x.target <= 0 && x.value > 0) ? null : Math.max(0, total - now);
}

module.exports = { rebalance, cashToTarget };
