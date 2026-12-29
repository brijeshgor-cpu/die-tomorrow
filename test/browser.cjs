// End-to-end check in a real browser. Serve www/ first, then:
//   node test/browser.cjs [url] [screenshot folder]
const { chromium } = require('playwright');
const assert = require('node:assert');
const URL_ = process.argv[2] ?? 'http://localhost:8123/', OUT = process.argv[3];
const store = (p, k) => p.evaluate((k) => JSON.parse(localStorage['die-tomorrow.' + k] ?? 'null'), k);
const errors = [];

(async () => {
  const b = await chromium.launch();
  const open = async (w, h, prefs, opts = {}) => {
    const c = await b.newContext({ viewport: { width: w, height: h }, hasTouch: true, serviceWorkers: 'block', ...opts });
    const p = await c.newPage();
    p.on('pageerror', (e) => errors.push(e.stack));
    p.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
    await p.addInitScript((x) => { localStorage['die-tomorrow.prefs'] ??= JSON.stringify(x); }, prefs);
    await p.goto(URL_);
    return p;
  };
  const shot = async (p, n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };
  const active = async (p) => { const s = await store(p, 'games'); return s.by[s.active]; };
  const settle = (p) => p.waitForTimeout(650);

  /** Plays one round through taps, as the planner would. */
  const round = async (p, who = 'planner', tap = true) => {
    const plan = await p.evaluate(async (who) => {
      const { choose } = await import('./js/planner.js');
      const s = JSON.parse(localStorage['die-tomorrow.games']), g = s.by[s.active], c = choose(g, who);
      return { moves: c.moves.map((m) => [m.die.id, m.uid, m.i]), waste: c.waste.map((d) => d.id), done: g.history.length };
    }, who);
    const hit = (sel) => (tap ? p.locator(sel).tap() : p.locator(sel).click());
    for (const [d, u, i] of plan.moves) { await hit(`[data-die="${d}"]`); await hit(`[data-uid="${u}"] [data-i="${i}"]`); }
    for (const d of plan.waste) { await hit(`[data-die="${d}"]`); await hit('.waste'); }
    assert(await p.locator('.go.ready').count(), 'Finish is active once Tomorrow can hold the rest');
    await hit('.go');
    await p.waitForFunction((n) => { const s = JSON.parse(localStorage['die-tomorrow.games']), g = s.by[s.active]; return !g || g.history.length === n + 1; }, plan.done);
    await p.waitForTimeout(900);
  };
  const only = process.env.ONLY?.split(',');
  const run = async (name, f) => { if (only && !only.includes(name)) return; await f(); console.log('ok', name); };

  await Promise.all([
    // Every pair that completes 3, _, _ on Mountain must be accepted, in either order.
    ...[['six', 'four'], ['four', 'two'], ['five', 'four'], ['six', 'five'], ['two', 'four', true]].map(([a, b, backwards], n) => run(`tutorial${n || ''}`, async () => {
      const p = await open(390, 664, {});
      await p.tap('[data-go=classic]');
      await shot(p, 'tut0');
      await p.tap('.go'); await p.waitForTimeout(750); await shot(p, 'tut1');
      const die = (v) => p.locator(`.die[aria-label^="Die showing ${v},"][data-at=hand]`).first();
      const card = (n) => p.locator('.card', { hasText: n });
      await die('five').tap(); await card('Lucky Seven').tap();
      await die('two').tap(); await card('Lucky Seven').tap();
      await die('three').tap(); await card('Mountain').locator('.slot').nth(0).tap();
      await die('six').tap(); await p.locator('.keep').nth(0).tap();
      await die('six').tap(); await p.locator('.keep').nth(1).tap();
      await p.waitForTimeout(300); await shot(p, 'tut2');
      await p.tap('.go'); await p.waitForTimeout(1500); await shot(p, 'tut3');
      await die(a).tap(); await card('Mountain').locator('.slot').nth(backwards ? 2 : 1).tap();
      await die(b).tap(); await card('Mountain').locator('.slot').nth(backwards ? 1 : 2).tap();
      assert.equal(await p.locator('.die[data-at=slot]').count(), 2, `${a} and ${b} finish Mountain`);   // the 3 is now part of the card
      assert((await p.textContent('.coach')).startsWith('Scoring twice in a row pays ×1.25'), 'moves on once Mountain is full');
      await p.locator('.die[data-at=hand]').first().tap(); await p.tap('.waste');
      await shot(p, 'tut5');
      await p.tap('.go'); await p.waitForTimeout(1500); await shot(p, 'tut4');
      await p.tap('[data-close=go]'); await settle(p);
      assert.equal((await active(p)).mode, 'classic');
      assert.equal(await store(p, 'stats'), null, 'tutorial records nothing');
    })),

    // Ignoring all the advice: real rules, undo, Waste, and both sixes played at once.
    run('tutorialfree', async () => {
      const p = await open(390, 745, {});
      await p.tap('[data-go=classic]'); await p.tap('.go'); await p.waitForTimeout(900);
      const die = (v) => p.locator(`.die[aria-label^="Die showing ${v},"][data-at=hand]`).first();
      const card = (n) => p.locator('.card', { hasText: n });
      const inSlots = () => p.locator('.die[data-at=slot]').count();
      await die('three').tap(); await card('High Road').tap(); await p.waitForTimeout(200);
      assert.equal(await p.textContent('.toast'), 'High Road needs a 4, 5 or 6 there.');
      for (const [i, v] of ['six', 'six', 'five'].entries()) { await die(v).tap(); await card('High Road').locator('.slot').nth(i).tap(); }
      assert.equal(await inSlots(), 3, 'both sixes and the five play in round one');
      await p.waitForTimeout(400); await shot(p, 'free1');
      await p.tap('[data-act=undo]'); assert.equal(await inSlots(), 2);
      await die('five').tap(); await card('High Road').locator('.slot').nth(2).tap();
      await die('two').tap(); await p.tap('.waste'); await die('three').tap(); await p.tap('.waste');
      assert((await p.textContent('.coach')).startsWith('Nothing saved'));
      await p.tap('.go'); await p.waitForTimeout(1700); await shot(p, 'free2');
      assert((await p.textContent('.coach')).startsWith('You saved none'));
      assert.equal(await p.locator('.die').count(), 3);
      await die('two').tap(); await p.tap('.waste'); await p.tap('.go'); await p.waitForTimeout(1500);
      assert.equal(await p.locator('[data-close=go]').count(), 1, 'ends after two rounds however it is played');
    }),

    run('classic', async () => {
      const p = await open(390, 745, { taught: true });
      await settle(p); await shot(p, 'home');
      await p.tap('[data-go=classic]'); await settle(p);
      for (let i = 0; i < 4; i++) await round(p);
      await shot(p, 'mid');
      // Interrupt mid-round: placements, dice and board must all come back.
      const legal = await p.evaluate(async () => { const E = await import('./js/engine.js'); const s = JSON.parse(localStorage['die-tomorrow.games']), g = s.by.classic; for (const d of g.dice) { const l = E.legalSlots(g, d.id)[0]; if (l) return [d.id, l.uid, l.i]; } });
      await p.tap(`[data-die="${legal[0]}"]`); await p.tap(`[data-uid="${legal[1]}"] [data-i="${legal[2]}"]`);
      const before = await active(p);
      await p.reload(); await settle(p);
      assert.deepEqual(await active(p), before);
      assert.equal(await p.locator('.die[data-at=slot]').count(), 1);
      await p.tap('[data-act=undo]'); await p.waitForTimeout(300);
      assert.equal(await p.locator('.die[data-at=slot]').count(), 0);
      // Double-tapping Finish must score once.
      for (let i = 4; i < 9; i++) await round(p);
      await shot(p, 'late');
      await round(p); await p.waitForTimeout(1300);
      await shot(p, 'results');
      const s = await store(p, 'stats');
      assert.equal(s.modes.classic.games, 1);
      assert.equal(Number(await p.textContent('.final')), s.modes.classic.best);
      await p.reload(); assert.equal((await store(p, 'stats')).modes.classic.games, 1, 'not counted twice');
      assert(await p.locator('.home').count());
    }),

    run('drag', async () => {
      const p = await open(390, 745, { taught: true, autosave: false });
      await p.tap('[data-go=classic]'); await settle(p);
      const mid = async (sel) => { const r = await p.locator(sel).boundingBox(); return [r.x + r.width / 2, r.y + r.height / 2]; };
      const drag = async (from, to, stop) => { await p.mouse.move(...from); await p.mouse.down(); await p.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 }); await p.mouse.move(to[0] + 9, to[1] + 7, { steps: 5 }); if (stop) await stop(); await p.mouse.up(); await p.waitForTimeout(320); };
      const g = await active(p), ids = g.dice.map((d) => d.id);
      await drag(await mid(`[data-die="${ids[0]}"]`), await mid('[data-keep="1"]'), () => p.waitForTimeout(150).then(() => shot(p, 'dragging')));
      let now = await active(p);
      assert.deepEqual(now.dice[0].loc, { at: 'save', i: 1 });
      const a = await mid(`[data-die="${ids[0]}"]`), k = await mid('[data-keep="1"]');
      assert(Math.hypot(a[0] - k[0], a[1] - k[1]) < 3, 'die rests exactly in its space');
      await drag(await mid(`[data-die="${ids[1]}"]`), await mid('.waste'));
      const l = await p.evaluate(async () => { const E = await import('./js/engine.js'); const g = JSON.parse(localStorage['die-tomorrow.games']).by.classic; for (const d of g.dice.slice(2)) { const l = E.legalSlots(g, d.id)[0]; if (l) return [d.id, l.uid, l.i]; } });
      await drag(await mid(`[data-die="${l[0]}"]`), await mid(`[data-uid="${l[1]}"] [data-i="${l[2]}"]`));
      now = await active(p);
      assert.deepEqual(now.dice.find((d) => d.id === l[0]).loc, { at: 'slot', uid: l[1], i: l[2] });
      await p.waitForTimeout(500);
      const x = await mid(`[data-die="${l[0]}"]`), z = await mid(`[data-uid="${l[1]}"] [data-i="${l[2]}"]`);
      assert(Math.hypot(x[0] - z[0], x[1] - z[1]) < 2, 'die rests exactly in its slot');
      await drag(await mid(`[data-die="${l[0]}"]`), await mid('.tray'));
      assert.equal((await active(p)).dice.find((d) => d.id === l[0]).loc.at, 'hand');
      await drag(await mid(`[data-die="${l[0]}"]`), [195, 20]);               // dropped nowhere
      assert.equal((await active(p)).dice.find((d) => d.id === l[0]).loc.at, 'hand');
      assert.equal(await p.locator('.die').count(), 5);
    }),

    run('rules', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      await p.evaluate(async () => {
        const E = await import('./js/engine.js');
        const cards = ['multiply', 'highroad', 'prime', 'valley', 'checker', 'lucky'].map((id) => ({ id, life: id === 'highroad' ? 1 : 3 }));
        const g = E.newGame({ mode: 'practice', seed: 'x', script: { rolls: [[3, 1, 1, 2, 5]], total: 10, cards } });
        g.id = 'rules';
        localStorage['die-tomorrow.games'] = JSON.stringify({ active: 'practice', by: { practice: g } });
      });
      await p.reload(); await p.waitForTimeout(300);
      const road = p.locator('.card', { hasText: 'High Road' });
      assert.equal(await road.locator('.left').textContent(), 'Can’t finish');
      await p.locator('.die').nth(0).tap(); await road.locator('.slot').first().tap(); await p.waitForTimeout(250);
      assert.equal(await p.textContent('.toast'), 'High Road needs a 4, 5 or 6 there.');
      await shot(p, 'refused');
      await road.tap(); await p.waitForTimeout(200); await shot(p, 'rules');
      assert((await p.textContent('dialog')).includes('5 would fit'));
      await p.tap('dialog .go');
      await p.locator('.die').nth(4).tap(); await road.locator('.slot').first().tap(); await p.waitForTimeout(200);
      assert.equal(await p.locator('.die[data-at=slot]').count(), 1, 'the five goes in');
      await p.locator('.card', { hasText: 'Checkerboard' }).tap(); await p.waitForTimeout(200); await shot(p, 'rules2');
    }),

    run('rush', async () => {
      const p = await open(390, 745, { taught: true });
      await p.tap('[data-go=rush]'); await settle(p); await shot(p, 'rush-intro');
      await p.tap('[data-close=normal]'); await p.waitForTimeout(1300);
      assert.equal((await active(p)).relaxed, false);
      for (let i = 0; i < 3; i++) await round(p);
      await p.waitForTimeout(700); await shot(p, 'rush');
      // Pausing stops the clock and hides the board.
      const time = () => p.textContent('.clock');
      await p.tap('[data-act=pause]'); await p.waitForTimeout(150);
      const held = await time(); await p.waitForTimeout(1600); await shot(p, 'rush-pause');
      assert.equal(await time(), held);
      assert.equal(await p.locator('.board').isVisible(), false);
      assert.equal(await p.locator('.die').first().isVisible(), false);
      await p.tap('[data-close=""].btn'); await p.waitForTimeout(1300);
      assert.notEqual(await time(), held, 'runs again');
      assert.equal(await p.locator('.board').isVisible(), true);
      // Reading a card stops it too, and closing the app comes back paused.
      await p.locator('.card .name').first().tap(); await p.waitForTimeout(200);
      assert.equal(await p.locator('.board').isVisible(), false);
      await p.tap('dialog .go'); await p.waitForTimeout(100);
      await p.reload(); await p.waitForTimeout(300);
      assert.equal(await p.locator('dialog.pause').count(), 1);
      // Sunset with a filled card on the board.
      await p.goto(URL_ + 'manifest.webmanifest');       // off the page first: leaving saves the real clock
      await p.evaluate(() => { const k = 'die-tomorrow.games', s = JSON.parse(localStorage[k]); s.by.rush.clock = 2500; localStorage[k] = JSON.stringify(s); });
      await p.goto(URL_); await p.waitForTimeout(300);
      await p.tap('[data-close=""].btn'); await p.waitForTimeout(900); await shot(p, 'rush-low');
      await p.waitForSelector('.results', { timeout: 9000 }); await p.waitForTimeout(700); await shot(p, 'rush-results');
      const s = await store(p, 'stats');
      assert.equal(s.modes.rush.games, 1);
      assert.equal(Number(await p.textContent('.final')), s.modes.rush.best);
      await p.tap('[data-go=again]'); await p.waitForTimeout(900);
      assert.equal((await active(p)).round, 1);
      await p.tap('[data-act=pause]'); await p.tap('[data-close=home]'); await settle(p); await shot(p, 'rush-home');
      await p.tap('[data-go=stats]'); await p.tap('[data-mode=rush]'); await p.waitForTimeout(200); await shot(p, 'rush-stats');
    }),

    // A whole week with every charm unlocked, then a lost one.
    run('week', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      const run = () => store(p, 'week');
      await p.clock.setFixedTime(new Date(2026, 11, 29, 12)); await p.reload();
      assert((await p.textContent('[data-go=week]')).includes('Week 53, 28 Dec to 3 Jan'));
      await shot(p, 'w-home');
      await p.tap('[data-go=week]'); await shot(p, 'w-monday');
      await p.tap('[data-act=charms]'); await shot(p, 'w-book');
      assert.equal(await p.locator('.held li').count(), 12);
      assert.equal(await p.locator('.held .locked').count(), 6);
      await p.tap('[data-act=back]');
      await p.evaluate(() => { localStorage['die-tomorrow.stats'] = JSON.stringify({ v: 2, modes: {}, days: {}, seen: [], earned: [], charms: ['hot', 'owl', 'second', 'big', 'deep', 'sunrise'] }); });
      await p.reload();
      await p.tap('[data-go=week]');
      const want = ['second', 'deep', 'early'];
      for (let d = 1; d <= 7; d++) {
        if (d > 1) assert.equal((await run()).day, d);
        const fog = d > 1 && (await run()).days[d - 1].fog;
        if (d === 3) await shot(p, 'w-wednesday');
        // Choose what tonight offers, so the awkward charms get tried together.
        if (d > 1 && d < 4) await p.evaluate(([d, w]) => { const k = 'die-tomorrow.week', r = JSON.parse(localStorage[k]); r.charms = w.slice(0, d - 1); localStorage[k] = JSON.stringify(r); }, [d, want]);
        await p.reload(); await p.tap('[data-go=week]');
        await p.tap('[data-act=play]'); await p.waitForTimeout(250);
        if (fog) await shot(p, 'w-fog');
        if (fog) assert(!/\d rounds|Last/.test(await p.textContent('.board')), 'fog hides the rounds left');
        for (let i = 0; i < (d === 7 ? 7 : 5); i++) {
          if (d > 1 && i === 1) {
            const kept = p.locator('.die.kept');
            if (await kept.count()) {
              await kept.first().tap(); await p.waitForTimeout(60);
              const id = await kept.first().getAttribute('data-die'), val = async () => (await active(p)).dice.find((x) => x.id === Number(id)).v, was = await val();
              const by = was < 6 ? 1 : -1;
              if (d === 4) await shot(p, 'w-turn');
              await p.tap(`[data-turn="${by}"]`);
              assert.equal(await val(), was + by);
              await p.tap('[data-act=undo]');
              assert.equal(await val(), was);
              if (await p.locator('.die.sel').count()) await kept.first().tap();
            }
          }
          if (d === 2 && i === 2) { await p.reload(); await p.waitForTimeout(250); assert.equal((await active(p)).round, 3, 'comes back mid-day'); }
          // Reach the target whatever the dice say.
          if (i === 1) { await p.evaluate(() => { const k = 'die-tomorrow.games', s = JSON.parse(localStorage[k]); s.by.week.score = s.by.week.week.target; localStorage[k] = JSON.stringify(s); }); await p.reload(); await p.waitForTimeout(250); }
          if (i === 4 && d === 5) await shot(p, 'w-friday');
          await round(p);
        }
        const r = await run();
        if (d === 7) break;
        assert.equal(r.phase, 'night');
        await p.waitForSelector('.night');
        if (d === 1 || d === 4) await shot(p, `w-night${d}`);
        assert.equal(await p.locator('[data-take]').count(), 3);
        await p.locator('[data-take]').nth(0).tap();
        if (r.charms.length === 3) { assert.equal(await p.locator('.go.ready').count(), 0); await p.locator('[data-drop]').nth(1).tap(); await shot(p, 'w-swap'); }
        await p.tap('[data-act=dawn]');
      }
      await p.waitForSelector('.isbest'); await shot(p, 'w-won');
      assert.equal((await run()).phase, 'won');
      const total = (await run()).scores.reduce((a, b) => a + b, 0);
      assert.deepEqual((await store(p, 'stats')).weeks, { '2026-53': { tries: 1, wins: 1, best: total, days: 7 } });
      await p.tap('[data-act=year]'); await shot(p, 'w-year');
      assert.equal(await p.locator('[data-week]').count(), 53);
      assert.equal(await p.textContent('[data-week="2026-53"] span'), String(total));
      await p.tap('[data-act=back]'); await p.tap('[data-act=back]');
      assert((await p.textContent('[data-go=week]')).endsWith('Won'));
      await p.tap('[data-go=week]'); await shot(p, 'w-replay');
      await p.tap('[data-act=play]'); await p.waitForTimeout(200);
      for (let i = 0; i < 5; i++) await round(p, 'random');
      await p.waitForSelector('.night'); await shot(p, 'w-lost');
      const end = await run();
      assert.equal(end.phase, end.scores[0] >= end.days[0].target ? 'night' : 'lost');
      // The next Monday brings week 1, with last year's weeks still open and an unfinished week still there.
      await p.evaluate(() => { const k = 'die-tomorrow.week', r = JSON.parse(localStorage[k]); Object.assign(r, { phase: 'day', day: 3, scores: [90, 90], carry: [2, 5] }); localStorage[k] = JSON.stringify(r); });
      await p.clock.setFixedTime(new Date(2027, 0, 4, 9)); await p.reload();
      assert((await p.textContent('[data-go=week]')).includes('Week 1, 4 Jan to 10 Jan'));
      assert((await p.textContent('[data-go=week]')).endsWith('New'));
      await p.tap('[data-go=week]'); await shot(p, 'w-newweek');
      await p.tap('[data-act=play]'); await shot(p, 'w-leave'); await p.tap('.sheet .go');
      assert.equal((await run()).key, '2026-53', 'kept');
      await p.tap('[data-act=year]');
      assert.equal(await p.locator('[data-week]:enabled').count(), 1);
      await p.tap('[data-year="2026"]'); await p.tap('[data-week="2026-10"]');
      assert((await p.textContent('.bar')).includes('Week 10'));
      await p.tap('[data-act=other]'); assert((await p.textContent('.ask')).includes('Wednesday'));
      await p.tap('[data-act=back]'); await p.tap('[data-go=week]');
      await p.tap('[data-act=play]'); await p.tap('.sheet .plain'); await p.waitForTimeout(200);
      assert.equal((await run()).key, '2027-01');
    }),

    run('guide', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      await p.tap('[data-go=help]'); await p.waitForTimeout(200); await shot(p, 'help-link');
      await p.tap('.more'); await p.waitForURL('**/guide.html');
      const broken = await p.evaluate(async () => { const out = []; for (const i of document.images) { i.loading = 'eager'; await i.decode().catch(() => out.push(i.src)); } return out; });
      assert.deepEqual(broken, []);
      assert.equal(await p.evaluate(() => document.documentElement.scrollWidth), 390);
      assert.equal(await p.evaluate(() => [...document.querySelectorAll('nav a')].every((a) => document.querySelector(a.hash))), true);
      await p.locator('.play').first().tap(); await p.waitForSelector('[data-go=classic]');
    }),

    run('history', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      await p.tap('[data-go=settings]'); await p.locator('[data-history]').scrollIntoViewIfNeeded(); await shot(p, 'settings2');
      assert(await p.locator('.about img').evaluate((i) => i.complete && i.naturalWidth > 0), 'icon loads');
      await p.tap('[data-history]'); await p.waitForTimeout(200); await shot(p, 'history');
      assert.equal(await p.locator('.history section').count(), 15);
      await p.locator('.history [data-close]').tap(); await p.waitForSelector('.history', { state: 'detached' });
      assert.equal(await p.locator('dialog').count(), 1, 'returns to Settings');
    }),

    run('daily', async () => {
      const one = await open(390, 745, { taught: true, motion: 'off' }), two = await open(1024, 768, { taught: true, theme: 'dark', motion: 'off' });
      const play = async (p, who) => { await p.click('[data-go=daily]'); await p.waitForTimeout(200); const g = await active(p); if (who) for (let i = 0; i < 10; i++) await round(p, who); return g; };
      const [a, c] = [await play(one, 'streak'), await play(two)];
      for (const k of ['dice', 'board', 'deck', 'seed']) assert.deepEqual(a[k], c[k], k);
      await shot(two, 'ipad');
      await one.waitForTimeout(500);
      const first = (await store(one, 'stats')).days[a.date].score;
      await one.click('[data-go=again]'); await one.waitForTimeout(200);
      for (let i = 0; i < 10; i++) await round(one, 'random');
      await one.waitForTimeout(400);
      const s = await store(one, 'stats');
      assert.equal(s.days[a.date].score, first); assert.equal(s.days[a.date].replays, 1); assert.equal(s.modes.daily.games, 1);
      await one.click('[data-go=home]'); await one.click('[data-go=stats]'); await one.click('[data-mode=daily]'); await shot(one, 'stats');
      // First attempt offers no restart.
      await two.click('[data-act=pause]'); assert.equal(await two.locator('[data-close=restart]').count(), 0); await shot(two, 'pause');
    }),

    run('keyboard', async () => {
      const p = await open(1280, 800, { taught: true, motion: 'off' }, { hasTouch: false });
      await p.click('[data-go=practice]'); await p.waitForTimeout(300);
      await p.keyboard.press('1');
      assert(await p.evaluate(() => document.activeElement.matches('.slot.can, .keep.can')));
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
      assert.notEqual((await active(p)).dice[0].loc.at, 'hand');
      await p.keyboard.press('u');
      for (const [n, k] of [['1', 'w'], ['2', 'w'], ['3', 'w'], ['4', 'w'], ['5', 'w']]) { await p.keyboard.press(n); await p.keyboard.press(k); }
      await p.click('[data-act=hint]'); await p.waitForTimeout(500); await shot(p, 'desk');
      await p.keyboard.press('f'); await p.waitForTimeout(300);
      assert.equal((await active(p)).round, 2); assert.equal(await p.locator('.die').count(), 3); await shot(p, 'three');
      await p.keyboard.press('Escape'); await p.click('[data-close=home]');
      await p.click('[data-go=settings]'); await shot(p, 'settings'); await p.keyboard.press('Escape');
      await p.click('[data-go=help]'); await shot(p, 'help');
    }),

    run('offline', async () => {
      const p = await open(390, 745, { taught: true }, { serviceWorkers: 'allow' });
      await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForTimeout(800);
      await p.context().setOffline(true);
      await p.reload(); await p.click('[data-go=endless]'); await settle(p);
      assert.equal(await p.locator('.die').count(), 5);
      await round(p, 'immediate'); await shot(p, 'endless');
    }),

    run('fits', async () => {
      for (const [w, h] of [[320, 568], [375, 553], [375, 667], [390, 664], [393, 760], [430, 932], [768, 1024], [820, 1180], [1024, 768], [1440, 900], [844, 390]]) {
        const p = await open(w, h, { taught: true, motion: 'off' });
        await p.click('[data-go=classic]'); await p.waitForTimeout(250);
        const m = await p.evaluate(() => {
          const box = (s) => document.querySelector(s).getBoundingClientRect();
          const cut = [...document.querySelectorAll('.card')].flatMap((c) => { const r = c.getBoundingClientRect(); return [...c.querySelectorAll('.slot,.join,.life,.pts')].filter((x) => { const q = x.getBoundingClientRect(); return q.width && (q.right > r.right + 1 || q.bottom > r.bottom + 1 || q.top < r.top - 1); }).map((x) => c.querySelector('h2').textContent + ' ' + x.className); });
          const clipped = [...document.querySelectorAll('.rule, .card h2')].filter((n) => n.scrollWidth > n.clientWidth + 1).map((n) => n.textContent);
          return { sx: document.documentElement.scrollWidth - innerWidth, sy: document.documentElement.scrollHeight - innerHeight, foot: Math.round(innerHeight - box('.foot').bottom), slot: Math.round(Math.min(...[...document.querySelectorAll('.slot')].map((s) => s.getBoundingClientRect().width))), cut, clipped };
        });
        console.log(`   ${w}x${h}`, JSON.stringify(m));
        await p.context().close();
      }
    }),
  ]);
  await b.close();
  if (errors.length) { console.error(errors); process.exit(1); }
  console.log('no page errors');
})().catch((e) => { console.error(e); process.exit(1); });
