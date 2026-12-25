// The private link that moves your progress to another phone, also when someone tampers with it.
const test = require('node:test'), { equal, ok, deepEqual } = require('node:assert/strict'), { open } = require('./page-helpers.js');
const stored = p => p.evaluate(() => JSON.parse(localStorage.getItem('tidewild-save-v1')));
const load = async (w, p, url) => { await p.goto(url); await p.click('[data-ac=load]'); await w.until(p, () => localStorage.getItem('tidewild-save-v1') && !document.querySelector('#acm.on')) };

test('a private link restores the same progress on another phone', async t => {
  const w = await open(t), a = await w.phone(); await a.goto(w.url); await w.known(a, 'Ana', { coins: 333, cubes: 12, wins: 2 }); await a.evaluate(() => { __t.save.cards.fox.lv = 3; __t.save.cards.ox.bo = 7; __t.persist() });
  const link = w.url + '#save=' + await a.evaluate(() => __t.packSave()), b = await w.phone(); await load(w, b, link);
  const f = s => [s.fid, s.name, s.coins, s.cubes, s.games, s.wins, s.cards.fox.lv, s.cards.ox.bo, s.deck]; await w.until(b, () => window.__t && __t.save.name === 'Ana'); deepEqual(f(await stored(b)), f(await stored(a))); ok(!b.url().includes('#save='), 'the link stays in the address bar'); deepEqual(w.errors, []);
});
test('a tampered link runs no code and cannot give impossible values', async t => {
  const w = await open(t), a = await w.phone(), x = '<img src=x onerror=window.pwn=1>'; await a.goto(w.url);
  const bad = await a.evaluate(x => 'j' + __t.b64(new TextEncoder().encode(JSON.stringify({ cards: { fox: { lv: 99, bo: -5 }, [x]: { lv: 1 } }, name: x, av: '"><script>', coins: 1e99, deck: ['<b>'], friends: [{ fid: 'ABCDEF', name: x, av: 'x' }], viewed: 'x', ms: { d: x } }))), x);
  const p = await w.phone(); await load(w, p, w.url + '#save=' + bad); await p.waitForTimeout(1500); for (const s of ['ms', 'fr', 'coll', 'home']) { await p.evaluate(s => __t.show(s), s); await p.waitForTimeout(150) }
  equal(await p.evaluate(() => window.pwn), undefined); const s = await stored(p); ok(s.cards.fox.lv <= 6 && s.cards.fox.bo >= 0); ok(Number.isSafeInteger(s.coins)); equal(s.deck.length, 12); ok(s.name.length <= 12); equal(s.cards[x], undefined); deepEqual(w.errors, []);
});
test('a broken link says so', async t => { const w = await open(t), p = await w.phone(); await p.goto(w.url + '#save=zzzbroken'); await w.until(p, () => document.querySelector('#toast.on')); ok((await p.textContent('#toast')).length > 5); deepEqual(w.errors, []) });
