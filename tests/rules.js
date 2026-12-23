/* Checks the yearly rollover and the crystal advice.  Run from the repo root:  node tests/rules.js */
const fs = require('fs'), vm = require('vm'), path = require('path'), assert = require('assert');
const root = path.join(__dirname, '..');
const files = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/<script src="([^"]+)"/g)].map(m => m[1]);
function load(nowIso) {
  const els = {}, mk = id => ({ id, value: { bdate: '1986-03-15', btime: '10:00', bgender: 'f', bplace: 'khh' }[id] || '', innerHTML: '', hidden: true, setAttribute() {}, addEventListener() {}, matchMedia: () => ({ matches: false }), scrollTo() {}, querySelector: () => null, replaceChildren() {}, querySelectorAll: () => [] });
  const ctx = { console, setTimeout, navigator: {}, location: { hash: '' }, addEventListener() {}, localStorage: { getItem: () => null, setItem() {} },
    document: { documentElement: {}, getElementById: id => els[id] || (els[id] = mk(id)), querySelectorAll: () => [], addEventListener() {} } };
  ctx.window = ctx; vm.createContext(ctx);
  vm.runInContext(`{ const R = Date, at = new R('${nowIso}').getTime(); Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(at); } static now() { return at; } }; }`, ctx);
  files.forEach(f => vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f }));
  return code => vm.runInContext(code, ctx);
}

// Year changes on 立春, not on 1 January.
for (const [now, year, star, name] of [['2026-12-23T12:00', 2026, 1, '丙午馬年'], ['2027-02-03T12:00', 2026, 1, '丙午馬年'], ['2027-02-04T12:00', 2027, 9, '丁未羊年'], ['2028-06-01T12:00', 2028, 8, '戊申猴年'], ['2035-06-01T12:00', 2035, 1, '乙卯兔年']]) {
  const run = load(now);
  assert.equal(run('YEAR.y'), year, now); assert.equal(run('YEAR.star'), star, now);
  assert.equal(run('CELLS[4].fs'), star, 'centre square ' + now);
  assert.equal(run('CELLS.map(c => c.fs).sort().join("")'), '123456789', 'each star once ' + now);
  assert.ok(run('T.zh.sxYear').startsWith(year + ' ' + name), run('T.zh.sxYear'));
  assert.ok(run("Solar.fromYmd(YEAR.y, 6, 1).getLunar().getYearNineStar().toString()").startsWith(run('STARS[YEAR.star].zh[0]')), 'lunar.js agrees on the year star ' + now);
}
const now = load('2026-12-23T12:00'), next = load('2027-02-04T12:00'), rels = r => r('[...Array(12).keys()].map(b => taiSui(b, YEAR.zhi)).join()');
assert.equal(rels(now), 'chong,hai,sanhe,po,none,none,zhi,liuhe,none,none,sanhe,none', '2026 must match the old hand-made table');
assert.equal(rels(next), 'hai,chong,none,sanhe,none,none,liuhe,zhi,none,none,po,sanhe');
assert.equal(now('CELLS.map(c => c.fs).join()'), '9,5,7,8,1,3,4,6,2', '2026 squares unchanged');

// Advice always follows the weakest element, and the strongest is never the one to add.
const seen = JSON.parse(now(`(() => { const seen = {}; for (let i = 0; i < 400; i++) {
  const d = new Date(Date.UTC(1950, 0, 1) + i * 67 * 864e5); profile = { ...profile, y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate(), hh: i % 5 ? i * 5 % 24 : null, mm: 0 };
  const c = chartData(); pickEl = c.weak[0]; const h = paneOverview(c), ids = [...h.matchAll(/data-open="(\\w+)"/g)].map(x => x[1]);
  if (ids.length !== 3 || byId(ids[0]).el !== pickEl || byId(ids[2]).el !== pickEl) throw new Error('overview crystals do not follow the weakest element ' + d.toISOString());
  if (c.count[pickEl] >= Math.max(...ELS.map(e => c.count[e]))) throw new Error('strongest equals weakest ' + d.toISOString());
  ids.forEach(x => seen[x] = (seen[x] || 0) + 1);
} return JSON.stringify(seen); })()`));
const never = JSON.parse(now('JSON.stringify(PRODUCTS.map(p => p.id))')).filter(id => !seen[id]);
assert.deepEqual(never, [], 'products that are never recommended: ' + never);
for (let m = 1; m <= 12; m++) assert.equal(now(`stView = ${m}; paneStone().match(/data-open=/g).length`), 3, 'birthstone month ' + m);

// A typed name must never become live HTML.
assert.ok(!now(`$('bdate').value = '1986-03-15'; $('bname').value = '<img src=x onerror=1>'; profile = readProfile(); paneMap(chartData()).life()`).includes('<img'), 'name is not escaped: use esc() in readProfile()');
// Blood type changes the crystals.
assert.equal(JSON.parse(now(`JSON.stringify([...new Set(BLOOD_TYPES.map(b => { bdType = b; bdView = null; return paneBlood().match(/data-open="\\w+"/)[0]; }))])`)).length, 4, 'each blood type needs its own crystals');
// index.html shows the same Chinese text before the scripts load.
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8').replace(/\r\n/g, '\n');
for (const [, , key, text] of html.matchAll(/<(\w+)[^>]*data-t="(\w+)"[^>]*>([\s\S]*?)<\/\1>/g)) assert.equal(text, now(`T.zh.${key}`), `index.html text for ${key} is out of date: copy it from T.zh`);
// Element colours stay readable: 4.5:1 on their own tint and on the card surface, light and dark.
const css = fs.readFileSync(path.join(root, 'css/style.css'), 'utf8');
const lum = h => { const v = h.match(/\w\w/g).map(x => parseInt(x, 16) / 255).map(x => x <= .03928 ? x / 12.92 : ((x + .055) / 1.055) ** 2.4); return .2126 * v[0] + .7152 * v[1] + .0722 * v[2]; };
css.match(/--bg:#[\s\S]*?--water-bg:#\w+/g).forEach((theme, i) => {
  const c = Object.fromEntries([...theme.matchAll(/--([\w-]+):#(\w{6})/g)].map(m => [m[1], m[2]]));
  for (const e of ['wood', 'fire', 'earth', 'metal', 'water']) for (const [fg, bg] of [[e, e + '-bg'], [e, 'surface'], ['muted', e + '-bg']]) {
    const [hi, lo] = [lum(c[fg]), lum(c[bg])].sort((a, b) => b - a), r = (hi + .05) / (lo + .05);
    assert.ok(r >= 4.5, `theme ${i}: --${fg} on --${bg} is ${r.toFixed(2)}, needs 4.5`);
  }
});
console.log('All rules hold. Recommended in 400 charts:', JSON.stringify(seen));
