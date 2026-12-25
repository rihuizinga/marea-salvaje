/* Wild Tide: the rules of the game. No screen, no sound, no network: only the state of a match (g) going in and out.
   Works in the browser (window.WTRules) and in Node (the tests).

   A match, g:
     turn, phase ('play' | 'reveal' | 'over'), cubes (pearls at stake), pend (High Tide calls this turn)
     locs[3]  { id, sil, cards: { p: [card], a: [card] } }     p = this player or the host, a = the opponent or the guest
     hand / deck / en (energy) / played, each { p, a };  queue = what is played this turn, in order
   A card in a match, x: { k: unique number, id, s: side, b: power gained or lost, rev: revealed, lv: look, cm: cost change }
   The names are short because the whole state travels between two phones. Changing them breaks games between two versions. */
(function (root) {
'use strict';
const { CARDS, PLACES, EARNED } = root.WTCards || require('./cards.js');
const SIDES = ['p', 'a'], ALL = [0, 1, 2], HAND = 7;
const IDS = Object.keys(CARDS).filter(id => !CARDS[id].tok);

// what the outside world can plug in: the dice (tests use a fixed one), and a listener for things a card shows its owner
const env = { random: Math.random, note: () => {}, ownDeck: () => null };

/* ---------- small helpers ---------- */
const other = s => (s === 'p' ? 'a' : 'p');
const pick = a => a[Math.floor(env.random() * a.length)];
const shuffle = a => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(env.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]] } return a };
const cost0 = x => CARDS[x.id].c;                                   // the printed cost
const sum = (a, f) => a.reduce((t, y) => t + f(y), 0);
const sound = (g, n) => (g.fxq = g.fxq || []).push(n);
const newCard = (g, id, s, o) => ({ k: g.uid++, id, s, b: 0, rev: false, lv: 1, ...o });

/* ---------- reading the board ---------- */
const placeId = (g, li) => (g.turn > li || g.phase === 'over' || g.allRev ? g.locs[li].id : 'hidden');
const place = (g, li) => PLACE[placeId(g, li)] || {};
const does = x => CARD[x.id] || {};
const shown = (g, li, s) => g.locs[li].cards[s].filter(y => y.rev);   // revealed cards of one side
const others = (g, li, x) => shown(g, li, x.s).filter(y => y !== x);
const foes = (g, li, x) => shown(g, li, other(x.s));
const loud = (g, li) => !g.locs[li].sil;                              // false once Sage has silenced a place
const capacity = (g, li) => place(g, li).cap || 4;
const hasRoom = (g, li, s) => g.locs[li].cards[s].length < capacity(g, li);
const roomElsewhere = (g, li, s) => ALL.filter(i => i !== li && hasRoom(g, i, s));

function power(g, li, x) {
  const mine = shown(g, li, x.s), P = place(g, li).power;
  let p = CARDS[x.id].p + x.b;
  if (loud(g, li)) {
    const times = mine.some(y => does(y).doubles) ? 2 : 1;
    for (const y of mine) if (y !== x && does(y).gives) p += does(y).gives * times;
    if (does(x).always) p += does(x).always(g, li, x, mine) * times;
  }
  const by = P ? P(cost0(x)) : 0;
  return by < 0 && (does(x).steady || (loud(g, li) && mine.some(y => y !== x && does(y).guards))) ? p : p + by;
}
const total = (g, li, s) => sum(shown(g, li, s), y => power(g, li, y)) + (place(g, li).side ? place(g, li).side(g, li, s) : 0);
function winning(g) { const r = { p: 0, a: 0 }; for (const li of ALL) { const d = total(g, li, 'p') - total(g, li, 'a'); if (d > 0) r.p++; else if (d < 0) r.a++ } return r }
const lastTurn = g => (g && g.locs && ALL.some(li => place(g, li).turns) ? 7 : 6);
const finalPearls = g => g.cubes * 2 ** g.pend * (g.turn < lastTurn(g) ? 2 : 1);
const cost = (g, x, s = x.s) => Math.max(0, cost0(x) + (x.cm || 0) - (g && g.locs && does(x).cheaper ? does(x).cheaper(g, s) : 0));
function allowed(g, li, id, s) {
  const L = place(g, li), lock = s && g.lock && g.lock[s];
  return !(L.allows && !L.allows(g, CARDS[id].c)) && !(lock && lock.li === li && lock.t === g.turn);
}
const strongest = (g, li, cards) => cards.reduce((m, y) => (!m || power(g, li, y) > power(g, li, m) ? y : m), null);
const weakest = (g, li, cards) => cards.reduce((m, y) => (!m || power(g, li, y) < power(g, li, m) ? y : m), null);
const enemyPlays = (g, li, s) => g.queue.filter(q => q.s !== s && q.li === li);
const myOtherPlays = (g, x) => g.queue.filter(q => q.s === x.s && q.k !== x.k && !q.mv).length;
// who reveals first: winning more places; if tied, more points in total; if still tied, the coin flip made at the start of the turn
function firstSide(g) {
  const w = winning(g); if (w.p !== w.a) return w.p > w.a ? 'p' : 'a';
  const tp = sum(ALL, li => total(g, li, 'p')), ta = sum(ALL, li => total(g, li, 'a'));
  return tp !== ta ? (tp > ta ? 'p' : 'a') : g.tb || 'p';
}

