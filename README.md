# Dicety

*Formerly Die Tomorrow. The repository, web address and storage keys keep the old name so links and saved scores still work.*

Play today. Plan tomorrow. A dice strategy game in plain HTML, CSS, SVG and JavaScript, with no build step and no dependencies.

**[Play](https://brijeshgor-cpu.github.io/die-tomorrow/)** or read the **[illustrated guide](https://brijeshgor-cpu.github.io/die-tomorrow/www/guide.html)**.

    npm start            # serve www/ (ES modules need a server, not a double-clicked file)
    npm test             # rules, daily determinism, records
    npm run simulate     # 10,000 games per strategy; add "-- 10000 --mode endless" for Endless
    node sim/rush.js     # how long Rush lasts at different thinking speeds
    node test/browser.cjs http://localhost:3000/   # full playthroughs (needs Playwright)

| Path | Role |
|---|---|
| `www/js/engine.js` | Rules. Plain JSON state, no DOM, clock or storage |
| `www/js/objectives.js` | The 76 objectives (48 originals, 28 variations) and legal-placement tables |
| `www/js/details.js` | Card explanations shown on tap; examples are checked by tests |
| `www/js/history.js` | Version history shown in Settings; `npm run changelog` writes `CHANGELOG.md` from it |
| `www/guide.html`, `www/guide/` | How-to-play guide. `test/guide-shots.cjs` retakes its screenshots after a visual change, and `test/guide.py` builds the page from them |
| `www/js/rng.js` | Seeded randomness |
| `www/js/planner.js` | Computer players, also used for Practice hints |
| `www/js/game.js`, `tutorial.js`, `screens.js` | Interface |
| `www/js/store.js`, `stats.js` | Saving, records, milestones |
| `sim/` | Simulator and price calculator |
| `docs/app-store-icon-1024.png` | Square, opaque icon for an App Store listing |
| `docs/BALANCE.md` | Simulation results and balancing changes |

**Changing rules, points or the objective pool changes past and present daily puzzles.** A pinned test fails when that happens; release such changes at a day boundary. Raise `VERSION` in `www/sw.js` with every release so offline copies update, and add an entry to `history.js`.

**GitHub Pages** serves the root of `main`; `index.html` there forwards to `www/`. Every push to `main` goes live: https://brijeshgor-cpu.github.io/die-tomorrow/

**iOS packaging.** `www/` is self-contained with relative paths, so it can be used as Capacitor's `webDir` unchanged. Data is in `localStorage`; iOS may clear that for web views, so move `store.js` to native storage before an App Store release.

Fonts: Fredoka and Red Hat Text (SIL Open Font License, `www/fonts/OFL.txt`).
