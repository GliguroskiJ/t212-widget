'use strict';
// Exchange-hours model driven by the user's holdings: opening hours, exchange holidays and shortened days.
// Shared by the main process (polling cadence) and the widget (live "Opens in" countdown).
// Holidays are computed by rule (Easter, "third Monday", weekend shifts), so the table never expires;
// one-off closures (a state funeral, a storm) can't be known in advance.
const EXCHANGES = {
  US: { name: 'NYSE', tz: 'America/New_York', open: 570, close: 960, cal: 'US' },
  GB: { name: 'LSE', tz: 'Europe/London', open: 480, close: 990, cal: 'GB' },
  DE: { name: 'Xetra', tz: 'Europe/Berlin', open: 540, close: 1050, cal: 'DE' },
  FR: { name: 'Euronext', tz: 'Europe/Paris', open: 540, close: 1050, cal: 'EURONEXT' },
  NL: { name: 'Euronext', tz: 'Europe/Amsterdam', open: 540, close: 1050, cal: 'EURONEXT' },
  BE: { name: 'Euronext', tz: 'Europe/Brussels', open: 540, close: 1050, cal: 'EURONEXT' },
  PT: { name: 'Euronext', tz: 'Europe/Lisbon', open: 480, close: 990, cal: 'EURONEXT' },
  IE: { name: 'Euronext', tz: 'Europe/Dublin', open: 480, close: 990, cal: 'EURONEXT' },
  IT: { name: 'Borsa Italiana', tz: 'Europe/Rome', open: 540, close: 1050, cal: 'EURONEXT' },
  ES: { name: 'BME', tz: 'Europe/Madrid', open: 540, close: 1050, cal: 'EURONEXT' },
  CH: { name: 'SIX', tz: 'Europe/Zurich', open: 540, close: 1050, cal: 'CH' },
  AT: { name: 'Wiener Börse', tz: 'Europe/Vienna', open: 540, close: 1050, cal: 'AT' },
  CZ: { name: 'PSE', tz: 'Europe/Prague', open: 540, close: 980, cal: 'CZ' },
  CA: { name: 'TSX', tz: 'America/Toronto', open: 570, close: 960, cal: 'CA' }
};
const DEFAULT_CODES = ['DE', 'US'];

// ── holidays ─────────────────────────────────────────────────
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));
const key = d => d.toISOString().slice(0, 10);
const plus = (d, n) => new Date(d.getTime() + n * 86400e3);
function easter(y) {                                       // Gregorian computus (Easter Sunday)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
  const g = Math.floor((8 * b + 13) / 25), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 19 * l) / 433);
  const mo = Math.floor((h + l - 7 * m + 90) / 25);
  return utc(y, mo, (h + l - 7 * m + 33 * mo + 19) % 32);
}
// n-th weekday of a month (wd 0 = Sunday); n = -1 → the last one
function nth(y, m, wd, n) {
  if (n > 0) { const f = utc(y, m, 1); return plus(f, (wd - f.getUTCDay() + 7) % 7 + (n - 1) * 7); }
  const l = plus(utc(y, m + 1, 1), -1);
  return plus(l, -((l.getUTCDay() - wd + 7) % 7));
}
// US: Saturday → Friday before, Sunday → Monday after
const usShift = d => (d.getUTCDay() === 6 ? plus(d, -1) : d.getUTCDay() === 0 ? plus(d, 1) : d);
// UK / Canada: weekend → the next working day not taken yet
function subst(days) {
  const used = new Set();
  return days.map(d => { let x = d; while (x.getUTCDay() === 0 || x.getUTCDay() === 6 || used.has(key(x))) x = plus(x, 1); used.add(key(x)); return x; });
}

const lastWeekday = d => { while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d = plus(d, -1); return d; };