/* ---------- changing the board ---------- */
const guarded = (g, x) => { const li = ALL.find(i => g.locs[i].cards[x.s].includes(x)); return li != null && x.rev && loud(g, li) && others(g, li, x).some(y => does(y).guards) };
const steady = (g, x) => !!does(x).steady || guarded(g, x);           // can't lose power
function change(g, x, n) { if (n < 0 && steady(g, x)) return; if (n > 0 && x.fz) return; x.b += n }
function draw(g, s) { if (g.deck[s].length && g.hand[s].length < HAND) g.hand[s].push(g.deck[s].pop()) }
function toHand(g, s, id, o) { if (id && g.hand[s].length < HAND) g.hand[s].push(newCard(g, id, s, o)) }
const toPlace = (g, li, s, id, o) => g.locs[li].cards[s].push(newCard(g, id, s, { rev: true, ...o }));
function move(g, x, from, to) { const A = g.locs[from].cards[x.s]; A.splice(A.indexOf(x), 1); g.locs[to].cards[x.s].push(x) }
const safe = (g, li, s) => loud(g, li) && shown(g, li, s).some(y => does(y).protects);   // cards here can't be destroyed
function destroy(g, y, li) {
  const A = g.locs[li].cards[y.s], i = A.indexOf(y); if (i < 0) return false;
  A.splice(i, 1); g.dest = (g.dest || 0) + 1; sound(g, 'destroy');
  g.lost = g.lost || {}; if (!CARDS[y.id].tok && !y.cp) g.lost[y.s] = { id: y.id, lv: y.lv };
  if (loud(g, li)) for (const s of SIDES) for (const z of shown(g, li, s)) if (does(z).onDestroy) z.b += does(z).onDestroy;
  if (does(y).destroyed) does(y).destroyed(g, y, li);
  return true;
}
function discard(g, s, y) {
  const h = g.hand[s], i = h.indexOf(y); if (i < 0) return;
  h.splice(i, 1); g.dsc = g.dsc || { p: 0, a: 0 }; g.dsc[s]++;
  if (does(y).discarded) does(y).discarded(g, y, s);
}
const changed = (g, n = 1) => { g.chg = (g.chg || 0) + n };           // counts how often a place changed
function newPlace(g, li) {
  const used = g.locs.map(L => L.id), o = Object.keys(PLACES).filter(id => !used.includes(id) && id !== 'endless');
  if (o.length) { g.locs[li].id = pick(o); g.locs[li].sil = false; changed(g) }
}
const sameCost = id => { const o = IDS.filter(i => i !== id && CARDS[i].c === CARDS[id].c); return o.length ? pick(o) : id };
function notInDeck(g, s) {
  const have = new Set([...g.deck[s], ...g.hand[s]].map(y => y.id)); g.locs.forEach(L => L.cards[s].forEach(y => have.add(y.id)));
  (env.ownDeck(s) || []).forEach(id => have.add(id));
  const o = IDS.filter(id => !have.has(id)); return o.length ? o : IDS;
}
const extreme = (h, f) => { const m = f(...h.map(cost0)); return pick(h.filter(y => cost0(y) === m)) };   // cheapest or most expensive in hand
const cheapest = h => extreme(h, Math.min), dearest = h => extreme(h, Math.max);

/* ---------- places ----------
   cap: cards per side · power(cost): more or less power for a card here · side: extra power for one side · allows: who may be played here
   turns: extra turns · energy: when a turn starts · reveal: when the place is revealed · play: when a card is played here · end: each card at end of turn */
