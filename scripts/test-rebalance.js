'use strict';
// Rebalancing calculator (src/rebalance.js)
const assert = require('assert');
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} ≈ ${b}`);
const { rebalance, cashToTarget } = require('../src/rebalance');
const rows = [{ ticker: 'A', value: 600 }, { ticker: 'B', value: 300 }, { ticker: 'C', value: 100 }];
// full: hits the targets exactly, buys = sells without new money
let r = rebalance({ rows, targets: { A: 40, B: 40, C: 20 }, mode: 'full' });
assert.deepStrictEqual(r.rows.map(x => Math.round(x.move)), [-200, 100, 100]);
near(r.bought, r.sold); near(r.driftAfter, 0); near(r.drift, 20);
// buy only: spends all the cash, never sells, gets closer
r = rebalance({ rows, targets: { A: 40, B: 40, C: 20 }, cash: 200, mode: 'buy' });
assert.ok(r.rows.every(x => x.move >= 0)); near(r.bought, 200); near(r.rows[0].move, 0); assert.ok(r.driftAfter < r.drift);
// holdings without a target share the rest by size
r = rebalance({ rows, targets: { A: 20 }, mode: 'full' });
near(r.rows[1].target, 60); near(r.rows[2].target, 20);
// targets over 100 % are scaled down and flagged; under 100 % with everything set are scaled up
r = rebalance({ rows, targets: { A: 100, B: 100, C: 0 }, mode: 'full' });
assert.ok(r.over); near(r.rows[0].target, 50); near(r.rows[2].target, 0);
r = rebalance({ rows, targets: { A: 40, B: 40, C: 0 }, mode: 'full' });
near(r.rows.reduce((a, x) => a + x.target, 0), 100);
// cash needed to reach the targets by buying only
near(cashToTarget(rows, { A: 40, B: 40, C: 20 }), 500);
assert.strictEqual(cashToTarget(rows, { A: 60, B: 40, C: 0 }), null);
assert.strictEqual(rebalance({ rows: [], targets: {}, cash: 100 }).bought, 0);
console.log('REBALANCE TESTS PASSED');
