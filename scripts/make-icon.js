'use strict';
// Draws every app icon from one mark (geometry in src/mark.js, colours of the Studio theme on a good day).
//   build/icon-1024.png                     macOS (Apple grid: 824 px tile with a shadow in a 1024 canvas)
//   build/icon.png, build/icon.ico          Windows exe and installer
//   static/icon.ico, static/icon-32.png     windows and the tray
//   static/trayTemplate(@2x).png            macOS menu bar template (black silhouette)
//   static/mark.svg                         the tile inside the app (Tile in src/ui.jsx)
// Run: node scripts/make-icon.js   (needs Playwright like scripts/preview/shoot.js: npm i -g playwright)
const fs = require('fs'), path = require('path');
const { chromium } = require('playwright');
const { LEVELS, linePathOf, dotsOf } = require('../src/mark');
const ROOT = path.join(__dirname, '..');
const UP = '#4cd39b';
const levelOf = px => (px <= 32 ? 'small' : px <= 64 ? 'mid' : 'full');

// the coloured tile; pad = empty margin around it as a fraction of the size
function tileSvg(size, { level = levelOf(size), pad = 0, shadow = false } = {}) {
  const L = LEVELS[level], line = linePathOf(L.pts), [ex, ey] = L.pts[L.pts.length - 1], small = level === 'small';
  const box = 24 / (1 - 2 * pad), o = -box * pad, R = 5.4, rim = Math.max(.14, 24 / size * .75);
  const dots = dotsOf(level).map(d => `<circle cx="${d.x}" cy="${d.y}" r="${d.r}" opacity="${d.o}"/>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="${o} ${o} ${box} ${box}">
<defs>
<linearGradient id="bg" x1=".3" y1="0" x2=".6" y2="1"><stop stop-color="#22362e"/><stop offset="1" stop-color="#121518"/></linearGradient>
<radialGradient id="mood" cx=".8" cy="-.05" r="1"><stop stop-color="${UP}" stop-opacity="${small ? .5 : .42}"/><stop offset="1" stop-color="${UP}" stop-opacity="0"/></radialGradient>
<linearGradient id="area" gradientUnits="userSpaceOnUse" x1="0" y1="${ey}" x2="0" y2="24"><stop stop-color="${UP}" stop-opacity="${{ small: .34, mid: .12, full: 0 }[level]}"/><stop offset="1" stop-color="${UP}" stop-opacity="${small ? .06 : 0}"/></linearGradient>
<linearGradient id="rim" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".34"/><stop offset=".45" stop-color="#fff" stop-opacity=".14"/><stop offset="1" stop-color="#fff" stop-opacity=".12"/></linearGradient>
<clipPath id="tile"><rect width="24" height="24" rx="${R}"/></clipPath>
<filter id="sh" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation=".55"/></filter>
</defs>
${shadow ? `<rect y=".35" width="24" height="24" rx="${R}" opacity=".35" filter="url(#sh)"/>` : ''}
<g clip-path="url(#tile)">
<rect width="24" height="24" fill="url(#bg)"/><rect width="24" height="24" fill="url(#mood)"/>
<path d="${line} V24 H-1Z" fill="url(#area)"/>
<g fill="${UP}">${dots}</g>
<path d="${line}" fill="none" stroke="${UP}" stroke-width="${L.width}" stroke-linecap="round" stroke-linejoin="round"/>
${L.halo ? `<circle cx="${ex}" cy="${ey}" r="${L.halo}" fill="${UP}" opacity=".3"/>` : ''}
<circle cx="${ex}" cy="${ey}" r="${L.now}" fill="#eafff5"/>
</g>
<rect x="${rim / 2}" y="${rim / 2}" width="${24 - rim}" height="${24 - rim}" rx="${R - rim / 2}" fill="none" stroke="url(#rim)" stroke-width="${rim}"/>
</svg>`;
}

// the menu bar silhouette: no tile, so the line starts inside the box
function traySvg(size) {
  const pts = [[3, 17.4], [8.4, 11], [12.6, 14.8], [19, 7]], line = linePathOf(pts);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="1 1.5 21.5 21.5">
<path d="${line} V21 H3Z" opacity=".3" stroke="#000" stroke-width="1" stroke-linejoin="round"/>
<path d="${line}" fill="none" stroke="#000" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round"/><circle cx="19" cy="7" r="2.7"/></svg>`;
}

// .ico with PNG images inside (Windows Vista and newer)
function ico(images) {
  const head = Buffer.alloc(6 + 16 * images.length);
  head.writeUInt16LE(1, 2); head.writeUInt16LE(images.length, 4);
  let at = head.length;
  images.forEach(({ size, png }, i) => {
    const e = 6 + 16 * i;
    head[e] = head[e + 1] = size % 256;       // 0 = 256
    head.writeUInt16LE(1, e + 4); head.writeUInt16LE(32, e + 6);
    head.writeUInt32LE(png.length, e + 8); head.writeUInt32LE(at, e + 12);
    at += png.length;
  });
  return Buffer.concat([head, ...images.map(i => i.png)]);
}

(async () => {
  const b = await chromium.launch(), pg = await b.newPage();
  const png = async (svg, size) => {
    await pg.setViewportSize({ width: size, height: size });
    await pg.setContent(`<body style="margin:0"><style>svg{display:block}</style>${svg}</body>`);
    return pg.screenshot({ omitBackground: true });
  };
  const save = (f, data) => fs.writeFileSync(path.join(ROOT, f), data);
  const images = [];
  for (const size of [16, 20, 24, 32, 40, 48, 64, 96, 128, 256]) images.push({ size, png: await png(tileSvg(size), size) });
  const of = size => images.find(i => i.size === size).png;
  save('build/icon-1024.png', await png(tileSvg(1024, { pad: 100 / 1024, shadow: true }), 1024));
  save('build/icon.png', of(256));
  save('static/icon-32.png', of(32));
  save('build/icon.ico', ico(images));
  save('static/icon.ico', ico(images));
  save('static/trayTemplate.png', await png(traySvg(18), 18));
  save('static/trayTemplate@2x.png', await png(traySvg(36), 36));
  save('static/mark.svg', tileSvg(34, { level: 'mid' }) + '\n');
  await b.close();
  console.log('icons written');
})();
