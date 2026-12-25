// Opens the real game in a browser, phone sized. The page is served from this folder with one extra line, so a test can look inside.
const http = require('http'), fs = require('fs'), path = require('path');
let pw; try { pw = require('playwright') } catch (e) { throw Error('Playwright is missing. Run: npm install && npx playwright install chromium') }
const ROOT = path.join(__dirname, '..'), TYPES = { html: 'text/html', js: 'text/javascript', webp: 'image/webp', webmanifest: 'application/json' };
const INSIDE = 'window.__t={' + 'g save persist place endTurn show newGame packSave b64 busy waiting cur unplay moveRay snapClick retreatClick'.split(' ').map(n => `get ${n}(){return ${n}}`).join() + '};';

async function open(t) {
  const missing = [], server = http.createServer((q, r) => {
    const f = path.join(ROOT, decodeURIComponent(new URL(q.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
    if (!f.startsWith(ROOT) || !fs.existsSync(f)) { missing.push(q.url); r.writeHead(404); return r.end() }
    let body = fs.readFileSync(f); if (f.endsWith('index.html')) { body = body.toString(); const at = '\nlet g=null,stable=null'; if (body.split(at).length !== 2) throw Error('index.html changed: the test no longer knows where to look inside'); body = body.replace(at, '\n' + INSIDE + at).replace("const FB={key:'',project:''}", "const FB=window.__FB||{key:'',project:''}") }
    r.writeHead(200, { 'content-type': TYPES[f.split('.').pop()] || 'text/plain' }); r.end(body) }).listen(0);
  await new Promise(ok => server.once('listening', ok));
  const url = `http://localhost:${server.address().port}/`, browser = await pw.chromium.launch(), errors = [];
  t.after(async () => { await browser.close(); server.close() });
  // a new phone, with nothing saved. No internet: only this folder
  async function phone(setup) {
    const c = await browser.newContext({ ...pw.devices['iPhone 13'], deviceScaleFactor: 1 }); await c.route(u => u.hostname !== 'localhost', r => r.abort());
    if (setup) await setup(c); const p = await c.newPage(); p.on('pageerror', e => errors.push(e.message)); p.setDefaultTimeout(15000); return p;
  }
  const until = (p, f, arg, ms = 20000) => p.waitForFunction(f, arg, { timeout: ms, polling: 50 });
  // a player who has played before
  const known = (p, name, more = {}) => p.evaluate(([name, more]) => { Object.assign(__t.save, { ob: true, tut: false, name, games: 3 }, more); __t.persist(); document.querySelector('#ob').classList.remove('on'); __t.show('home') }, [name, more]);
  // plays whatever fits and ends the turn
  const turn = p => p.evaluate(() => { const g = __t.g, me = g.who && window.__side || 'p'; for (const x of g.hand[me].slice()) for (let li = 0; li < 3; li++) if (g.hand[me].includes(x)) __t.place(x.k, li, true); __t.endTurn() });
  // new cards are shown big until you tap: tap
  const tapNewCards = p => p.evaluate(() => { setInterval(() => document.querySelector('#zoom.on #zx')?.click(), 200) });
  const ready = (p, n) => until(p, n => __t.g && (__t.g.phase === 'over' || (__t.g.turn >= n && __t.g.phase === 'play' && !__t.g.pdraw && !__t.busy)), n);
  return { url, phone, until, known, turn, tapNewCards, ready, errors, missing };
}
module.exports = { open };
