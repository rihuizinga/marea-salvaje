// A whole match: playing cards, turns, winning, High Tide, plays from another phone, and the computer opponent.
const test = require('node:test'), { equal, ok, deepEqual } = require('node:assert/strict');
const { R, CARDS, board, played, dice, names } = require('./helpers.js');
const B = require('../js/bot.js'), { recordGame, golden } = require('./golden.js');
const START = 'wisp mole moth fox knight witch heron tortoise bell ox drake seer'.split(' ');
const match = (seed, p = START, a = START) => { R.env.random = dice(seed); const f = d => d.map(id => ({ id, lv: 1 })); const g = R.newMatch({ places: R.randomPlaces(), sides: { p: f(p), a: f(a) } }); R.startTurn(g); return g };
const copy = g => JSON.parse(JSON.stringify(g));

test('a new match: 12 cards each, a 1-cost card to start with, 1 energy', () => {
  for (let i = 1; i < 200; i++) { const g = match(i); for (const s of ['p', 'a']) { equal(g.hand[s].length + g.deck[s].length >= 12, true); ok(CARDS[g.hand[s][0].id].c <= 1 || g.locs[0].id === 'mimic', g.hand[s][0].id) } equal(new Set(g.locs.map(L => L.id)).size, 3) }
});
test('playing a card costs energy; taking it back returns both', () => {
  const g = board({ hand: 'fox ox', energy: 4 }), [fox, ox] = g.hand.p, before = copy(g.hand.p.map(y => y.id));
  equal(R.playCard(g, 'p', fox.k, 0), ''); equal(g.en.p, 2); equal(R.playCard(g, 'p', ox.k, 0), 'cost'); equal(R.playCard(g, 'p', fox.k, 1), 'gone');
  equal(R.takeBack(g, 'p', fox.k), fox); equal(g.en.p, 4); deepEqual(g.hand.p.map(y => y.id).sort(), before.sort()); equal(g.queue.length, 0); equal(R.takeBack(g, 'p', fox.k), null);
});
test('a card made cheaper gives back what it cost', () => { const g = board({ hand: 'ox', energy: 4 }), x = g.hand.p[0]; x.cm = -1; R.playCard(g, 'p', x.k, 0); equal(g.en.p, 1); R.takeBack(g, 'p', x.k); equal(g.en.p, 4) });
test('plays from another phone are checked: nothing impossible gets through', () => {
  const g = board({ foeHand: 'fox ox', hand: 'mole', energy: 4, mine: ['seal'], foe: ['', 'glider seal'] }), [fox, ox] = g.hand.a, was = copy(g), glider = g.locs[1].cards.a[0], seal = g.locs[1].cards.a[1];
  R.applyPlays(g, 'a', [null, 7, {}, { k: fox.k, li: 9 }, { k: fox.k, li: -1 }, { k: g.hand.p[0].k, li: 0 }, { k: 'x', li: 0 }, { k: seal.k, li: 0, mv: 1 }, { k: g.locs[0].cards.p[0].k, li: 2, mv: 1 }]);
  deepEqual(copy(g), was); for (const bad of [undefined, null, 'x', 5, {}]) R.applyPlays(g, 'a', bad); deepEqual(copy(g), was);
  R.applyPlays(g, 'a', [{ k: fox.k, li: 0 }, { k: ox.k, li: 0 }, { k: glider.k, li: 2, mv: 1 }]);
  equal(names(g.locs[0].cards.a), 'fox'); equal(names(g.hand.a), 'ox'); equal(names(g.locs[2].cards.a), 'glider');
});
test('at most 4 cards per side, at most 7 in hand', () => { const g = board({ mine: ['fox fox fox fox'], hand: 'fox fox fox fox fox fox mole', deck: 'ox' }); equal(R.playCard(g, 'p', g.hand.p[6].k, 0), 'full'); R.draw(g, 'p'); equal(g.hand.p.length, 7) });
test('whoever is ahead reveals first; a tie uses the coin flip', () => { equal(R.firstSide(board({ foe: ['fox'] })), 'a'); equal(R.firstSide(board({ mine: ['seal'], foe: ['', 'fox'] })), 'p'); const g = board(); g.tb = 'a'; equal(R.firstSide(g), 'a') });
test('winning: two places, then total power, else a draw worth nothing', () => {
  const res = (mine, foe) => { const g = board({ mine, foe }); g.cubes = 4; R.finish(g); return [g.res.win, g.cubes, g.phase].join(' ') };
  equal(res(['fox', 'fox', ''], ['', '', 'leviathan']), 'p 4 over'); equal(res(['fox', '', ''], ['', 'seal', '']), 'a 4 over'); equal(res(['fox', '', ''], ['', 'fox', '']), 'd 0 over');
});
test('ebbing away costs only the pearls at stake now', () => { const g = board({ mine: ['seal', 'seal'] }); g.cubes = 2; g.pend = 1; R.finish(g, 'p'); equal(g.res.win, 'a'); equal(g.cubes, 2) });
test('High Tide doubles at the end of the turn, once per player; the last turn doubles again', () => {
  const g = board({ turn: 5 }); ok(B.raise(g, 'p')); ok(!B.raise(g, 'p')); equal(g.cubes, 1); equal(R.finalPearls(g), 4); ok(B.raise(g, 'a')); R.closeTurn(g); equal(g.cubes, 4); R.startTurn(g); equal(g.cubes, 8); equal(R.finalPearls(g), 8);
});

