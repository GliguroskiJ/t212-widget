'use strict';
// Screenshots of the built UI with made-up data (npm run build:ui first; needs Playwright: npm i -g playwright).
//   node scripts/preview/shoot.js <folder> 'name|page|width|height|settings JSON|script to run first' …
// page: a route of the app window (overview, holdings, analysis/exposure, settings/look…), widget?… or update
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const ROOT = path.join(__dirname, '../..');
const PAGES = ['overview', 'holdings', 'analysis', 'activity', 'pies', 'calendar', 'news', 'heatmap', 'tax'];
const [, , out = 'shots', ...args] = process.argv;
const jobs = args.length ? args : PAGES.map(p => `${p}|${p}|1280|820`);

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const mock = fs.readFileSync(path.join(__dirname, 'mock.js'), 'utf8'), data = require('./data')();
  const b = await chromium.launch();
  let bad = 0;
  const shot = async job => {
    const [name, page, w, h, set, act] = job.split('|');
    const { __cfg = {}, ...settings } = set ? JSON.parse(set) : {};
    const own = /^(widget|update)/.exec(page);
    const pg = await b.newPage({ viewport: { width: +(w || 1280), height: +(h || 820) }, deviceScaleFactor: +(process.env.DPR || 2) });
    const say = (k, m) => { bad++; console.log(`${name}: ${k} ${String(m).slice(0, 300)}`); };
    pg.on('pageerror', e => say('error', e.stack));
    pg.on('console', m => { if (m.type() === 'error') say('console', m.text()); });
    await pg.addInitScript('window.__MOCK=' + JSON.stringify({ route: own ? '' : page, settings, data, ...__cfg }) + ';' + mock);
    await pg.goto('file://' + path.join(ROOT, 'app', own ? `${own[0]}.html${page.slice(own[0].length)}` : 'app.html'));
    if (own) await pg.addStyleTag({ content: ':root:root{background:linear-gradient(150deg,#39404d,#1b1e26)!important}' });
    await pg.waitForTimeout(+(process.env.WAIT || 2400));
    if (act) { await pg.evaluate(act); await pg.waitForTimeout(900); }
    await pg.screenshot({ path: path.join(out, name + '.png') });
    await pg.close();
  };
  // four pages at a time
  const todo = jobs.slice();
  await Promise.all(Array.from({ length: 4 }, async () => { while (todo.length) await shot(todo.shift()); }));
  await b.close();
  if (bad) process.exitCode = 1;
})();
