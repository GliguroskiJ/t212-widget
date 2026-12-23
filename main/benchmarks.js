'use strict';
// Indices the portfolio can be compared with. Each one is an accumulating UCITS ETF on Xetra, so dividends
// are inside the price and the comparison is fair (a plain index leaves them out).
const BENCHMARKS = {
  world: { name: 'MSCI World', sym: 'EUNL.DE', cur: 'EUR' },
  all: { name: 'FTSE All-World', sym: 'VWCE.DE', cur: 'EUR' },
  sp500: { name: 'S&P 500', sym: 'SXR8.DE', cur: 'EUR' },
  ndx: { name: 'Nasdaq-100', sym: 'SXRV.DE', cur: 'EUR' },
  stoxx: { name: 'EURO STOXX 50', sym: 'SXRT.DE', cur: 'EUR' }
};
module.exports = { BENCHMARKS };
