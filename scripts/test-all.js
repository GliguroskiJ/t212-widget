'use strict';
// Runs every scripts/test-*.js, a few at a time; prints the output of those that fail. npm test -- poller notify = only these.
const fs = require('fs'), path = require('path'), os = require('os'), { spawn } = require('child_process');
const only = process.argv.slice(2);
const todo = fs.readdirSync(__dirname).filter(f => /^test-.*\.js$/.test(f) && f !== 'test-all.js' && (!only.length || only.some(o => f.includes(o)))).sort();
const total = todo.length, failed = [];
const run = f => new Promise(done => {
  const t0 = Date.now(), p = spawn(process.execPath, [path.join(__dirname, f)], { cwd: path.join(__dirname, '..') });
  let out = '';
  p.stdout.on('data', d => { out += d; }); p.stderr.on('data', d => { out += d; });
  const timer = setTimeout(() => { out += '\n(stopped after 3 minutes)'; p.kill('SIGKILL'); }, 180e3);
  p.on('close', code => {
    clearTimeout(timer);
    if (code !== 0) { failed.push(f); console.log(`✗ ${f}\n${out}`); } else console.log(`✓ ${f} ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    done();
  });
});
(async () => {
  await Promise.all(Array.from({ length: Math.min(4, Math.max(2, os.cpus().length)) }, async () => { while (todo.length) await run(todo.shift()); }));
  console.log(failed.length ? `\n${failed.length} of ${total} failed: ${failed.join(', ')}` : `\nAll ${total} test files passed`);
  process.exitCode = failed.length || !total ? 1 : 0;
})();
