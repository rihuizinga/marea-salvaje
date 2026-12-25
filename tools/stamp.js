// Gives js/*.js a new address in index.html whenever their content changes, so a phone never mixes an old rules file with a new page.
// node tools/stamp.js   (add --check to only look)
const fs = require('fs'), path = require('path'), crypto = require('crypto');
const root = path.join(__dirname, '..'), file = path.join(root, 'index.html'), html = fs.readFileSync(file, 'utf8');
const out = html.replace(/src="(js\/[\w-]+\.js)\?v=\w*"/g, (_, f) => `src="${f}?v=${crypto.createHash('sha256').update(fs.readFileSync(path.join(root, f))).digest('hex').slice(0, 8)}"`);
if (process.argv.includes('--check')) { if (out !== html) { console.error('index.html points to old versions of js/. Run: npm run stamp'); process.exit(1) } }
else { fs.writeFileSync(file, out); console.log(out === html ? 'already up to date' : 'updated') }
