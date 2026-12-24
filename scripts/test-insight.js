// Performance maths, dividend forecast, look-through and splits.
const assert = require('assert');
const P = require('../main/perf'); const I = require('../main/insight'); const { adjust, adjustOrders } = require('../main/splits');
const DAY = 86400e3, near = (a, b, e = 1e-6, m) => assert.ok(Math.abs(a - b) < e, (m || '') + ` ${a} ≠ ${b}`);
const T = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

// ── returns ──
// +10 %, then a deposit doubles the money, then +10 % → time-weighted 21 %, whatever the deposit
const pts = [[T(2025, 1, 1), 1000, 0], [T(2025, 2, 1), 1100, 100], [T(2025, 2, 2), 2200, 100], [T(2025, 3, 1), 2420, 320]];
near(P.growth(pts).at(-1)[1], 1.21);
near(P.flowsOf(pts).reduce((a, f) => a + f[1], 0), 1100);
near(P.dietz([[0, 1000, 0], [10, 1100, 100]], 100), 0.1);
near(P.dietz([[0, 1000, 0], [5, 2000, 0], [10, 2100, 100]], 100), 100 / 1500);
assert.equal(P.dietz([[0, 0, 0]], 5), 0);
// a dividend raises the value but not Trading 212's P/L → counted as income, not as a deposit; the same for rebuilt points
near(P.growth([[1, 1000, 0], [2, 1010, 0]], [[2, 10]]).at(-1)[1], 1.01, 1e-9);
near(P.growth([[1, 1000, 0, 1], [2, 1010, 0, 1]], [[2, 10]]).at(-1)[1], 1.01, 1e-9);
assert.deepEqual(P.incomeOf([{ time: 3, amount: 5 }], [{ type: 'DEPOSIT', time: 1, amount: 100 }, { type: 'INTEREST_ON_FREE_CASH', time: 2, amount: 1 }, { type: 'FEE', time: 4, amount: 2 }, { type: 'OTHER', time: 5, amount: 50 }]), [[2, 1], [3, 5], [4, -2]]);
const dd = P.drawdown([[1, 1], [2, 2], [3, 1.5], [4, 1.8]]);
near(dd.pct, -0.25); assert.equal(dd.from, 2); assert.equal(dd.to, 3); near(dd.now, -0.1);
const mo = P.monthly([[T(2025, 1, 5), 1], [T(2025, 1, 31), 1.1], [T(2025, 2, 28), 1.21]]);
assert.equal(mo.length, 2); near(mo[0].r, 0.1); near(mo[1].r, 0.1);
near(P.moneyReturn([[0, 1000]], 1100, 365 * DAY).r, 0.1, 1e-4); near(P.moneyReturn([[0, 1000]], 1210, 730 * DAY).r, 0.1, 1e-4);
near(P.moneyReturn([[0, 1000], [182.5 * DAY, 1000]], 2150, 365 * DAY).r, 0.1006, 2e-3);
// under a year: the return of that time, not blown up to a year
const month = P.moneyReturn([[0, 1000]], 1030, 30 * DAY); near(month.r, 0.03, 1e-6); assert.equal(month.yearly, false);
near(P.moneyReturn([[0, 1000], [15 * DAY, 1000]], 2030, 30 * DAY).r, 0.02, 2e-4, 'half of the money worked half of the time');
assert.equal(P.moneyReturn([[0, 1000]], 1001, DAY), null, 'a day says nothing');
const wi = P.whatIf([[1, 100], [3, 100]], [[1, 10], [2, 15], [3, 20]]);
near(wi.value, 300); near(wi.net, 200);
const an = P.analyse({ points: pts, from: 0, flows: [[T(2025, 1, 1), 1000], [T(2025, 2, 2), 1100]], bench: [[T(2025, 1, 1), 100], [T(2025, 2, 2), 110], [T(2025, 3, 1), 110]], value: 2420, now: T(2025, 3, 1) });
near(an.total, 21, 1e-6); near(an.bench.total, 10, 1e-6); near(an.bench.whatIf.value, 1100 + 1100, 1e-6); near(an.bench.whatIf.diff, 220, 1e-6);
assert.equal(P.analyse({ points: [], value: 0 }), null);

// ── dividends ──
const now = T(2026, 6, 1);
const f = I.forecast({ now, positions: [{ ticker: 'A', sym: 'A', name: 'A', qty: 20, value: 1000 }, { ticker: 'B', sym: 'B', name: 'B', qty: 5, value: 2000 }, { ticker: 'C', sym: 'C', name: 'C', qty: 1, value: 500 }],
  dividends: [{ ticker: 'A', amount: 10, qty: 10, time: T(2025, 9, 1) }, { ticker: 'A', amount: 12, qty: 10, time: T(2026, 3, 1) }, { ticker: 'A', amount: 99, qty: 10, time: T(2024, 3, 1) }, { ticker: 'X', amount: 50, qty: 1, time: T(2026, 1, 1) }],
  yields: { B: { yield: 0.04, next: null } }, wht: () => 0.15 });
