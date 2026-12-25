/* Wild Tide: the computer opponent. Only decides; the rules are in rules.js. It never looks at your hand or at your hidden cards. */
(function (root) {
'use strict';
const R = root.WTRules || require('./rules.js');
const { CARDS, PLACES } = root.WTCards || require('./cards.js');
const ALL = [0, 1, 2], cards = t => t.split(' '), random = () => R.env.random();

// skill 0 = your first games, then one step per tier (Recruit 1 ... Legend 8)
// from/to: the skill levels that use this deck. Order and strength were measured by simulating games
const DECKS = [
  { from: 0, to: 1, d: cards('sprout crab knight frog toad ivy twincrab tortoise elder lion oak kraken') },               // saplings: small and simple
  { from: 0, to: 2, d: cards('sprout crab knight frog toad ivy tortoise elder lion oak seer twincrab') },                 // garden: small cards that grow together
  { from: 1, to: 2, d: cards('moth fox bee lurker eel golem ox squid shark drake thunderbird leviathan') },               // hunters: goes after your cards
  { from: 2, to: 3, d: cards('crab sprout bottle frog owl keeper heron tortoise eagle bell oak golem') },                 // tide pool: a bit of everything
  { from: 3, to: 4, d: cards('mole hopper frog owl pearl diver gull heron ox siren oak seer') },                          // shoal: draws and strengthens its hand
  { from: 4, to: 5, d: cards('wisp moth seal ray heron eagle troll drum angler whalesong leviathan colossus') },          // big fish: high power
  { from: 5, to: 6, d: cards('wisp hopper guardian keeper pearl diver piper siren riptide troll phoenix leviathan') },    // rising swell: a stronger hand every turn
  { from: 5, to: 6, d: cards('moth hare fox seal gull eel eagle ox drake whalesong whale leviathan') },                   // cold current: weakens you, then lands big cards
  { from: 6, to: 7, d: cards('hare leech bee captain eel gull ox wolf bell squid drake whale') },                         // undertow: makes your cards weaker
  { from: 7, to: 7, d: cards('hare moth leech seal gull eel eagle ox bell drake whalesong leviathan') },                  // riptide: weakens and outgrows
  { from: 7, to: 8, d: cards('wisp moth seal ray nest heron eagle drum troll whalesong leviathan whale') },               // deep sea: only heavy hitters
  { from: 8, to: 8, d: cards('hopper crab seal pearl ray diver piper siren riptide phoenix whalesong leviathan') },       // spring tide: a stronger hand and big finishers
  { from: 8, to: 8, d: cards('hopper crab seal pearl ray nest heron siren drum phoenix whalesong leviathan') },           // giants: the toughest deck
];
// one per skill: noise = how often it misjudges, skip = chance to forget a card, tries = how many plans it compares
const SKILL = [[14, .34, 1], [9, .18, 1], [6, .08, 1], [4, .03, 1], [3, 0, 2], [2.5, 0, 5], [2, 0, 12], [1.5, 0, 30], [1, 0, 60]];

function deckFor(sk) {
  const d = [...new Set(R.pick(DECKS.filter(b => sk >= b.from && sk <= b.to)).d)].filter(id => R.IDS.includes(id));
  const rest = R.shuffle(R.IDS.filter(id => !d.includes(id))); while (d.length < 12 && rest.length) d.push(rest.pop());
  return d.slice(0, 12);
}

/* How much extra a card is worth at a place, in points of power. v:
   g, li, x (the card), S (its side), here (cards of ours, hidden ones too), mine / foes (revealed), left (energy after playing it) */
const c0 = y => CARDS[y.id].c, late = (yes, no) => v => (v.mine.length ? yes : no), vs = (yes, no = 0) => v => (v.foes.length ? yes : no);
const each = n => v => v.here.length * n, foe = n => v => v.foes.length * n, flat = n => () => n, played = v => v.g.queue.filter(q => q.s === v.S).length * 1.5;
const WORTH = {
  knight: each(1.5), lion: each(1.5), oak: each(1.5), troll: each(-1.5), drum: each(-1.5),
  captain: foe(1.5), drake: foe(1.5), bee: foe(1.5), fox: foe(1.5), whale: foe(1.5), shark: foe(1.5), squid: foe(1.5), eel: foe(1.5), parrot: foe(1.5), monkey: foe(1.5), wolf: foe(1.5),
  lurker: vs(2, -1), angler: vs(2, -1), clam: vs(2, -1), ray: vs(2, -1),
  mirrorjelly: late(3, -5), undertow: late(1, -4), countess: late(2, -4), gguard: late(1, -1), wsprite: late(1, -1), sage: late(1, -1),
  guardian: flat(1), hopper: flat(1), keeper: flat(1), siren: flat(1), merchant: flat(1), stargazer: flat(1), teller: flat(1), eye: flat(1), rogue: flat(1), hare: flat(1),
  lsprite: played, stormcaller: played,
  tortoise: v => v.here.length + v.foes.length,
  ox: v => v.foes.filter(y => c0(y) <= 3).length * 2,
  moth: v => { const t = R.strongest(v.g, v.li, v.foes); return t ? Math.min(6, R.power(v.g, v.li, t)) - 2 : -4 },
  bell: v => v.foes.length * 1.5 + (6 - v.g.turn),
  heron: v => (v.here.length ? 0 : 4),
  abyss: v => (v.mine.length ? v.mine.length * 2 - 2 : -4),
  riptide: v => v.g.hand[v.S].filter(y => y !== v.x && c0(y) >= 4).length,
  hermit: v => v.mine.length,
  golem: v => { const w = [...v.mine, ...v.foes].sort((a, b) => R.power(v.g, v.li, a) - R.power(v.g, v.li, b))[0]; return !w ? -3 : w.s === v.S ? -4 : 3 },
  echo: v => (v.g.turn >= R.lastTurn(v.g) - 1 ? 2 : 0),
  thunderbird: v => (v.left === 0 ? 3 : 0),
  raven: v => ((v.g.lost || {})[v.S] ? 2 : -3),
  ivy: v => (R.capacity(v.g, v.li) - v.here.length - 1) * 1.2,
  elder: v => v.mine.filter(y => R.power(v.g, v.li, y) === 1).length * 1.5,
  coven: v => (v.g.chg || 0) * 1.5,
  owl: v => (v.g.allRev ? -1 : 2),
  dancer: v => ((v.g.dsc || {})[v.S] || 0) * 1.5,
  squire: v => (v.g.hand[v.S].length > 2 ? 1 : -2),
  whalesong: v => (v.foes.length < R.capacity(v.g, v.li) ? 2 : 0),
  petrel: v => (v.foes.length < R.capacity(v.g, v.li) ? 1 : -4),
  pearl: v => (R.lastTurn(v.g) - v.g.turn) * .5,
  moonjelly: v => (v.mine.some(y => (R.CARD[y.id] || {}).play) ? 3 : -4),
  ghostship: v => (v.g.dest || 0) * 2 - 2,
};
const worth = (g, x, li, S, left) => (WORTH[x.id] ? WORTH[x.id]({ g, x, li, S, left, here: g.locs[li].cards[S], mine: R.shown(g, li, S), foes: R.shown(g, li, R.other(S)) }) : 0);
// what the place itself adds to a card played there now
function placeBonus(g, li, c, empty) {
  const id = R.placeId(g, li), P = R.PLACE[id];
  return (P && P.power ? P.power(c) : 0) + (id === 'forge' && c <= 3 ? 2 : 0) + (id === 'light' && empty ? 3 : 0) + (id === 'shrine' && g.turn === 6 ? 3 : 0);
}

// one possible turn, and how good the board looks after it
function plan(g, S, sk) {
  const [noise, skip] = SKILL[sk], T = R.other(S), add = [0, 0, 0], count = g.locs.map(L => L.cards[S].length), lead = ALL.map(li => R.total(g, li, S) - R.total(g, li, T));
  let energy = g.en[S], used = 0; const moves = [];
  const hand = g.hand[S].slice(), later = (a, b) => c0(b) - c0(a) + (random() - .5) * (sk >= 4 ? 6 : 1.6) > 0;
  // expensive cards first, more or less. Not Array.sort: that rolls a different number of dice in every browser
  for (let i = 1; i < hand.length; i++) for (let j = i; j > 0 && later(hand[j - 1], hand[j]); j--) [hand[j - 1], hand[j]] = [hand[j], hand[j - 1]];
  for (const x of hand) {
    const c = R.cost(g, x, S); if (c > energy || random() < skip) continue;
    let best = -1, top = -1e9, gain = 0;
    for (const li of ALL) {
      if (count[li] >= R.capacity(g, li) || !R.allowed(g, li, x.id, S)) continue;
      const before = lead[li] + add[li], pow = CARDS[x.id].p + (x.b | 0) + placeBonus(g, li, c0(x), !count[li]), after = before + pow, extra = worth(g, x, li, S, energy - c);
      let s = random() * noise + extra;
      if (before <= 0 && after > 0) s += 10;                 // takes the lead
      if (before > 0) s += before < 6 ? 4 : -6;              // protects a small lead, doesn't pile onto a big one
      if (after < -12) s -= 8;                               // hopeless
      if (after <= 0 && after > -8) s += 3;                  // comes close
      if (s > top) { top = s; best = li; gain = pow + Math.max(-4, Math.min(6, extra)) * .6 }
    }
    if (best >= 0) { moves.push({ x, li: best }); add[best] += gain; count[best]++; energy -= c; used += c }
  }
  // the chance to win two of the three places
  const spread = 2 + (R.lastTurn(g) - g.turn) * 1.6, [a, b, c] = lead.map((l, i) => 1 / (1 + Math.exp(-(l + add[i]) / spread)));
  const value = a * b * c + a * b * (1 - c) + a * (1 - b) * c + (1 - a) * b * c + used * .004;
  return { moves, value: Math.round(value * 1e9) / 1e9 };   // rounded, because browsers differ in the last digit
}
function takeTurn(g, S, sk) {
  let best = null; for (let i = 0; i < SKILL[sk][2]; i++) { const p = plan(g, S, sk); if (!best || p.value > best.value) best = p }
  for (const { x, li } of best.moves) R.playCard(g, S, x.k, li);
}

// High Tide. At the start of a turn: '' | 'raise' | 'leave'
function stakes(g, sk) {
  if (g.turn < 2 || sk < 1) return '';
  const w = R.winning(g), ahead = ALL.reduce((s, li) => s + R.total(g, li, 'a') - R.total(g, li, 'p'), 0);
  if (!g.snapped.a && g.turn >= 3 && w.a >= 2 && ahead > 4 && random() < .15 + sk * .06) return 'raise';
  if (sk >= 2 && g.turn >= 5 && w.p >= 2 && ahead < -10 && R.finalPearls(g) >= 4 && random() < .5) return 'leave';
  return '';
}
// and right after you call High Tide
function answer(g, sk) {
  const w = R.winning(g); if (sk < 1) return '';
  if (g.turn >= 3 && w.p >= 2 && w.p > w.a && random() < .45) return 'leave';
  return !g.snapped.a && w.a >= 2 && random() < .4 ? 'raise' : '';
}
function raise(g, s) { if (g.snapped[s]) return false; g.snapped[s] = true; g.pend++; return true }

root.WTBot = { DECKS, SKILL, deckFor, takeTurn, stakes, answer, raise };
if (typeof module !== 'undefined') module.exports = root.WTBot;
})(typeof window !== 'undefined' ? window : globalThis);
