// Tax conversion + CSV, reminders on notes and the weekly summary.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { compute, toCsv, rateFor } = require('../main/tax');
const T = (y, m, d) => new Date(y, m - 1, d, 12).getTime();
const o = (side, qty, value, time) => ({ side, qty, value, time, ticker: 'AAPL_US_EQ', sym: 'AAPL', name: '=Apple; "Inc"', fillType: 'TRADE' });
// a EUR account: the 100 000 Kč test and the tax are in CZK, a purchase uses the rate of its own year
const r = compute({ orders: [o('BUY', 10, 4000, T(2023, 5, 1)), o('SELL', 10, 5000, T(2025, 5, 1))], dividends: [], transactions: [], positions: [], year: 2025, now: T(2025, 12, 1), currency: 'EUR' });
assert.equal(r.currency, 'CZK'); assert.equal(r.account, 'EUR'); assert.deepEqual(r.rate, { rate: 24.66, exact: true });
assert.equal(Math.round(r.sales.gross), 123300); assert.equal(r.sales.valueTest, false); assert.equal(Math.round(r.sales.taxBase), Math.round(5000 * 24.66 - 4000 * 23.97));
assert.equal(rateFor('EUR', 2026).exact, false); assert.equal(rateFor('XYZ', 2025), null);
const csv = toCsv(r);
assert.ok(csv.startsWith('\ufeff') && csv.includes('\r\n')); assert.ok(csv.includes('"\'=Apple; ""Inc"""'), 'no formula, quoted'); assert.ok(csv.includes('123300')); assert.ok(csv.includes('jednotný kurz 24,66'));

const { Notifier } = require('../main/notify');
let clock = new Date(2026, 5, 6, 8, 0).getTime();              // a Saturday, 8:00
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 't212-notes-'));
const n = new Notifier({ dir, now: () => clock });
const notes = { AAPL_US_EQ: { text: 'Check results', remind: clock + 3600e3, sym: 'AAPL', name: 'Apple' }, OLD_US_EQ: { text: 'x', remind: clock - 60 * 86400e3 }, NONE_US_EQ: { text: 'no date' } };
assert.equal(n.checkNotes(notes), 0, 'not yet');
clock += 2 * 3600e3;
assert.equal(n.checkNotes(notes), 1); assert.equal(n.checkNotes(notes), 0, 'once');
assert.equal(n.list({ kind: 'mine' }).items[0].text, 'Check results');
const week = () => ({ abs: 100, pct: 1, currency: 'CZK', best: null, worst: null });
assert.equal(n.checkWeek(() => null), 0, 'nothing to say'); assert.equal(n.checkWeek(week), 1); assert.equal(n.checkWeek(week), 0, 'once a week');
n.clear(); assert.equal(n.checkWeek(week), 0, 'not again after the list was cleared');
clock += 86400e3; assert.equal(n.checkWeek(week), 0, 'Sunday'); clock += 6 * 86400e3; assert.equal(n.checkWeek(week), 1, 'next Saturday');
assert.equal(n.list({ kind: 'mine' }).items.length, 1);
console.log('OK extras');