// → { closed: [Date], early: [[Date, closing minute]] } for one calendar year
const RULES = {
  US: y => {
    const ny = utc(y, 1, 1), e = easter(y);
    const closed = [
      ...(ny.getUTCDay() === 6 ? [] : [usShift(ny)]),       // New Year on a Saturday isn't made up for
      nth(y, 1, 1, 3), nth(y, 2, 1, 3), plus(e, -2), nth(y, 5, 1, -1), usShift(utc(y, 6, 19)), usShift(utc(y, 7, 4)),
      nth(y, 9, 1, 1), nth(y, 11, 4, 4), usShift(utc(y, 12, 25))];
    return { closed, early: [[plus(nth(y, 11, 4, 4), 1), 780], [utc(y, 12, 24), 780], [utc(y, 7, 3), 780]] };
  },
  GB: y => {
    const e = easter(y);
    return { closed: [...subst([utc(y, 1, 1)]), plus(e, -2), plus(e, 1), nth(y, 5, 1, 1), nth(y, 5, 1, -1), nth(y, 8, 1, -1), ...subst([utc(y, 12, 25), utc(y, 12, 26)])],
      early: [[utc(y, 12, 24), 750], [utc(y, 12, 31), 750]] };
  },
  DE: y => { const e = easter(y); return { closed: [utc(y, 1, 1), plus(e, -2), plus(e, 1), utc(y, 5, 1), utc(y, 12, 24), utc(y, 12, 25), utc(y, 12, 26), utc(y, 12, 31)], early: [[lastWeekday(utc(y, 12, 30)), 840]] }; },      // the year's last session ends at 14:00
  EURONEXT: y => { const e = easter(y); return { closed: [utc(y, 1, 1), plus(e, -2), plus(e, 1), utc(y, 5, 1), utc(y, 12, 25), utc(y, 12, 26)], early: [[utc(y, 12, 24), 845], [utc(y, 12, 31), 845]] }; },
  CH: y => { const e = easter(y); return { closed: [utc(y, 1, 1), utc(y, 1, 2), plus(e, -2), plus(e, 1), utc(y, 5, 1), plus(e, 39), plus(e, 50), utc(y, 8, 1), utc(y, 12, 24), utc(y, 12, 25), utc(y, 12, 26), utc(y, 12, 31)], early: [] }; },
  AT: y => { const e = easter(y); return { closed: [utc(y, 1, 1), plus(e, -2), plus(e, 1), utc(y, 5, 1), utc(y, 12, 24), utc(y, 12, 25), utc(y, 12, 26), utc(y, 12, 31)], early: [] }; },
  CZ: y => { const e = easter(y); return { closed: [utc(y, 1, 1), plus(e, -2), plus(e, 1), utc(y, 5, 1), utc(y, 5, 8), utc(y, 7, 5), utc(y, 7, 6), utc(y, 9, 28), utc(y, 10, 28), utc(y, 11, 17), utc(y, 12, 24), utc(y, 12, 25), utc(y, 12, 26), utc(y, 12, 31)], early: [] }; },
  CA: y => {
    const e = easter(y);
    const vic = utc(y, 5, 24);                               // Victoria Day: the Monday on or before 24 May
    return { closed: [...subst([utc(y, 1, 1)]), nth(y, 2, 1, 3), plus(e, -2), plus(vic, -((vic.getUTCDay() + 6) % 7)), ...subst([utc(y, 7, 1)]), nth(y, 8, 1, 1), nth(y, 9, 1, 1), nth(y, 10, 1, 2), ...subst([utc(y, 12, 25), utc(y, 12, 26)])],
      early: [[utc(y, 12, 24), 780]] };
  }
};
const calCache = {};
function calendarOf(cal, y) {
  const k = cal + y;
  if (!calCache[k]) {
    const r = RULES[cal](y);
    const closed = new Set(r.closed.map(key));
    calCache[k] = { closed, early: Object.fromEntries(r.early.map(([d, m]) => [key(d), m]).filter(([d]) => !closed.has(d))) };
  }
  return calCache[k];
}
// closing minute on that exchange-local date, or null when it doesn't trade at all
function closeOn(ex, date, wd) {
  if (wd === 'Sat' || wd === 'Sun') return null;
  const c = calendarOf(ex.cal, Number(date.slice(0, 4)));
  if (c.closed.has(date)) return null;
  return c.early[date] ?? ex.close;
}

