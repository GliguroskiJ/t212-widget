// The performance chart as a picture to share: percentages only, no amounts.
import { ditheredBg, moodOf, UP, DOWN } from './shared.js';

const W = 1200, H = 675, PAD = 64;
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src; });

// mine / index: [[t, %]]
export async function performancePicture({ settings, mine, index, name, big, small, note, from, to }) {
  const cv = document.createElement('canvas');
  cv.width = W * 2; cv.height = H * 2;
  const g = cv.getContext('2d');
  g.scale(2, 2);
  const total = mine[mine.length - 1][1], color = total >= 0 ? UP : DOWN, ink = css('--color-neutral-100'), dim = css('--color-neutral-400');
  g.drawImage(await load(ditheredBg(settings.theme, settings.accent, settings.tint || 0, W, H, 0, .45, { noRim: true, mood: moodOf(total) })), 0, 0, W, H);
  const font = (w, s) => { g.font = `${w} ${s}px "Hanken Grotesk", system-ui, sans-serif`; };
  const text = (s, x, y, c, align = 'left') => { g.fillStyle = c; g.textAlign = align; g.fillText(s, x, y); };
  font(560, 104); g.letterSpacing = '-3px'; text(big, PAD - 4, 146, ink); g.letterSpacing = '0px';
  font(550, 25); text(small, PAD, 192, dim);
  if (note) { font(600, 25); text(note, W - PAD, 192, color, 'right'); }

  const top = 240, bottom = H - 96, all = mine.concat(index || []).map(p => p[1]), lo = Math.min(...all), hi = Math.max(...all), span = hi - lo || 1;
  const xy = l => l.map((p, i) => [PAD + i / (l.length - 1) * (W - 2 * PAD), bottom - (p[1] - lo) / span * (bottom - top)]);
  const line = pts => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); };
  const P = xy(mine);
  // the dots under the line, thinning out downwards
  g.fillStyle = color;
  for (let x = PAD, k = 0; x <= W - PAD; x += 9, k++) {
    const y0 = P[Math.round((x - PAD) / (W - 2 * PAD) * (P.length - 1))][1];
    for (let y = Math.ceil(y0 / 9) * 9 + 9, j = y / 9; y < bottom + 6; y += 9, j++) {
      const a = 1 - (y - y0) / (bottom - top + 40);
      if (((k * 5 + j * 3) % 8) / 8 < a) { g.globalAlpha = .12 + a * .4; g.beginPath(); g.arc(x, y, 1.6, 0, 7); g.fill(); }
    }
  }
  g.globalAlpha = 1; g.lineJoin = g.lineCap = 'round';
  if (index) { g.strokeStyle = dim; g.lineWidth = 2.5; g.setLineDash([3, 9]); line(xy(index)); g.stroke(); g.setLineDash([]); }
  g.strokeStyle = color; g.lineWidth = 4; line(P); g.stroke();
  const e = P[P.length - 1];
  g.fillStyle = color; g.beginPath(); g.arc(e[0], e[1], 8, 0, 7); g.fill();
  font(500, 20); text(from, PAD, H - 44, dim); text(to, W - PAD, H - 44, dim, 'right');
  if (index) text('┄ ' + name, W / 2, H - 44, dim, 'center');
  return cv.toDataURL('image/png');
}
