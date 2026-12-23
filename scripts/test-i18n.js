'use strict';
// Every text the windows show has a Czech version, and the {placeholders} survive the translation.
const fs = require('fs'), path = require('path'), vm = require('vm'), assert = require('assert');
const SRC = path.join(__dirname, '../src');
const files = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e => (e.isDirectory() ? files(path.join(d, e.name)) : /\.jsx?$/.test(e.name) ? [path.join(d, e.name)] : []));
const dict = fs.readFileSync(path.join(SRC, 'i18n.js'), 'utf8');
const from = dict.indexOf('{', dict.indexOf('const CS')), CS = vm.runInNewContext('(' + dict.slice(from, dict.indexOf('\n};', from) + 2) + ')');
const lit = s => vm.runInNewContext(s);
const used = new Map();
for (const f of files(SRC)) {
  if (f.endsWith('i18n.js')) continue;
  const s = fs.readFileSync(f, 'utf8');
  // t('…') and both branches of t(x ? '…' : '…')
  for (const m of s.matchAll(/\bt\((?:[^'()]*\? )?('(?:[^'\\]|\\.)*')(?: : ('(?:[^'\\]|\\.)*'))?/g)) for (const q of [m[1], m[2]]) if (q) used.set(lit(q), path.relative(SRC, f));
}
const same = new Set(['Live', 'Portfolio', 'Widget', 'Data', 'API', 'P/E', 'EPS', 'Windows', 'OK', 'ETF', 'ISIN', 'Demo']);
const missing = [...used].filter(([k]) => !(k in CS) && !same.has(k) && /[a-z]{2}/i.test(k));
const vars = s => (String(s).match(/\{\w+\}/g) || []).sort().filter((x, i, a) => a.indexOf(x) === i).join();
const broken = Object.entries(CS).filter(([k, v]) => vars(k) !== vars(v));
if (process.argv.includes('--list')) { for (const [k, f] of missing) console.log(f + '\t' + JSON.stringify(k)); for (const [k, v] of broken) console.log('VARS\t' + k + '\t' + v); process.exit(); }
assert.deepStrictEqual(missing.map(([k, f]) => `${f}: ${k}`), [], 'texts without a Czech version');
assert.deepStrictEqual(broken.map(([k]) => k), [], 'placeholders differ');
console.log(`OK i18n: ${used.size} texts, ${Object.keys(CS).length} translations`);