const fmts = {};
function parts(tz, d) {
  if (!fmts[tz]) {
    fmts[tz] = new Intl.DateTimeFormat('en-US', { timeZone: tz, weekday: 'short', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  }
  const o = {};
  for (const p of fmts[tz].formatToParts(d)) o[p.type] = p.value;
  return { wd: o.weekday, date: `${o.year}-${o.month}-${o.day}`, min: (+o.hour % 24) * 60 + +o.minute };
}
function isOpen(ex, d) {
  const p = parts(ex.tz, d);
  const close = closeOn(ex, p.date, p.wd);
  return close != null && p.min >= ex.open && p.min < close;
}

function exchangesFor(codes) {
  const list = [];
  const seen = new Set();
  for (const c of (codes && codes.length ? codes : DEFAULT_CODES)) {
    const ex = EXCHANGES[c];
    if (ex && !seen.has(ex.name + ex.tz)) { seen.add(ex.name + ex.tz); list.push(ex); }
  }
  return list.length ? list : DEFAULT_CODES.map(c => EXCHANGES[c]);
}

// next opening instant: coarse 15-min walk, then refine to the minute (Christmas + a weekend can be 5+ days)
function nextOpen(exs, now) {
  const any = d => exs.some(ex => isOpen(ex, d));
  const t0 = Math.ceil(now / 60000) * 60000;
  for (let t = t0; t < t0 + 9 * 86400e3; t += 15 * 60000) {
    if (any(new Date(t))) {
      for (let u = Math.max(t0, t - 15 * 60000); u <= t; u += 60000) if (any(new Date(u))) return u;
      return t;
    }
  }
  return null;
}

const cache = { key: '', opensAt: 0, at: 0 };
function fmtIn(ms) {
  const mins = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(mins / 60), m = mins % 60;
  if (h >= 24) return `${Math.floor(h / 24)}d ${h % 24}h`;
  return h ? `${h}h ${m}m` : `${m}m`;
}

function marketStatus(now = new Date(), codes) {
  const t = now instanceof Date ? now.getTime() : Number(now);
  const exs = exchangesFor(codes);
  const names = [...new Set(exs.map(e => e.name))].join(', ');
  const openList = exs.filter(ex => isOpen(ex, new Date(t)));
  if (openList.length) return { open: true, names, openNames: [...new Set(openList.map(e => e.name))].join(', '), opensIn: null, opensAt: null, holiday: false };
  const k = exs.map(e => e.name + e.tz).join('|');
  if (cache.key !== k || !cache.opensAt || cache.opensAt <= t || t < cache.at) {
    cache.key = k; cache.at = t;
    cache.opensAt = nextOpen(exs, t);
  }
  // a weekday on which none of the exchanges trades
  const holiday = exs.every(ex => { const p = parts(ex.tz, new Date(t)); return p.wd !== 'Sat' && p.wd !== 'Sun' && closeOn(ex, p.date, p.wd) == null; });
  return { open: false, names, opensAt: cache.opensAt, opensIn: cache.opensAt ? fmtIn(cache.opensAt - t) : null, holiday };
}

// holidays of an exchange in a year: ['2026-01-01', …]
const holidays = (code, y) => [...calendarOf(EXCHANGES[code].cal, y).closed].sort();
const earlyCloses = (code, y) => { const e = calendarOf(EXCHANGES[code].cal, y).early; return Object.keys(e).filter(d => { const wd = new Date(d + 'T12:00:00Z').getUTCDay(); return wd && wd !== 6; }).sort(); };

module.exports = { marketStatus, fmtIn, EXCHANGES, holidays, earlyCloses };