test('300 games between random decks always end, with a legal board every turn', () => {
  for (let i = 1; i <= 300; i++) { const deck = () => R.shuffle(R.IDS.slice()).slice(0, 12); R.env.random = dice(i); const g = match(i, deck(), deck()); let n = 0;
    while (g.phase !== 'over') { ok(++n < 9); for (const s of ['p', 'a']) { B.takeTurn(g, s, i % 9); ok(g.en[s] >= 0) } R.resolveTurn(g);
      const all = [...g.locs.flatMap(L => [...L.cards.p, ...L.cards.a]), ...g.hand.p, ...g.hand.a, ...g.deck.p, ...g.deck.a]; equal(new Set(all.map(x => x.k)).size, all.length, 'a card is in two places');
      for (const x of all) ok(Number.isInteger(x.b), `${x.id} has power ${x.b}`); for (const L of g.locs) for (const s of ['p', 'a']) ok(L.cards[s].length <= 4); for (const s of ['p', 'a']) ok(g.hand[s].length <= 7) } }
});
test('the state survives being sent to another phone', () => { const g = match(5), h = copy(g); R.env.random = dice(9); B.takeTurn(g, 'p', 3); R.resolveTurn(g); R.env.random = dice(9); B.takeTurn(h, 'p', 3); R.resolveTurn(h); deepEqual(copy(h), copy(g)) });

test('the computer never looks at your hand or your hidden cards', () => {
  for (let i = 1; i <= 100; i++) { const g = match(i); R.env.random = dice(i); for (let t = 0; t < 3; t++) { B.takeTurn(g, 'p', 4); B.takeTurn(g, 'a', 4); R.resolveTurn(g) } if (g.phase === 'over') continue;
    B.takeTurn(g, 'p', 4); const h = copy(g); for (const x of [...h.hand.p, ...h.locs.flatMap(L => L.cards.p.filter(y => !y.rev))]) x.id = 'leviathan';
    const plays = m => { R.env.random = dice(i + 1); B.takeTurn(m, 'a', 8); return JSON.stringify(m.queue.filter(q => q.s === 'a')) }; equal(plays(g), plays(h)) }
});
test('every computer deck is 12 different real cards, and every skill has one', () => { for (const { d } of B.DECKS) { equal(new Set(d).size, 12); ok(d.every(id => R.IDS.includes(id))) } for (let sk = 0; sk <= 8; sk++) equal(B.deckFor(sk).length, 12) });
test('the computer gets harder: beginners mostly win, Legend mostly does not', () => {
  const wins = (sk, n = 250) => { let w = 0; for (let i = 1; i <= n; i++) { R.env.random = dice(i * 7919 + sk); const g = match(i * 7919 + sk, START, B.deckFor(sk)); while (g.phase !== 'over') { B.takeTurn(g, 'p', 4); B.takeTurn(g, 'a', sk); R.resolveTurn(g) } w += g.res.win === 'p' } return w / n * 100 };
  const [easy, mid, hard] = [0, 4, 8].map(sk => wins(sk)); console.log(`starter deck wins: ${easy.toFixed(0)}% at the start, ${mid.toFixed(0)}% halfway, ${hard.toFixed(0)}% at Legend`);
  ok(easy > 65 && easy < 92, `start ${easy}%`); ok(mid > 32 && mid < 62, `halfway ${mid}%`); ok(hard > 10 && hard < 40, `Legend ${hard}%`);
});
test('1,000 recorded games still play out exactly the same', () => {
  const changed = Object.keys(golden.games).filter(s => recordGame(+s) !== golden.games[s]);
  equal(changed.length, 0, `${changed.length} of ${Object.keys(golden.games).length} recorded games now go differently (first: game ${changed[0]}). If you changed a rule, card or the computer on purpose, run: npm run golden`);
});