const both = f => g => { for (const s of SIDES) f(g, s) };
const PLACE = {
  meadow: {},
  bridge: { power: () => 1 },
  flats: { power: () => -1 },
  peak: { power: c => (c >= 5 ? 3 : 0) },
  mirror: { power: c => (c === 1 ? 2 : 0) },
  reef: { power: c => (c === 2 ? 2 : 0) },
  volcano: { power: c => (c >= 4 ? -2 : 0) },
  pass: { cap: 2 },
  endless: { turns: 1 },
  cave: { side: (g, li, s) => (shown(g, li, s).length < shown(g, li, other(s)).length ? 3 : 0) },
  arena: { side: (g, li, s) => (shown(g, li, s).length >= capacity(g, li) ? 100 : 0) },
  ruins: { allows: (g, c) => c <= 3 },
  glacier: { allows: g => g.turn <= 4 },
  thorn: { end: (g, y) => change(g, y, -1) },
  island: { end: (g, y) => { y.b++ } },
  drift: { endPlace: (g, li) => { const p = total(g, li, 'p'), a = total(g, li, 'a'); if (li < g.turn && p !== a) { const id = pick(IDS); toHand(g, p < a ? 'p' : 'a', id) } } },
  lagoon: { energy: (g, li, s) => (g.locs[li].cards[s].length ? 0 : 1) },
  library: { play: (g, x) => draw(g, x.s) },
  den: { play: (g, x) => toHand(g, x.s, pick(notInDeck(g, x.s))) },
  light: { play: (g, x, li) => { if (shown(g, li, x.s).length === 1) x.b += 3 } },
  shrine: { play: (g, x) => { if (g.turn === 6) x.b += 3 } },
  market: { play: (g, x) => { g.bonus = g.bonus || { p: 0, a: 0 }; g.bonus[x.s]++ } },
  forge: { play: (g, x) => { if (cost0(x) <= 3) x.b += 2 } },
  bazaar: { before: (g, x) => { if (!CARDS[x.id].tok) { x.id = sameCost(x.id); x.lv = 1 } } },
  canyon: { twice: true },
  cove: { reveal: both((g, s) => { if (g.hand[s].length < HAND) toHand(g, s, pick(IDS)) }) },
  wreck: { reveal: both((g, s) => { const d = g.deck[other(s)]; toHand(g, s, d.length ? pick(d).id : pick(IDS)) }) },
  chart: { reveal: g => { const top = { p: g.deck.a.at(-1), a: g.deck.p.at(-1) }; for (const s of SIDES) toHand(g, s, top[s] ? top[s].id : pick(IDS)) } },
  mimic: { reveal: both((g, s) => g.hand[s].forEach(y => { y.id = sameCost(y.id); y.lv = 1; y.cm = 0 })) },
  well: { turn4: g => { const o = IDS.filter(id => CARDS[id].c === 3); for (const s of SIDES) toHand(g, s, pick(o)) } },
};

/* ---------- cards ----------
   play: when played · always: extra power for itself (doubled by Starfish) · gives: power for your other cards here · end: end of turn
   destroyed / discarded / onDestroy (power when any card here is destroyed) · cheaper: how much less it costs
   steady: can't lose power · guards: your others can't lose power · protects: yours can't be destroyed · mutes: "When played" doesn't happen here */
