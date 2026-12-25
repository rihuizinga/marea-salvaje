// Two phones play each other. The connection between them is a stand-in, so this doesn't test the real online service.
const test = require('node:test'), { equal, ok, deepEqual } = require('node:assert/strict'), fs = require('fs'), path = require('path'), { open } = require('./page-helpers.js');

test('two phones see the same game from start to finish', async t => {
  const w = await open(t), fake = fs.readFileSync(path.join(__dirname, 'fake-peer.js'), 'utf8'), all = []; let phones = [];
  const setup = c => c.addInitScript('window.__RLB=[];' + fake), join = async name => { const p = await w.phone(setup); phones.push(p); await p.exposeBinding('__bus_send', (_, m) => { for (const q of phones) q.evaluate(m => window.__bus_recv?.(m), m).catch(() => {}) }); await p.goto(w.url); await w.known(p, name, { acAsk: 2 }); await w.tapNewCards(p); return p };
  const [a, b] = await Promise.all([join('Ana'), join('Bo')]);
  await a.click('#online'); await a.click('#mk'); await a.waitForSelector('#mkbox .code'); const code = (await a.textContent('#mkbox .code')).trim(); equal(code.length, 5);
  await b.click('#online'); await b.fill('#jc', code); await b.click('#jn'); await w.ready(b, 1); await b.evaluate(() => { window.__side = 'a' });
  equal(await b.evaluate(() => __t.g.who.p.n), 'Ana'); equal(await a.evaluate(() => __t.g.who.a.n), 'Bo');
  const state = p => p.evaluate(() => { const g = __t.g; return JSON.stringify([g.turn, g.phase, g.cubes, g.locs, g.hand, g.en, g.res]) });
  const places = await a.evaluate(() => __t.g.locs.some(L => L.id === 'endless') ? 7 : 6);
  for (let n = 1; n <= places; n++) { await Promise.all([w.ready(a, n), w.ready(b, n)]); if (await a.evaluate(() => __t.g.phase) === 'over') break; equal(await state(a), await state(b), 'turn ' + n); await w.turn(b); await w.turn(a); all.push(n) }
  await Promise.all([a, b].map(p => w.until(p, () => __t.g.phase === 'over' && __t.g.res))); equal(await state(a), await state(b)); ok(all.length >= 6);
  deepEqual(await Promise.all([a, b].map(p => p.evaluate(() => __t.save.games))), [4, 4]); deepEqual(w.errors, []);
});
