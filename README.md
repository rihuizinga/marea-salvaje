# Wild Tide

A simple card battle game for the browser, in English and Spanish. Play cards at three places over six turns, and win two of the three places by having more power there.

- 102 cards and 30 places. Each card shows icons for what it does (⚡ when played, ∞ always, ⌛ end of turn), and many cards have an opposite card. 20 cards are earnable: upgrade cards to raise your **collection level**, or climb a **tier**, to unlock them.
- A game lasts six turns (seven at Endless tide), and one place is revealed each turn, left to right. Each player can have up to 4 cards at a place.
- **High Tide** doubles the pearls at stake at the end of the turn, and each player can call it once. The last turn doubles them again. **Ebb away** ends the game and you lose only the pearls at stake now.
- Pearls set your tier, from Recruit to Legend, and each new tier gives you a card and coins. Wins earn coins and boosts. Spend them to upgrade a card's look: frame break, 3D depth, animated, shine and gold.
- **Friends**: everyone gets a 6-letter friend code. You can add a friend by code or share link, or after an online game. Then you can challenge friends who have the game open, and see a leaderboard of you and your friends. Friend info travels directly between players through PeerJS, so this leaderboard covers only your friends. A worldwide leaderboard would need a server.
- **Play a friend online**: one player creates a game and shares the 5-letter code or the invite link. Players connect directly with each other through PeerJS (`peerjs.min.js`, MIT licence, see `PEERJS-LICENSE`), using its free public connection service. No server of your own is needed.
- Sounds are made in the browser, so there are no sound files. Vibration works on Android, and on iPhone with iOS 18 or later. Both can be turned off on the home screen.

There’s no build step. The page (`index.html`) loads three small files: `js/cards.js` (names, numbers and texts), `js/rules.js` (what every card and place does) and `js/bot.js` (the computer opponent). Progress is saved in each player’s browser, and can be moved with a private link or an account.

## Put it on GitHub Pages (account: rihuizinga)

1. Sign in to github.com as **rihuizinga**.
2. Go to https://github.com/new, name the repository `marea-salvaje`, set it to **Public**, and click **Create repository**.
3. On the new repo page, click **uploading an existing file**. Drag in `index.html`, the `js` and `art` folders, `privacy.html`, `manifest.webmanifest`, `peerjs.min.js`, `PEERJS-LICENSE`, `README.md` and `.nojekyll`, then click **Commit changes**.
   (`.nojekyll` is hidden on Mac and Windows. You can skip it, because the site works without it.)
4. Open **Settings → Pages**. Under **Build and deployment**, set Source to **Deploy from a branch**, Branch to **main** and folder to **/ (root)**, then click **Save**.
5. After a minute or two the game is live at **https://rihuizinga.github.io/marea-salvaje/**

### Or with the command line

```bash
cd marea-salvaje
git init -b main
git add .
git commit -m "Wild Tide card game"
git remote add origin https://github.com/rihuizinga/marea-salvaje.git
git push -u origin main
```
Then do step 4 above.

Check that git is signed in as rihuizinga and not a work account: `git config user.email` sets the commit author, and the push uses whatever GitHub login your computer has saved.

## Change and test the game

You need [Node](https://nodejs.org) 22 or later. Once: `npm install && npx playwright install chromium`.

- `npm test` runs everything: every card and place against its text, whole matches, 1,000 recorded games, the computer's difficulty, and the real page in a phone-sized browser (first game, private link, accounts and online play with a stand-in connection).
- `npm run test:rules` runs only the rules and takes a few seconds.
- After changing a file in `js/`, run `npm run stamp`. It updates the version in `index.html`, so phones don't mix old and new files.
- After changing a rule on purpose, run `npm run golden` to record the 1,000 games again.
- New card: add it at the end of `js/cards.js`, add what it does to `js/rules.js`, its pictures to `index.html`, and a test to `tests/cards.test.js`.

GitHub runs the tests on every change (Actions tab). To publish only when they pass, set **Settings → Pages → Source** to **GitHub Actions**.

## Turn on accounts (optional)

Without this, players can keep their progress with a private link (Settings → Save my progress). With it, they can create an account with email and password, and their progress is saved online.

1. Go to https://console.firebase.google.com with a **personal** Google account and create a project. The free Spark plan is enough. You can skip Google Analytics.
2. **Build → Authentication → Get started → Email/Password**: switch it on.
3. **Build → Firestore Database → Create database**: pick a location near your players and start in production mode.
4. On the **Rules** tab, paste this and click **Publish**. It makes every save readable and writable only by its own player:

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {
    match /saves/{uid} {
      allow read, delete: if request.auth != null && request.auth.uid == uid;
      allow create, update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.keys().hasOnly(['data', 'at'])
        && request.resource.data.data is string
        && request.resource.data.data.size() < 200000;
    }
  }
}
```

5. **Project settings → General → Your apps → Web app**: register an app and copy `apiKey` and `projectId` into `const FB={key:'',project:''}` in `index.html`. Both values are public by design.
6. The privacy note is in `privacy.html` (English and Spanish), linked from Settings and the sign-up form. Update it, and its date, when the game starts storing or sharing anything new.