const CARD = {
  // cost 0-1
  lsprite: { play: (g, x) => { x.b += myOtherPlays(g, x) } },
  wisp: { play: (g, x) => { g.bonus = g.bonus || { p: 0, a: 0 }; g.bonus[x.s]++ } },
  mole: { play: (g, x) => draw(g, x.s) },
  moth: { play: (g, x, li) => { const t = strongest(g, li, foes(g, li, x)); if (t) x.b += Math.max(0, Math.min(6, power(g, li, t)) - power(g, li, x)) } },
  crab: { steady: true },
  sprout: { end: (g, x) => { x.b++ } },
  hopper: { play: (g, x) => { const h = g.hand[x.s]; if (h.length) cheapest(h).b += 3 } },
  parrot: { play: (g, x, li) => { const q = enemyPlays(g, li, x.s)[0], y = q && g.locs[li].cards[q.s].find(c => c.k === q.k); if (y) toHand(g, x.s, y.id, { lv: x.lv }) } },
  clam: { play: (g, x, li) => { const q = enemyPlays(g, li, x.s)[0]; if (!q) return; x.b += 2; const y = g.locs[li].cards[other(x.s)].find(c => c.k === q.k); if (y) change(g, y, -2) } },
  wreckgull: { play: (g, x) => { const d = g.deck[other(x.s)]; if (d.length && g.hand[x.s].length < HAND) { const y = d.pop(); toHand(g, x.s, y.id, { b: y.b || 0, lv: x.lv }) } } },
  bottle: { play: (g, x) => { const o = IDS.filter(id => CARDS[id].c === 1 && !EARNED.includes(id)); if (g.hand[x.s].length < HAND) toHand(g, x.s, pick(o), { lv: x.lv }) } },
  bat: { onDestroy: 2, play: () => {} },   // the empty play counts for Moon jelly, which can copy it and get nothing
  wsprite: { play: (g, x, li) => { const o = others(g, li, x); if (!o.length) return; const t = pick(o), to = roomElsewhere(g, li, x.s).filter(i => allowed(g, i, t.id)); if (to.length) { move(g, t, li, pick(to)); sound(g, 'move') } } },
  hare: { play: (g, x, li) => { const e = other(x.s); g.trap = g.trap || { p: {}, a: {} }; g.trap[e][li] = (g.trap[e][li] || 0) + 2 } },
  apprentice: { play: g => { if (!g.allRev && g.turn <= 2) newPlace(g, g.turn) } },
  squire: { play: (g, x) => { const h = g.hand[x.s]; if (h.length) discard(g, x.s, cheapest(h)); draw(g, x.s); draw(g, x.s) } },
  // cost 2
  fox: { play: (g, x, li) => { if (safe(g, li, other(x.s))) return; const t = weakest(g, li, foes(g, li, x)); if (t && power(g, li, t) <= 2) destroy(g, t, li) } },
  knight: { gives: 1 },
  frog: { play: (g, x, li) => { const o = roomElsewhere(g, li, x.s); if (o.length) toPlace(g, pick(o), x.s, 'tad', { lv: x.lv }) } },
  owl: { play: (g, x) => { if (g.allRev) return; x.b += ALL.filter(i => g.turn <= i).length; g.allRev = 1 } },
  bee: { play: (g, x, li) => { const o = foes(g, li, x).filter(y => !steady(g, y)); o.forEach(y => change(g, y, -1)); x.b += o.length }, always: (g, li, x, mine) => mine.length - 1 },
  guardian: { play: (g, x) => { const h = g.hand[x.s]; if (h.length) dearest(h).b += 3 } },
  leech: { play: (g, x) => g.deck[other(x.s)].forEach(y => change(g, y, -1)) },
  otter: { play: (g, x) => { const h = g.hand[other(x.s)]; if (h.length) discard(g, other(x.s), pick(h)) } },
  lurker: { play: (g, x, li) => { if (enemyPlays(g, li, x.s).length) x.b += 3 } },
  ray: { end: (g, x, li) => { if (enemyPlays(g, li, x.s).length) x.b += 2 } },
  bonecrab: { destroyed: (g, y, li) => { if (y.bk) return; const o = roomElsewhere(g, li, y.s); if (o.length) { y.bk = 1; y.b = (y.b || 0) + 2; g.locs[pick(o)].cards[y.s].push(y) } } },
  captain: { always: (g, li, x) => foes(g, li, x).length },
  keeper: { play: (g, x) => { const h = g.hand[x.s], n = h.length; draw(g, x.s); if (h.length > n) h.at(-1).b++ } },
  pearl: { end: (g, x) => { const h = g.hand[x.s]; if (h.length) pick(h).b++ } },
  twincrab: { play: (g, x) => toHand(g, x.s, 'twincrab', { lv: x.lv }) },
  hound: { destroyed: (g, y, li) => { const e = other(y.s); if (safe(g, li, e)) return; const t = weakest(g, li, shown(g, li, e)); if (t) destroy(g, t, li) } },
  merchant: { play: (g, x) => { const h = g.hand[x.s].filter(y => cost(g, y) > 0); if (h.length) { const y = pick(h); y.cm = (y.cm || 0) - 1 } } },
  rod: { play: (g, x) => { g.rod = g.rod || {}; g.rod[x.s] = 1 } },
  glider: { glides: true },
  toad: { destroyed: (g, y, li) => { for (let n = 0; n < 2 && hasRoom(g, li, y.s); n++) toPlace(g, li, y.s, 'spore', { lv: y.lv }) } },
  hex: { play: (g, x, li) => { g.locs[li].id = 'meadow'; g.locs[li].sil = false; changed(g) } },
  stargazer: { play: (g, x) => { const y = g.deck[x.s].at(-1); if (y) { y.b += 2; env.note('next', x.s, [y.id]) } } },
  teller: { play: (g, x) => { const d = g.deck[x.s]; if (!d.length || g.hand[x.s].length >= HAND) return; const t = d.slice(-3).reduce((m, y) => (!m || CARDS[y.id].p + y.b > CARDS[m.id].p + m.b ? y : m), null); d.splice(d.indexOf(t), 1); g.hand[x.s].push(t) } },
  cursed: { discarded: (g, y, s) => { const o = ALL.filter(i => hasRoom(g, i, s) && allowed(g, i, y.id)); if (o.length) { delete y.pend; y.rev = true; g.locs[pick(o)].cards[s].push(y); sound(g, 'place') } } },
  rogue: { play: (g, x) => { const h = g.hand[other(x.s)]; if (h.length) discard(g, other(x.s), dearest(h)) } },
  // cost 3
  witch: { play: (g, x, li) => newPlace(g, li) },
  heron: { play: (g, x, li) => { if (shown(g, li, x.s).length === 1) x.b += 3 } },
  tortoise: { always: (g, li, x, mine) => mine.length - 1 + foes(g, li, x).length },
  golem: { play: (g, x, li) => { const t = weakest(g, li, SIDES.filter(s => !safe(g, li, s)).flatMap(s => shown(g, li, s)).filter(y => y !== x)); if (t) destroy(g, t, li) } },
  eagle: { play: (g, x, li) => { if (total(g, li, other(x.s)) > total(g, li, x.s)) x.b += 3 } },
  eel: { play: (g, x, li) => { const t = foes(g, li, x).at(-1); if (t) change(g, t, -3) } },
  fog: { mutes: true },
  echo: { end: (g, x) => change(g, x, -1) },
  nest: { play: (g, x) => g.deck[x.s].forEach(y => { y.b++ }) },
  diver: { play: (g, x) => shuffle(g.hand[x.s].slice()).slice(0, 2).forEach(y => { y.b += 2 }) },
  gull: { play: (g, x) => shuffle(g.hand[other(x.s)].slice()).slice(0, 2).forEach(y => change(g, y, -2)) },
  piper: { play: (g, x) => g.hand[x.s].forEach(y => { y.b++ }) },
  anemone: { play: (g, x, li) => { g.dblAt = g.dblAt || { p: null, a: null }; g.dblAt[x.s] = li } },
  abyss: { play: (g, x, li) => { if (!safe(g, li, x.s)) others(g, li, x).forEach(y => { if (destroy(g, y, li)) x.b += 3 }) } },
  mirrorjelly: { play: (g, x, li) => { const t = strongest(g, li, others(g, li, x)); if (!t) return; const o = roomElsewhere(g, li, x.s).filter(i => allowed(g, i, t.id)); if (o.length) toPlace(g, pick(o), x.s, t.id, { b: t.b, lv: t.lv, cp: 1 }) } },
  moonjelly: { play: (g, x, li) => { const o = others(g, li, x).filter(y => does(y).play && y.id !== 'moonjelly'); if (o.length) does(pick(o)).play(g, x, li) } },
  hermit: { protects: true },
  undertow: { play: (g, x, li) => { const o = others(g, li, x); if (!o.length || g.hand[x.s].length >= HAND) return; const t = pick(o), A = g.locs[li].cards[x.s]; A.splice(A.indexOf(t), 1); toHand(g, x.s, t.id, { b: 3, lv: t.lv }); sound(g, 'move') } },
  petrel: { play: (g, x, li) => { const e = other(x.s); if (!hasRoom(g, li, e)) return; let t = null, from = -1; for (const i of ALL) if (i !== li) for (const y of shown(g, i, e)) if (!t || power(g, i, y) < power(g, from, t)) { t = y; from = i } if (t && allowed(g, li, t.id)) move(g, t, from, li) } },
  raven: { play: (g, x) => { const l = (g.lost || {})[x.s]; if (l && g.hand[x.s].length < HAND) { toHand(g, x.s, l.id, { lv: l.lv }); g.lost[x.s] = null } } },
  stormcaller: { play: (g, x) => { x.b += 2 * myOtherPlays(g, x) } },
  hawk: { hops: true },
  monkey: { play: (g, x, li) => { const t = strongest(g, li, foes(g, li, x)); if (!t) return; const o = roomElsewhere(g, li, t.s); if (o.length) { move(g, t, li, pick(o)); sound(g, 'move') } } },
  ivy: { play: (g, x, li) => { while (hasRoom(g, li, x.s)) toPlace(g, li, x.s, 'vine', { lv: x.lv }) } },
  gguard: { guards: true },
  wolf: { play: (g, x, li) => { const t = strongest(g, li, foes(g, li, x)); if (t) t.fz = 1 } },
  mirrorwitch: { play: (g, x, li) => { g.locs[pick(ALL.filter(i => i !== li))].id = g.locs[li].id; changed(g) } },
  dancer: { always: (g, li, x) => 2 * ((g.dsc || {})[x.s] || 0) },
  // cost 4
  bell: { end: (g, x, li) => foes(g, li, x).forEach(y => change(g, y, -1)) },
  ox: { play: (g, x, li) => foes(g, li, x).forEach(y => { if (cost0(y) <= 3) change(g, y, -2) }) },
  lion: { play: (g, x, li) => { x.b += 2 * others(g, li, x).length } },
  troll: { play: (g, x, li) => others(g, li, x).forEach(y => change(g, y, -1)) },
  shark: { play: (g, x, li) => { if (safe(g, li, other(x.s))) return; const t = weakest(g, li, foes(g, li, x)); if (t) destroy(g, t, li) } },
  caller: { play: (g, x) => { g.dbl = g.dbl || { p: 0, a: 0 }; g.dbl[x.s] = 1 } },
  squid: { play: (g, x, li) => { const t = strongest(g, li, foes(g, li, x)), v = t ? power(g, li, t) : 0; if (v > 0) change(g, t, -Math.ceil(v / 2)) } },
  siren: { play: (g, x) => g.deck[x.s].slice(-2).forEach(y => { y.b += 3 }) },
  drum: { play: (g, x, li) => others(g, li, x).forEach(y => change(g, y, -1)) },
  angler: { play: (g, x, li) => { x.b += 2 * enemyPlays(g, li, x.s).length } },
  starfish: { doubles: true },
  riptide: { play: (g, x) => g.hand[x.s].forEach(y => { if (cost0(y) >= 4) y.b += 2 }) },
  countess: { play: (g, x, li) => { if (safe(g, li, x.s)) return; const t = weakest(g, li, others(g, li, x)); if (!t) return; const v = Math.max(0, power(g, li, t)); if (destroy(g, t, li)) x.b += v } },
  sphinx: { end: (g, x) => { x.b += g.en[x.s] || 0 } },
  elder: { end: (g, x, li) => others(g, li, x).forEach(y => { if (power(g, li, y) === 1) change(g, y, 1) }) },
  portal: { play: (g, x, li) => { const j = pick(ALL.filter(i => i !== li)); [g.locs[li].id, g.locs[j].id] = [g.locs[j].id, g.locs[li].id]; changed(g, 2) } },
  sage: { play: (g, x, li) => { g.locs[li].sil = true } },
  // cost 5-6
  drake: { play: (g, x, li) => { const S = safe(g, li, other(x.s)); foes(g, li, x).forEach(y => { change(g, y, -1); if (!S && power(g, li, y) <= 0) destroy(g, y, li) }) } },
  oak: { end: (g, x, li) => others(g, li, x).forEach(y => change(g, y, 1)) },
  phoenix: { play: (g, x) => { let w = null, wp = 1e9; for (const i of ALL) for (const y of others(g, i, x)) { const p = power(g, i, y); if (p < wp) { wp = p; w = y } } if (w) w.b += 4 } },
  whalesong: { play: (g, x, li) => { g.lock = g.lock || {}; g.lock[other(x.s)] = { li, t: g.turn + 1 } } },
  thunderbird: { play: (g, x) => { if (!g.en[x.s]) x.b += 3 } },
  djinn: { play: (g, x) => {
    const e = other(x.s), c = ALL.flatMap(i => shown(g, i, e).map(y => [y, i])); if (!c.length) return;
    const a = pick(c), rest = c.filter(q => q[1] !== a[1]); if (!rest.length) return;
    const b = pick(rest), A = g.locs[a[1]].cards[e], B = g.locs[b[1]].cards[e];
    A[A.indexOf(a[0])] = b[0]; B[B.indexOf(b[0])] = a[0]; sound(g, 'move') } },
  coven: { always: g => 2 * (g.chg || 0) },
  eye: { play: (g, x) => { const h = g.hand[other(x.s)]; x.b += h.length; if (h.length) env.note('hand', x.s, h.map(y => y.id)) } },
  seer: { play: (g, x) => ALL.forEach(i => others(g, i, x).forEach(y => change(g, y, 1))) },
  whale: { play: (g, x, li) => SIDES.forEach(s => shown(g, li, s).forEach(y => { if (y !== x) change(g, y, -2) })) },
  kraken: { play: (g, x, li) => others(g, li, x).forEach(y => { const v = power(g, li, y); if (v > 0) y.b += v }) },
  ghostship: { always: g => 3 * (g.dest || 0) },
  colossus: { cheaper: (g, s) => winning(g)[s] },
  saint: { cheaper: (g, s) => (g.dsc || {})[s] || 0 },
};

