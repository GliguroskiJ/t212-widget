// Geometry of the app mark: the chart of the overview in small, a line that runs in from the left edge to a glowing
// "now" point, with the dot pattern under it. Used by the start screen (src/ui.jsx) and the icons (scripts/make-icon.js).
// Everything in a 24×24 box. `full` from 96 px up, `mid` 40–64 px and inside the app, `small` for 16–32 px (no pattern).
const LEVELS = {
  full: { pts: [[-1, 17], [4.4, 12], [7.4, 14.6], [12, 9], [14.4, 11.6], [18.2, 6.6]], width: 1.3, now: 1.5, halo: 2.9, grid: 1.3, dot: .46 },
  mid: { pts: [[-1, 17], [5.6, 10.8], [9.9, 14.2], [18, 6.8]], width: 1.9, now: 2, halo: 3.6, grid: 2.1, dot: .66 },
  small: { pts: [[-1, 17.6], [7.6, 10], [12.2, 14.2], [18, 7]], width: 2.7, now: 2.7, halo: 0, grid: 0, dot: 0 }
};

const linePathOf = pts => pts.map((p, i) => (i ? 'L' : 'M') + p[0] + ' ' + p[1]).join(' ');

// y of the line at x
function yAt(pts, x) {
  for (let i = 1; i < pts.length; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
    if (x <= x1) return y0 + (y1 - y0) * (x - x0) / (x1 - x0);
  }
  return Infinity;
}

// the pattern under the line: offset rows, the dots get smaller and fainter towards the bottom
function dotsOf(level) {
  const { pts, grid: g, dot, width, now, halo } = LEVELS[level], out = [];
  if (!g) return out;
  const [ex, ey] = pts[pts.length - 1];
  for (let r = 0, y = ey; y < 24.5; r++, y += g * .866) {
    for (let x = ex - (r % 2 ? g / 2 : 0); x > -dot; x -= g) {
      if (y - yAt(pts, x) < width / 2 + dot + .5 || Math.hypot(x - ex, y - ey) < Math.max(now, halo) + dot) continue;
      const f = Math.max(0, 1 - (y - ey) / 17);
      out.push({ x: +x.toFixed(2), y: +y.toFixed(2), r: +(dot * (.4 + .6 * f)).toFixed(3), o: +(.22 + .7 * f).toFixed(2) });
    }
  }
  return out;
}

module.exports = { LEVELS, linePathOf, dotsOf };
