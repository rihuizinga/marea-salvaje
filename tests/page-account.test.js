// Accounts, against a stand-in for Firebase. This does not test the real Firebase service.
const test = require('node:test'), { equal, ok, deepEqual } = require('node:assert/strict'), { open } = require('./page-helpers.js');
const MAIL = 'a@test.dev', ID = 'u_' + MAIL;
function firebase() {
  const users = {}, docs = {}, H = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
  const setup = async c => { await c.addInitScript(() => { window.__FB = { key: 'k', project: 'demo' } }); await c.route(/(identitytoolkit|securetoken|firestore)\.googleapis\.com/, r => {
    const q = r.request(), u = q.url(), say = (status, o) => r.fulfill({ status, headers: H, contentType: 'application/json', body: JSON.stringify(o) }), no = m => say(400, { error: { message: m } });
    if (q.method() === 'OPTIONS') return r.fulfill({ status: 204, headers: H });
    if (u.includes('accounts:')) { const x = q.postDataJSON(), m = u.match(/accounts:(\w+)/)[1], yes = e => say(200, { localId: 'u_' + e, email: e, idToken: 't_' + e, refreshToken: 'r', expiresIn: '3600' });
      if (m === 'signUp') { if (users[x.email]) return no('EMAIL_EXISTS'); users[x.email] = x.password; return yes(x.email) }
      if (m === 'signInWithPassword') return x.password && users[x.email] === x.password ? yes(x.email) : no('INVALID_LOGIN_CREDENTIALS');
      if (m === 'delete') delete users[x.idToken.slice(2)]; return say(200, {}) }
    const id = decodeURIComponent(u.split('/saves/')[1].split('?')[0]); if (q.headers().authorization !== 'Bearer ' + id.replace('u_', 't_')) return say(403, { error: { message: 'denied' } });
    if (q.method() === 'PATCH') { docs[id] = q.postDataJSON(); return say(200, {}) } if (q.method() === 'DELETE') { delete docs[id]; return say(200, {}) } return docs[id] ? say(200, docs[id]) : say(404, { error: { message: 'nf' } }) }) };
  return { users, docs, setup, cloud: () => docs[ID] && JSON.parse(docs[ID].fields.data.stringValue) };
}
const fill = async (p, pass) => { await p.fill('#acf [name=email]', MAIL); await p.fill('#acf [name=password]', pass); await p.click('#acf .btn') };
const says = (w, p) => w.until(p, () => document.querySelector('#acb .ace')?.textContent.trim());
const saved = async (f, coins) => { for (let i = 0; i < 100 && f.cloud()?.coins !== coins; i++) await new Promise(r => setTimeout(r, 100)); equal(f.cloud()?.coins, coins) };

test('create an account, save by itself, sign in on a second phone, delete', async t => {
  const w = await open(t), f = firebase(), a = await w.phone(f.setup); await a.goto(w.url); await w.known(a, 'Ana', { coins: 333 }); await a.waitForSelector('#acf');
  await fill(a, 'short'); await says(w, a); deepEqual(f.users, {}); await fill(a, 'longenough1'); await saved(f, 333);
  await a.evaluate(() => { __t.save.coins = 400; __t.persist() }); await saved(f, 400);
  const b = await w.phone(f.setup); await b.goto(w.url); await b.click('#obhave'); await fill(b, 'wrongpass1'); await says(w, b); await fill(b, 'longenough1'); await w.until(b, () => window.__t && __t.save.name === 'Ana' && __t.save.coins === 400 && !document.querySelector('#ob.on'));
  // someone with other progress is asked first, and the account isn't overwritten
  const c = await w.phone(f.setup); await c.goto(w.url); await w.known(c, 'Carl', { coins: 5 }); await c.waitForSelector('#acf'); await fill(c, 'longenough1'); await says(w, c); await c.click('[data-ac=flip]'); await fill(c, 'longenough1'); await c.waitForSelector('[data-ac=load]'); equal(f.cloud().name, 'Ana'); await c.click('[data-ac=load]'); await w.until(c, () => window.__t && __t.save.name === 'Ana');
  await c.evaluate(() => document.querySelector('#setm').classList.add('on')); await c.click('#setac'); await c.click('[data-ac=del]'); await c.click('[data-ac=del]'); for (let i = 0; i < 50 && (f.docs[ID] || f.users[MAIL]); i++) await c.waitForTimeout(100); deepEqual([f.users, f.docs], [{}, {}]); deepEqual(w.errors, []);
});