/* ---------- a match, step by step ---------- */
// sides: { p: [{ id, lv }], a: [...] }; every player starts with a cost 1 card if the deck has one
function newMatch({ places, sides, extra }) {
  let k = 1; const deck = {};
  for (const s of SIDES) deck[s] = shuffle(sides[s].map(({ id, lv }) => ({ k: k++, id, s, b: 0, rev: false, lv: Math.max(1, Math.min(6, lv | 0 || 1)) })));
  for (const s of SIDES) { const d = deck[s], i = d.findIndex(x => cost0(x) === 1); if (i >= 0) [d[i], d[d.length - 1]] = [d[d.length - 1], d[i]] }
  const g = { turn: 0, phase: 'play', locs: places.map(id => ({ id, cards: { p: [], a: [] } })), hand: { p: [], a: [] }, deck, queue: [], en: { p: 0, a: 0 }, played: { p: [], a: [] }, uid: 100, cubes: 1, pend: 0, snapped: { p: false, a: false }, first: 'p', res: null, ...extra };
  for (let i = 0; i < 2; i++) for (const s of SIDES) draw(g, s);
  return g;
}
const randomPlaces = () => shuffle(Object.keys(PLACES)).slice(0, 3);
// hold: keep the new card back (g.pdraw) so the screen can show the new place first; flushDraw hands it over
function startTurn(g, hold) {
  g.turn++; if (g.turn === lastTurn(g)) g.cubes *= 2;
  g.tb = env.random() < .5 ? 'p' : 'a';
  if (hold) g.pdraw = 1; else for (const s of SIDES) draw(g, s);
  const more = g.bonus || { p: 0, a: 0 }; g.bonus = { p: 0, a: 0 };
  for (const s of SIDES) g.en[s] = g.turn + more[s] + sum(ALL, li => (place(g, li).energy ? place(g, li).energy(g, li, s) : 0));
  const now = g.turn - 1; if (now <= 2 && place(g, now).reveal) place(g, now).reveal(g);
  if (g.turn === 4) { const li = ALL.find(i => place(g, i).turn4); if (li != null) place(g, li).turn4(g) }
  g.phase = 'play';
}
function flushDraw(g) { if (g && g.pdraw) { g.pdraw = 0; for (const s of SIDES) draw(g, s) } }
// play a card from the hand. Returns '' if it worked, or why not: 'gone' | 'full' | 'closed' | 'cost'
function playCard(g, s, k, li) {
  const x = g.hand[s].find(y => y.k === k); if (!x || !g.locs[li]) return 'gone';
  if (!hasRoom(g, li, s)) return 'full'; if (!allowed(g, li, x.id, s)) return 'closed';
  const c = cost(g, x, s); if (c > g.en[s]) return 'cost';
  g.hand[s].splice(g.hand[s].indexOf(x), 1); x.pend = true; x.paid = c; g.locs[li].cards[s].push(x); g.queue.push({ k, s, li }); g.en[s] -= c; return '';
}
function takeBack(g, s, k) {
  for (const L of g.locs) { const A = L.cards[s], x = A.find(y => y.k === k && y.pend); if (!x) continue;
    A.splice(A.indexOf(x), 1); g.hand[s].push(x); delete x.pend; g.en[s] += x.paid ?? cost0(x); g.queue = g.queue.filter(q => q.k !== k); return x }
  return null;
}
// Cloud glider: once per game, to another place with room
function glide(g, s, k, to) {
  const from = ALL.find(i => g.locs[i].cards[s].some(y => y.k === k)); if (from == null || !g.locs[to]) return false;
  const x = g.locs[from].cards[s].find(y => y.k === k); if (!does(x).glides || !x.rev || x.mv || from === to || !hasRoom(g, to, s)) return false;
  move(g, x, from, to); x.mv = 1; return true;
}
// plays that arrive from the other phone: every one is checked, wrong ones are skipped
function applyPlays(g, s, plays) { for (const q of Array.isArray(plays) ? plays : []) { if (!q) continue; if (q.mv) glide(g, s, q.k, q.li | 0); else playCard(g, s, q.k, q.li | 0) } }

