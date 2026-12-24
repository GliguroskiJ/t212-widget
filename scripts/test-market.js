// Exchange calendar: computed holidays and early closes against the calendars the exchanges publish.
const assert = require('assert');
const { marketStatus, holidays, earlyCloses } = require('../main/market');
const weekday = l => l.filter(d => { const w = new Date(d + 'T12:00:00Z').getUTCDay(); return w && w !== 6; });

// NYSE (nyse.com/trade/hours-calendars)
assert.deepEqual(holidays('US', 2026), ['2026-01-01', '2026-01-19', '2026-02-16', '2026-04-03', '2026-05-25', '2026-06-19', '2026-07-03', '2026-09-07', '2026-11-26', '2026-12-25']);
assert.deepEqual(holidays('US', 2027), ['2027-01-01', '2027-01-18', '2027-02-15', '2027-03-26', '2027-05-31', '2027-06-18', '2027-07-05', '2027-09-06', '2027-11-25', '2027-12-24']);
assert.deepEqual(holidays('US', 2028), ['2028-01-17', '2028-02-21', '2028-04-14', '2028-05-29', '2028-06-19', '2028-07-04', '2028-09-04', '2028-11-23', '2028-12-25']);
assert.deepEqual(earlyCloses('US', 2026), ['2026-11-27', '2026-12-24']);
assert.deepEqual(earlyCloses('US', 2027), ['2027-11-26']);
assert.deepEqual(earlyCloses('US', 2028), ['2028-07-03', '2028-11-24']);
// Prague (pse.cz), Xetra, SIX
assert.deepEqual(weekday(holidays('CZ', 2026)), ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-05-08', '2026-07-06', '2026-09-28', '2026-10-28', '2026-11-17', '2026-12-24', '2026-12-25', '2026-12-31']);
assert.deepEqual(weekday(holidays('DE', 2026)), ['2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-12-24', '2026-12-25', '2026-12-31']);
assert.deepEqual(weekday(holidays('CH', 2027)), ['2027-01-01', '2027-03-26', '2027-03-29', '2027-05-06', '2027-05-17', '2027-12-24', '2027-12-31']);
// London: Boxing Day on a Saturday moves to Monday
assert.ok(holidays('GB', 2026).includes('2026-12-28'));
assert.deepEqual(earlyCloses('DE', 2026), ['2026-12-30']); assert.deepEqual(earlyCloses('DE', 2028), ['2028-12-29']);
assert.deepEqual(earlyCloses('GB', 2026), ['2026-12-24', '2026-12-31']);

// status
const at = (s, codes) => marketStatus(new Date(s), codes);
assert.equal(at('2026-12-22T15:00:00Z', ['US']).open, true);
assert.equal(at('2026-12-24T17:59:00Z', ['US']).open, true, 'Christmas Eve: until 13:00 New York');
assert.equal(at('2026-12-24T18:01:00Z', ['US']).open, false);
const xmas = at('2026-12-25T15:00:00Z', ['US']);
assert.equal(xmas.open, false); assert.equal(xmas.holiday, true);
assert.equal(new Date(xmas.opensAt).toISOString(), '2026-12-28T14:30:00.000Z', 'next session after Christmas and the weekend');
assert.equal(new Date(at('2026-12-24T10:00:00Z', ['CZ']).opensAt).toISOString(), '2026-12-28T08:00:00.000Z');
const sat = at('2026-09-26T12:00:00Z', ['US']);
assert.equal(sat.holiday, false, 'a weekend is not a holiday');
assert.equal(at('2026-09-22T16:00:00Z').open, true);
assert.equal(at('2026-07-03T15:00:00Z', ['US', 'DE']).open, true, 'one market on holiday, the other open');
console.log('MARKET TESTS PASSED');
