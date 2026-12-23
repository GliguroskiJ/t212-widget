'use strict';
// One small layer over fetch: every request gets a time limit. Without it a connection that never
// answers (sleeping laptop, captive Wi-Fi, a stuck proxy) would leave the widget waiting forever.
//   timedFetch(fetchImpl, ms) → a fetch with the same signature; { timeout: ms } overrides per call
const TIMEOUT = 25e3;

class TimeoutError extends Error {
  constructor(ms) { super(`no answer within ${Math.round(ms / 1000)} s`); this.name = 'TimeoutError'; }
}

function timedFetch(fetchImpl, ms = TIMEOUT) {
  if (fetchImpl && fetchImpl.timed) return fetchImpl;      // already wrapped
  const f = async (url, opts = {}) => {
    const { timeout, ...rest } = opts;
    const limit = timeout || ms;
    const ctl = new AbortController();
    let t;
    // the race also covers a fetch implementation that ignores the signal
    const late = new Promise((_, rej) => { t = setTimeout(() => { rej(new TimeoutError(limit)); ctl.abort(); }, limit); });
    if (t && t.unref) t.unref();
    try {
      const res = await Promise.race([fetchImpl(url, { ...rest, signal: ctl.signal }), late]);
      // the body has to arrive in time too
      return guardBody(res, limit, ctl);
    } finally { clearTimeout(t); }
  };
  f.timed = true;
  return f;
}

function guardBody(res, limit, ctl) {
  if (!res || typeof res !== 'object') return res;
  for (const m of ['json', 'text', 'arrayBuffer']) {
    const orig = res[m];
    if (typeof orig !== 'function') continue;
    const wrapped = async () => {
      let t;
      const late = new Promise((_, rej) => { t = setTimeout(() => { rej(new TimeoutError(limit)); ctl.abort(); }, limit); });
      try { return await Promise.race([orig.call(res), late]); } finally { clearTimeout(t); }
    };
    try { Object.defineProperty(res, m, { value: wrapped, configurable: true, writable: true }); } catch {}
  }
  return res;
}

// run fn over the items, at most n at a time; results keep the order
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  const work = async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k); } };
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, work));
  return out;
}

module.exports = { timedFetch, pool, TimeoutError, TIMEOUT };
