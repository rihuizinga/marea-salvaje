// Plays games with fixed dice and keeps a short fingerprint of every turn. node tests/golden.js records them again.
const fs = require('fs'), path = require('path'), { R, dice } = require('./helpers.js'), B = require('../js/bot.js');
const FILE = path.join(__dirname, 'golden.json');
const order = v => (Array.isArray(v) ? v.map(order) : v && typeof v === 'object' ? Object.fromEntries(Object.keys(v).sort().map(k => [k, order(v[k])])) : v);
function recordGame(seed) {
  const roll = R.env.random = dice(seed), deck = () => R.shuffle(R.IDS.slice()).slice(0, 12).map(id => ({ id, lv: 1 }));
  const g = R.newMatch({ places: R.randomPlaces(), sides: { p: deck(), a: deck() } }), skill = [Math.floor(roll() * 9), Math.floor(roll() * 9)]; let h = 2166136261;
  R.startTurn(g); while (g.phase !== 'over') { B.takeTurn(g, 'p', skill[0]); B.takeTurn(g, 'a', skill[1]); R.resolveTurn(g); for (const ch of JSON.stringify(order(g))) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) }
  return (h >>> 0).toString(36) + g.res.win;
}
const golden = fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE)) : { games: {} };
if (require.main === module) { const games = {}; for (let i = 1; i <= 1000; i++) games[i] = recordGame(i); fs.writeFileSync(FILE, JSON.stringify({ games }) + '\n'); console.log('recorded 1000 games; different from before:', Object.keys(games).filter(k => golden.games[k] !== games[k]).length) }
module.exports = { recordGame, golden };