const muted = (g, li, x) => loud(g, li) && SIDES.some(s => shown(g, li, s).some(y => does(y).mutes && y !== x));
function reveal(g, x, li) {
  x.rev = true; delete x.pend; g.fxq = g.fxq || [];
  const L = place(g, li); if (L.before) L.before(g, x);
  if (does(x).play && !muted(g, li, x)) { const f = does(x).play; f(g, x, li); if (L.twice) f(g, x, li) }
  if (L.play) L.play(g, x, li);
  if (g.rod?.[x.s] && x.id !== 'rod') { x.b += 2; g.rod[x.s] = 0 }
  if (g.trap?.[x.s]?.[li]) { change(g, x, -g.trap[x.s][li]); g.trap[x.s][li] = 0 }
  if (g.dbl?.[x.s] && x.id !== 'caller') { x.b += Math.max(0, power(g, li, x)); g.dbl[x.s] = 0 }
  if (g.dblAt && g.dblAt[x.s] != null && x.id !== 'anemone') { if (g.dblAt[x.s] === li) x.b += Math.max(0, power(g, li, x)); g.dblAt[x.s] = null }
  g.played[x.s].push(x.id);
}
function startReveal(g) { flushDraw(g); g.first = firstSide(g); g.phase = 'reveal' }
// the cards to reveal, in order. A card can disappear before its turn, so look each one up when you get to it
const revealOrder = g => [g.first, other(g.first)].flatMap(s => g.queue.filter(q => q.s === s && !q.mv));
const findPlayed = (g, q) => g.locs[q.li].cards[q.s].find(y => y.k === q.k);
function endOfTurn(g) {
  for (const li of ALL) if (place(g, li).endPlace) place(g, li).endPlace(g, li);
  for (const li of ALL) for (const s of SIDES) for (const y of shown(g, li, s)) { if (place(g, li).end) place(g, li).end(g, y); if (does(y).end) does(y).end(g, y, li) }
  const hop = ALL.flatMap(li => SIDES.flatMap(s => shown(g, li, s).filter(y => does(y).hops && !y.mv && total(g, li, s) < total(g, li, other(s))).map(y => [y, li])));
  for (const [y, li] of hop) { const o = roomElsewhere(g, li, y.s); if (o.length) { y.mv = 1; move(g, y, li, pick(o)) } }
}
function closeTurn(g) { g.queue = []; g.rod = {}; g.cubes *= 2 ** g.pend; g.pend = 0 }
// who wins: most places, then most power in total, else a draw. left = the side that ebbed away, if any
function result(g, left) {
  const rows = g.locs.map((L, li) => ({ id: L.id, p: total(g, li, 'p'), a: total(g, li, 'a') }));
  const wp = rows.filter(r => r.p > r.a).length, wa = rows.filter(r => r.a > r.p).length, d = wp - wa || sum(rows, r => r.p - r.a);
  const win = left ? other(left) : d > 0 ? 'p' : d < 0 ? 'a' : 'd';
  return { res: { win, ret: left || null, rows, wp, wa }, cubes: left ? g.cubes : win === 'd' ? 0 : g.cubes * 2 ** g.pend };
}
function finish(g, left) { const r = result(g, left); g.phase = 'over'; g.cubes = r.cubes; g.pend = 0; g.res = r.res; return g.res }
// a whole turn at once, without a screen: for tests and simulations
function resolveTurn(g) {
  startReveal(g); for (const q of revealOrder(g)) { const x = findPlayed(g, q); if (x) { reveal(g, x, q.li); g.fxq = [] } }
  endOfTurn(g); closeTurn(g); if (g.turn >= lastTurn(g)) finish(g); else startTurn(g);
}

root.WTRules = { env, IDS, CARD, PLACE, SIDES, other, pick, shuffle, placeId, shown, capacity, hasRoom, power, total, winning, lastTurn, finalPearls, cost, allowed, safe, muted, strongest, enemyPlays, firstSide,
  change, draw, move, destroy, discard, newMatch, randomPlaces, startTurn, flushDraw, playCard, takeBack, glide, applyPlays, reveal, startReveal, revealOrder, findPlayed, endOfTurn, closeTurn, result, finish, resolveTurn };
if (typeof module !== 'undefined') module.exports = root.WTRules;
})(typeof window !== 'undefined' ? window : globalThis);
