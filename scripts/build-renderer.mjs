import * as esbuild from 'esbuild';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
// fileURLToPath, not URL.pathname: on Windows the pathname is "/D:/…" and resolves to an invalid "\D:\…"
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const out = path.join(root, 'app');
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
fs.mkdirSync(path.join(out, 'phosphor'), { recursive: true });
for (const f of fs.readdirSync(path.join(root, 'static'))) fs.copyFileSync(path.join(root, 'static', f), path.join(out, f));
const fontDir = path.join(root, 'node_modules/@fontsource-variable/hanken-grotesk/files');
fs.rmSync(path.join(out, 'fonts'), { recursive: true, force: true });
fs.mkdirSync(path.join(out, 'fonts'), { recursive: true });
for (const s of ['latin', 'latin-ext']) fs.copyFileSync(path.join(fontDir, `hanken-grotesk-${s}-wght-normal.woff2`), path.join(out, 'fonts', `hanken-${s}.woff2`));
const ph = path.join(root, 'node_modules/@phosphor-icons/web/src/regular');
for (const f of ['style.css', 'Phosphor.woff2', 'Phosphor.woff', 'Phosphor.ttf']) fs.copyFileSync(path.join(ph, f), path.join(out, 'phosphor', f));
// filled weight (a few icons, e.g. the watchlist star)
const phf = path.join(root, 'node_modules/@phosphor-icons/web/src/fill');
fs.mkdirSync(path.join(out, 'phosphor-fill'), { recursive: true });
for (const f of ['style.css', 'Phosphor-Fill.woff2', 'Phosphor-Fill.woff', 'Phosphor-Fill.ttf']) fs.copyFileSync(path.join(phf, f), path.join(out, 'phosphor-fill', f));
await esbuild.build({
  entryPoints: { widget: path.join(root, 'src/widget.jsx'), app: path.join(root, 'src/app.jsx'), update: path.join(root, 'src/update.jsx') },
  bundle: true, minify: true, outdir: out, format: 'iife', target: 'chrome120',
  jsx: 'automatic', jsxImportSource: 'preact', logLevel: 'info'
});
