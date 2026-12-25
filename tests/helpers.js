// Sets up a small board, so a test reads like the text on the card.
const R = require('../js/rules.js'), { CARDS } = require('../js/cards.js');
// dice that always give the same numbers for the same seed
function dice(seed) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }
let k = 1;
const make = (word, s, rev) => { const [id, b] = word.split('+'); if (!CARDS[id]) throw Error('no card called ' + id); return { k: k++, id, s, b: +(b || 0), rev, lv: 1 } };
const row = (t, s, rev) => (t || '').split(' ').filter(Boolean).map(w => make(w, s, rev));

/* board({ mine: ['fox knight', '', 'ox'], foe: ['seal'], hand: 'mole', foeHand, deck (top card last), foeDeck, turn, places: 'bridge meadow cave', energy })
   'seal+2' is a seal that gained 2 power. */
function board(o = {}) {
  R.env.random = dice(o.seed || 1); R.env.note = () => {}; R.env.ownDeck = () => null;
  const places = (o.places || 'meadow meadow meadow').split(' '), e = o.energy ?? 9;
  return { turn: o.turn ?? 4, phase: 'play', cubes: 1, pend: 0, uid: 1000, queue: [], fxq: [], first: 'p', tb: 'p', res: null, played: { p: [], a: [] }, snapped: { p: false, a: false }, en: { p: e, a: e },
    locs: [0, 1, 2].map(i => ({ id: places[i], cards: { p: row(o.mine?.[i], 'p', true), a: row(o.foe?.[i], 'a', true) } })),
    hand: { p: row(o.hand, 'p'), a: row(o.foeHand, 'a') }, deck: { p: row(o.deck, 'p'), a: row(o.foeDeck, 'a') } };
}
// play a card and reveal it at once. The other side's cards of this turn: played(g, 'id', place, 'a') first
function played(g, id, li = 0, s = 'p') {
  const x = make(id, s, false); g.hand[s].push(x); const why = R.playCard(g, s, x.k, li); if (why) throw Error(`${id} can't be played: ${why}`);
  R.reveal(g, x, li); return x;
}
const seen = (g, li, s) => R.shown(g, li, s).map(y => `${y.id} ${R.power(g, li, y)}`).join(', ');   // 'fox 2, ox 4'
const names = a => a.map(y => y.id).join(' ');
const extra = a => a.map(y => y.b).join(' ');
const total = a => a.reduce((t, y) => t + y.b, 0);
module.exports = { R, CARDS, dice, board, played, seen, names, extra, total };
