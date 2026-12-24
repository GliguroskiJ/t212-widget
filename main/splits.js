'use strict';
// Stock splits. Trading 212's history lists the trades as they happened (1 share bought before a 10:1
// split stays "1 share"), while the position today and Yahoo's prices are in today's shares. Trades older
// than a split are converted to today's shares: quantity × ratio, price ÷ ratio, the money stays the same.
// Whether a history needs that at all is decided by the count: the version that adds up to the shares held now wins.

const factor = (splits, t) => splits.reduce((a, [ts, r]) => (ts > t ? a * r : a), 1);

/**
 * @param {Array}  fills   [{ time, side, qty, price, … }] of one instrument
 * @param {Array}  splits  [[time, ratio]]
 * @param {number} held    shares held now
 * @returns the same rows, converted when that explains the shares held better
 */
function adjust(fills, splits, held) {
  if (!splits || !splits.length || !fills.length) return fills;
  const conv = fills.map(f => { const k = factor(splits, f.time); return k === 1 ? f : { ...f, qty: f.qty * k, price: f.price == null ? f.price : f.price / k }; });
  const sum = l => l.reduce((a, f) => a + (f.side === 'SELL' ? -f.qty : f.qty), 0);
  return Math.abs(sum(conv) - (held || 0)) < Math.abs(sum(fills) - (held || 0)) ? conv : fills;
}

// whole order history: byTicker = { ticker: [[time, ratio]] }, held = { ticker: qty }
function adjustOrders(orders, byTicker, held) {
  const need = Object.keys(byTicker || {}).filter(k => byTicker[k] && byTicker[k].length);
  if (!need.length) return orders;
  const map = new Map();
  for (const tk of need) {
    const mine = orders.filter(o => o.ticker === tk && o.fillType === 'TRADE' && o.qty > 0 && o.time);
    adjust(mine, byTicker[tk], held[tk]).forEach((o, i) => { if (o !== mine[i]) map.set(mine[i], o); });
  }
  return map.size ? orders.map(o => map.get(o) || o) : orders;
}

module.exports = { adjust, adjustOrders };