near(f.by.find(x => x.ticker === 'A').amount, 44, 1e-9, 'twice the shares → twice the dividend');
near(f.by.find(x => x.ticker === 'B').amount, 2000 * 0.04 * 0.85, 1e-9);
assert.deepEqual(f.silent, ['C']); assert.equal(f.months.length, 13);
near(f.months.reduce((a, m) => a + m.amount, 0), f.total, 1e-9, 'every expected payment falls into the table');

// held for three months of a quarterly payer: the payments from before the purchase are added in the same rhythm
const young = (d, o = {}) => I.forecast({ now, positions: [{ ticker: 'Q', sym: 'Q', name: 'Q', qty: 10, value: 1000, opened: T(2026, 2, 1), ...o }], dividends: d.map(([y, m, a, q = 10]) => ({ ticker: 'Q', amount: a, qty: q, time: T(y, m, 15) })), yields: o.yields || {}, wht: () => 0 });
let q = young([[2026, 2, 5], [2026, 5, 5]]);
near(q.total, 20, 1e-9, 'four quarterly payments'); assert.deepEqual(q.events.map(e => new Date(e.time).getMonth() + 1), [8, 11, 2, 5]);
near(young([[2026, 5, 5]], { yields: { Q: { yield: 0.02 } } }).total, 20, 1e-9, 'one payment so far: the yield tells how often');
near(young([[2026, 5, 20]], { yields: { Q: { yield: 0.02 } } }).total, 20, 1e-9, 'a yearly payer is not multiplied');
near(young([[2026, 5, 5]]).total, 5, 1e-9, 'nothing to tell the rhythm from');
near(young([[2026, 5, 3], [2026, 5, 2]], { yields: { Q: { yield: 0.02 } } }).total, 20, 1e-9, 'one payment in two rows');
near(young([[2026, 2, 5], [2026, 5, 5]], { opened: T(2024, 1, 1) }).total, 10, 1e-9, 'held all year: what came is what comes');

// ── look-through ──
const etf = I.profile({ quoteType: { quoteType: 'ETF' }, topHoldings: { holdings: [{ symbol: 'NVDA', holdingName: 'NVIDIA Corp', holdingPercent: { raw: 0.05 } }], sectorWeightings: [{ technology: { raw: 0.3 } }, { healthcare: { raw: 0.7 } }] } });
const st = I.profile({ quoteType: { quoteType: 'EQUITY' }, assetProfile: { sector: 'Technology', country: 'United States' } });
const e = I.exposure({ positions: [{ ticker: 'NVDA_US_EQ', sym: 'NVDA', name: 'NVIDIA', value: 400, cur: 'USD', isin: 'US67066G1040', y: 'NVDA' }, { ticker: 'VWCEd_EQ', sym: 'VWCE', name: 'Vanguard', value: 600, cur: 'EUR', isin: 'IE00BK5BQT80', y: 'VWCE.DE' }], profiles: { NVDA: st, 'VWCE.DE': etf } });
near(e.companies[0].value, 430); near(e.companies[0].direct, 400); near(e.companies[0].via.VWCE, 30); assert.equal(e.companies[0].ticker, 'NVDA_US_EQ');
near(e.sectors.find(s => s.key === 'Technology').value, 580); near(e.sectors.reduce((a, s) => a + s.value, 0), 1000);
near(e.funds, 60); near(e.effective, 1 / (0.16 + 0.36));
assert.equal(I.nameKey('Alphabet Inc. Class A'), I.nameKey('Alphabet Inc (Class C)'));
assert.equal(I.profile({ quoteType: { quoteType: 'EQUITY' } }), null);

// ── splits ──
const b = (qty, time, side = 'BUY', price = 100) => ({ ticker: 'N', fillType: 'TRADE', side, qty, time, price });
const raw = [b(2, 1, 'BUY', 1000), b(5, 20)];
assert.deepEqual(adjust(raw, [[10, 10]], 25).map(x => [x.qty, x.price]), [[20, 100], [5, 100]]);
assert.equal(adjust(raw, [[10, 10]], 7), raw, 'the shares held already add up → nothing is converted');
assert.deepEqual(adjustOrders([...raw, { ...b(1, 1), ticker: 'Z' }], { N: [[10, 10]] }, { N: 25 }).map(x => x.qty), [20, 5, 1]);
console.log('INSIGHT TESTS PASSED');
