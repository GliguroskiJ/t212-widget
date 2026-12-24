// Settings: only known keys with usable values are kept, a damaged file is set aside, the look moves to the new default once.
const fs = require('fs'), os = require('os'), path = require('path'), assert = require('assert');
const { Store, DEFAULTS, clean } = require('../main/store');
const dir = () => fs.mkdtempSync(path.join(os.tmpdir(), 't212-store-'));
const at = saved => { const d = dir(); if (saved != null) fs.writeFileSync(path.join(d, 'settings.json'), typeof saved === 'string' ? saved : JSON.stringify(saved)); return [new Store(d, null), d]; };

assert.deepEqual(clean({ nonsense: 1, __proto__: { env: 'x' }, env: 'evil', size: 'large', refreshSeconds: 0, opacity: 9, accent: 'red', privacy: 'yes' }), { size: 'large', refreshSeconds: 10, opacity: 1 });
assert.deepEqual(clean({ targets: { A: 40, B: -1, C: 'x', D: 101, E: '12.5' } }).targets, { A: 40, E: 12.5 });
assert.deepEqual(clean({ notes: { A: { text: ' ', remind: null }, B: { text: 'x'.repeat(5000), remind: 5, extra: 1 } } }).notes, { B: { text: 'x'.repeat(4000), at: null, remind: 5, sym: '', name: '' } });
assert.deepEqual(clean({ widgetPos: { x: 1, y: NaN } }), {}); assert.deepEqual(clean({ widgetPos: null }), { widgetPos: null });
for (const [k, v] of Object.entries(clean(DEFAULTS))) assert.deepEqual(v, DEFAULTS[k], k + ' default passes its own check');
assert.equal(Object.keys(clean(DEFAULTS)).length, Object.keys(DEFAULTS).length);

let [s, d] = at('{"size": "lar');
assert.equal(s.get('size'), DEFAULTS.size); assert.ok(fs.existsSync(path.join(d, 'settings.json.damaged')), 'damaged file kept');
assert.equal(at({ theme: 'acrylic', size: 'rail' })[0].get('theme'), 'studio'); assert.equal(at({ theme: 'acrylic', uiRev: 2 })[0].get('theme'), 'acrylic', 'picked again → stays');
assert.equal(at({ theme: 'carbon' })[0].get('theme'), 'carbon'); assert.equal(at({ theme: 'oled' })[0].get('bgColor'), '#000000');
[s, d] = at(null); s.set({ size: 'small', theme: 'daylight' });
assert.equal(new Store(d, null).get('theme'), 'daylight'); assert.equal(new Store(d, null).get('size'), 'small');
// no encryption → the key is never written
assert.ok(!fs.existsSync(path.join(d, 'credentials.bin')));
console.log('OK store');
