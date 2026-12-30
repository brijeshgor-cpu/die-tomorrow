// Retakes the screenshots in www/guide/ by playing the real game.
//   node test/guide-shots.cjs http://localhost:8123/ shots > shots/pins.json && python3 test/guide.py shots
const { chromium } = require('playwright');
const [url, out] = process.argv.slice(2);

(async () => {
  const b = await chromium.launch();
  const c = await b.newContext({ viewport: { width: 390, height: 745 }, deviceScaleFactor: 2, hasTouch: true, serviceWorkers: 'block' });
  const p = await c.newPage();
  p.on('pageerror', (e) => { throw e; });
  await p.clock.setFixedTime(new Date(2027, 2, 15, 12));      // Monday of week 11, so the year map has a past and a future
  await p.goto(url);
  await p.evaluate(() => { localStorage['die-tomorrow.prefs'] = JSON.stringify({ taught: true, motion: 'off', theme: 'light', sound: false }); });

  const wait = (ms = 350) => p.waitForTimeout(ms);
  const load = async (make, arg) => {
    await p.evaluate(async ([src, arg]) => {
      const E = await import('./js/engine.js'), P = await import('./js/planner.js');
      const g = await (0, eval)(`(${src})`)(E, P, arg);
      g.id = 'guide';
      localStorage['die-tomorrow.games'] = JSON.stringify({ active: g.mode, by: { [g.mode]: g } });
    }, [make.toString(), arg]);
    await p.reload(); await wait(500);
  };
  /** Screenshot from the top of one element to the bottom of another. */
  const snap = async (name, from, to, pad = 10, below = pad) => {
    if (!from) return p.screenshot({ path: `${out}/${name}.png` });
    const r = await p.evaluate(([f, t]) => [document.querySelector(f).getBoundingClientRect().top, document.querySelector(t).getBoundingClientRect().bottom], [from, to]);
    const y = Math.max(0, r[0] - pad), end = Math.min(745, r[1] + below);
    return p.screenshot({ path: `${out}/${name}.png`, clip: { x: 0, y, width: 390, height: end - y } });
  };
  const die = (w) => p.locator(`.die[aria-label^="Die showing ${w},"][data-at=hand]`).first();
  const card = (n) => p.locator('.card', { hasText: n });
  const put = async (w, n, i) => { await die(w).tap(); await card(n).locator('.slot').nth(i).tap(); await wait(120); };
  const keep = async (w, i) => { await die(w).tap(); await p.locator('.keep').nth(i).tap(); await wait(120); };

  await p.reload(); await wait(500);
  await snap('home');

  // One game, three rounds.
  await load((E) => E.newGame({ mode: 'classic', seed: 'guide', script: {
    total: 10, rolls: [[3, 6, 5, 4, 2], [6, 1, 1], [6, 3, 5]],
    cards: [['double', 2], ['highroad', 2], ['mirror', 3], ['valley', 4], ['longclimb', 4], ['lucky', 3], ['poles', 3], ['waltz', 4], ['multiply', 3], ['sunset', 3]].map(([id, life]) => ({ id, life })),
  } }));
  await die('six').tap(); await wait();
  await snap('pick', '.board', '.tray');
  await card('Double Up').locator('.slot').nth(1).tap(); await wait(120);
  await put('three', 'Double Up', 0);
  await put('two', 'Long Climb', 0);
  await keep('five', 0); await keep('four', 1); await wait();
  await snap('save', '.board', '.foot');
  await p.tap('.go'); await wait(1300);

  // Round two: the annotated overview.
  await snap('screen');
  const pins = await p.evaluate(() => {
    const at = (q, fx = 0.5, fy = 0.5, n = 0) => { const r = document.querySelectorAll(q)[n].getBoundingClientRect(); return [(r.left + r.width * fx) / 3.9, (r.top + r.height * fy) / 7.45].map((v) => +v.toFixed(1)); };
    const road = [...document.querySelectorAll('.card')].findIndex((x) => x.textContent.includes('High Road'));
    return { score: at('.score', 0.7), mult: at('.under', 0.93, 0.5), card: at('.card .pts', -0.6, 0.5, 2), left: at('.card .left', 0.85, -1.5, road), dice: at('.die', 1.1, 0.02, 0), keep: at('.tomorrow', 0.49, 0.18), waste: at('.waste', 0.9, 0.1), go: at('.go', 0.95, 0.1) };
  });
  await put('five', 'High Road', 0); await put('four', 'High Road', 1); await put('six', 'High Road', 2);
  await put('one', 'Valley', 1); await wait();
  await snap('score', '.scorebox', '.foot', 1, 10);
  await p.tap('.go'); await wait(1300);

  // Round three: one die saved, so one space is empty; Mirror cannot be finished.
  await snap('gap', '.tray', '.lower', 3, 7);
  await snap('late', '.board', '.board');
  await card('Mirror').tap(); await wait();
  await snap('rules', 'dialog .sheet-in', 'dialog .sheet-in', 24);

  // A finished game, played by the planner. Everything it would unlock is already owned, to keep the picture simple.
  await p.evaluate(async () => { const { CHARMS } = await import('./js/week.js'); localStorage['die-tomorrow.stats'] = JSON.stringify({ v: 2, modes: {}, days: {}, seen: [], earned: ['clay', 'midnight'], charms: CHARMS.map((c) => c.id) }); });
  await load(async (E, P) => {
    const g = E.newGame({ mode: 'classic', seed: 'guide-results' });
    const r = (await import('./js/rng.js')).rng('guide');
    const play = () => {
      const m = P.choose(g, 'planner', r);
      for (const x of m.moves) E.move(g, x.die.id, { at: 'slot', uid: x.uid, i: x.i });
      for (const d of m.waste) E.move(g, d.id, { at: 'waste' });
      m.save.forEach((d, i) => E.move(g, d.id, { at: 'save', i }));
    };
    while (g.round < 10) { play(); E.confirm(g); }
    play();
    return g;
  });
  await p.tap('.go'); await wait(2500);
  await snap('results');

  // The Long Year: a real week, played by the planner until the night or day wanted.
  await p.clock.setFixedTime(new Date(2027, 2, 18, 12));
  const week = async (day, at) => {
    await p.evaluate(async ([day, at]) => {
      const E = await import('./js/engine.js'), P = await import('./js/planner.js'), W = await import('./js/week.js');
      const r = (await import('./js/rng.js')).rng('guide'), run = W.newRun('2027-11', 'guide');
      const pool = W.CHARMS.map((c) => c.id);
      while (!(run.day === day && run.phase === at)) {
        if (run.phase === 'night') { W.dawn(run, run.offer[0] ?? null, run.charms[0]); continue; }
        const g = W.dayGame(run);
        while (!g.over) {
          const m = P.choose(g, 'planner', r);
          for (const x of m.moves) E.move(g, x.die.id, { at: 'slot', uid: x.uid, i: x.i });
          for (const d of m.waste) E.move(g, d.id, { at: 'waste' });
          m.save.forEach((d, i) => E.move(g, d.id, { at: 'save', i }));
          E.confirm(g);
        }
        W.endDay(run, g, pool);
      }
      const weeks = {};
      [1, 2, 4, 5, 6, 7, 9, 10].forEach((n) => { weeks[W.keyFor(2027, n)] = n % 5 ? { tries: 2, wins: 1, best: 1480 + n * 53, suns: 6 } : { tries: 1, wins: 0, best: 900, suns: n / 5 + 2 }; });
      localStorage['die-tomorrow.stats'] = JSON.stringify({ v: 2, modes: {}, days: {}, seen: [], earned: [], charms: pool, weeks });
      localStorage['die-tomorrow.runs'] = JSON.stringify({ [run.key]: run });
      localStorage['die-tomorrow.games'] = JSON.stringify({ active: null, by: {} });
    }, [day, at]);
    await p.reload(); await wait(500);
    await p.tap('[data-go=week]'); await wait(500);
  };
  await week(1, 'night');
  await p.locator('[data-take]').first().tap(); await wait();
  await snap('night');
  await week(4, 'day');
  await snap('week');
  await p.tap('[data-act=play]'); await wait(1300);
  await snap('day', '.scorebox', '.lower', 1, 10);
  await p.locator('.bar .icon').first().tap(); await p.locator('.sheet .plain').last().tap(); await wait();
  await p.tap('[data-go=week]'); await p.tap('[data-act=year]'); await wait();
  await snap('year');
  const { CHARMS } = await p.evaluate(async () => ({ CHARMS: (await import('./js/week.js')).CHARMS.map(({ name, text, how }) => ({ name, text, how })) }));
  console.log(JSON.stringify({ pins, charms: CHARMS }));
  await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
