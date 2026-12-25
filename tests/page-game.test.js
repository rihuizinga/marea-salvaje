// The first minutes of a new player: welcome, name, a full first game, and the reward screen.
const test = require('node:test'), { equal, ok, deepEqual } = require('node:assert/strict'), { open } = require('./page-helpers.js');

test('a new player gets through the welcome and a whole first game', async t => {
  const w = await open(t), p = await w.phone(); await p.goto(w.url);
  await p.click('#obgo'); await p.click('#obpick [data-a]:nth-child(2)'); await p.fill('#obname', 'Tester'); await p.click('#obplay'); await w.tapNewCards(p);
  const tips = [];
  for (let n = 1; n <= 6; n++) {
    await w.ready(p, n); equal(await p.evaluate(() => __t.g.turn), n); if (n > 1 && n < 4) { await w.until(p, () => document.querySelector('#tip.on')); tips.push(await p.textContent('#tip')) }
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'the page scrolls sideways'); await w.turn(p);
  }
  await w.until(p, () => __t.g.phase === 'over' && __t.cur === 'over'); equal(new Set(tips).size, 2);
  const s = await p.evaluate(() => ({ tut: __t.save.tut, games: __t.save.games, name: __t.save.name, win: __t.g.res.win, stored: JSON.parse(localStorage.getItem('tidewild-save-v1')).games }));
  equal(s.tut, false); equal(s.games, 1); equal(s.stored, 1); equal(s.name, 'Tester'); ok('pad'.includes(s.win));
  deepEqual(w.errors, []); deepEqual(w.missing, []);
});

test('playing a card uses it up, and every screen opens without sideways scrolling', async t => {
  const w = await open(t), p = await w.phone(); await p.goto(w.url); await w.known(p, 'Ana', { acAsk: 2 }); await w.tapNewCards(p); await p.evaluate(() => __t.newGame()); await w.ready(p, 1);
  const before = await p.evaluate(() => [__t.g.hand.p.length, __t.g.en.p]);
  const k = await p.evaluate(() => { const g = __t.g, x = g.hand.p.find(x => [0, 1, 2].some(li => __t.place(x.k, li, true))); return x && x.k }); ok(k, 'no card could be played on turn 1');
  deepEqual(await p.evaluate(() => [__t.g.hand.p.length, __t.g.queue.length]), [before[0] - 1, 1]);
  for (const s of ['coll', 'ms', 'fr', 'home']) { await p.evaluate(s => __t.show(s), s); await p.waitForTimeout(250); ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth), s + ' scrolls sideways') }
  deepEqual(w.errors, []); deepEqual(w.missing, []);
});

test('taking a card back, gliding, High Tide and ebbing away', async t => {
  const w = await open(t), p = await w.phone(); await p.goto(w.url); await w.known(p, 'Ana', { acAsk: 2, cubes: 0 }); await w.tapNewCards(p); await p.evaluate(() => __t.newGame()); await w.ready(p, 1);
  const r = await p.evaluate(() => { const g = __t.g, out = {}, was = [g.hand.p.length, g.en.p].join(), x = g.hand.p.find(x => [0, 1, 2].some(li => __t.place(x.k, li, true)));
    __t.unplay(x.k); out.back = [g.hand.p.length, g.en.p].join() === was && !g.queue.length;
    g.locs[1].cards.p.push({ k: 900, id: 'glider', s: 'p', b: 0, rev: true, lv: 1 }); __t.moveRay(900, 2); out.glided = g.locs[2].cards.p.some(y => y.k === 900); __t.moveRay(900, 1); out.once = g.locs[2].cards.p.some(y => y.k === 900); return out });
  deepEqual(r, { back: true, glided: true, once: true });
  await p.click('#cube'); deepEqual(await p.evaluate(() => [__t.g.snapped.p, __t.g.pend]), [true, 1]); ok(await p.isDisabled('#cube'));
  await p.evaluate(() => __t.retreatClick()); await w.until(p, () => __t.cur === 'over'); deepEqual(await p.evaluate(() => [__t.g.res.win, __t.g.res.ret, __t.g.cubes]), ['a', 'p', 1]); deepEqual(w.errors, []);
});
