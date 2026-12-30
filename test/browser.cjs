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
        const g = E.newGame({ mode: 'classic', seed: 'x', script: { rolls: [[3, 1, 1, 2, 5]], total: 10, cards } });
        g.id = 'rules';
        localStorage['die-tomorrow.games'] = JSON.stringify({ active: 'classic', by: { classic: g } });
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
      await p.tap('[data-clock]'); await shot(p, 'rush-switch');
      await p.tap('[data-go=classic]'); await settle(p); await shot(p, 'rush-intro');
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

    // A week lived day by day, with every charm unlocked.
    run('week', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' }), K = '2026-53';
      const runs = () => store(p, 'runs'), run = async (k = K) => (await runs())[k];
      const day = async (y, m, d) => { await p.clock.setFixedTime(new Date(y, m - 1, d, 12)); await p.reload(); await p.waitForTimeout(150); };
      const button = () => p.textContent('[data-go=week]');
      await day(2026, 12, 28);
      assert((await button()).startsWith('Play MondayThe Long Year, week 53'), await button()); await shot(p, 'm-home');
      await p.tap('[data-go=week]'); await shot(p, 'm-monday');
      await p.tap('[data-act=charms]');
      assert.equal(await p.locator('.held li').count(), 12);
      assert.equal(await p.locator('.held .locked').count(), 6);
      await p.tap('[data-act=back]'); await p.tap('[data-act=back]');
      assert.equal(await runs(), null, 'looking starts nothing');
      await p.evaluate(() => { localStorage['die-tomorrow.stats'] = JSON.stringify({ v: 2, modes: {}, days: {}, seen: [], earned: [], charms: ['hot', 'owl', 'second', 'big', 'deep', 'sunrise'] }); });
      const want = ['second', 'deep', 'early'];
      for (let d = 1; d <= 7; d++) {
        await day(2026, 12, 27 + d);
        if (d > 1 && d < 5) await p.evaluate(([k, c]) => { const r = JSON.parse(localStorage['die-tomorrow.runs']); r[k].charms = c; localStorage['die-tomorrow.runs'] = JSON.stringify(r); }, [K, want.slice(0, d - 1)]);
        await p.reload();
        await p.tap('[data-go=week]'); if (d === 3) await shot(p, 'm-wednesday');
        await p.tap('[data-act=play]'); await p.waitForTimeout(250);
        const fog = (await run()).days[d - 1].fog;
        if (fog) assert(!/\d rounds|Last/.test(await p.textContent('.board')), 'fog hides the rounds left');
        for (let i = 0; i < (d === 7 ? 7 : 5); i++) {
          const kept = p.locator('.die.kept'), has = (await active(p)).charms.includes('second');
          if (has && i === 1 && await kept.count()) {
            await kept.first().tap(); await p.waitForTimeout(60);
            const id = await kept.first().getAttribute('data-die'), val = async () => (await active(p)).dice.find((x) => x.id === Number(id)).v, was = await val(), by = was < 6 ? 1 : -1;
            await p.tap(`[data-turn="${by}"]`);
            assert.equal(await val(), was + by);
            await p.tap('[data-act=undo]');
            assert.equal(await val(), was);
            if (await p.locator('.die.sel').count()) await kept.first().tap();
          }
          if (d === 2 && i === 2) { await p.reload(); await p.waitForTimeout(250); assert.equal((await active(p)).round, 3, 'comes back mid-day'); }
          // Reach the target, or miss it on Thursday, whatever the dice say.
          if (i === (d === 7 ? 6 : 4)) { await p.evaluate(([k, d]) => { const s = JSON.parse(localStorage['die-tomorrow.games']), g = s.by[`week/${k}`]; g.score = d === 4 ? -900 : g.week.target; localStorage['die-tomorrow.games'] = JSON.stringify(s); }, [K, d]); await p.reload(); await p.waitForTimeout(250); }
          await round(p);
        }
        await p.waitForSelector('.night');
        const r = await run();
        assert.equal(r.scores.length, d);
        if (d === 7) break;
        assert.equal(r.phase, 'night');
        if (d === 4) {
          await shot(p, 'm-missed'); assert.equal(await p.locator('[data-take]').count(), 0);
          await p.tap('[data-act=keep]');
        } else {
          if (d === 1) await shot(p, 'm-night');
          assert.equal(await p.locator('[data-take]').count(), 3);
          await p.locator('[data-take]').nth(0).tap();
          if (r.charms.length === 3) { assert.equal(await p.locator('.go.ready').count(), 0); await p.locator('[data-drop]').nth(1).tap(); }
          await p.tap('[data-act=dawn]');
        }
        // Tomorrow is not open yet.
        assert.equal(await p.locator('[data-act=play]').count(), 0); if (d === 2) await shot(p, 'm-wait');
        await p.tap('[data-act=back]');
        assert((await button()).includes('opens tomorrow'), await button()); if (d === 2) await shot(p, 'm-home2');
      }
      await shot(p, 'm-won');
      const r = await run(), total = r.scores.reduce((a, b) => a + b, 0), s = await store(p, 'stats');
      assert.equal(r.phase, 'done');
      assert.deepEqual(s.weeks, { [K]: { tries: 1, wins: 1, best: total, suns: 6 } });
      assert.equal(Object.keys(s.days).length, 7); assert.equal(s.modes.week.games, 7);
      await p.tap('.link[data-act=home]');
      assert((await button()).startsWith('Week 53 done'), await button());
      await p.tap('[data-go=week]'); await shot(p, 'm-done');
      await p.tap('[data-act=year]'); await shot(p, 'm-year');
      assert.equal(await p.locator('.weeks .won').count(), 1);
      await p.tap('[data-act=back]'); await p.tap('[data-act=again]');
      assert.equal(await p.locator('[data-act=play]').count(), 1);
      await p.tap('[data-act=play]'); await p.waitForTimeout(200);
      for (let i = 0; i < 5; i++) await round(p, 'random');
      await p.waitForSelector('.night');

      // Next Wednesday: a new week, two days behind, and the old one can still be finished.
      await day(2027, 1, 6);
      assert((await button()).startsWith('Play MondayWeek 1, 3 days to play'), await button()); await shot(p, 'm-behind-home');
      await p.tap('[data-go=week]'); await shot(p, 'm-behind');
      await p.tap('[data-act=skip]');
      assert.deepEqual((await run('2027-01')).scores, [null, null]);
      assert((await p.textContent('.ask')).startsWith('Wednesday')); await shot(p, 'm-skipped');
      await p.tap('[data-act=play]'); await p.waitForTimeout(200); await round(p);
      await p.tap('[data-act=pause]'); await p.tap('[data-close=home]');
      assert((await button()).startsWith('Continue Wednesday'), await button());
      await p.tap('[data-go=week]'); await p.tap('[data-act=year]');
      assert.equal(await p.locator('[data-week]:enabled').count(), 1);
      await p.tap('[data-year="2026"]'); await p.tap(`[data-week="${K}"]`); await p.waitForTimeout(100);
      if (await p.locator('.night').count()) { if (await p.locator('[data-take]').count()) { await p.locator('[data-take]').first().tap(); await p.tap('[data-act=dawn]'); } else await p.tap('[data-act=keep]'); }
      assert((await p.textContent('.ask')).startsWith('Tuesday')); assert.equal(await p.locator('[data-act=play]').count(), 1, 'every day of a past week is open');
      await p.tap('[data-act=restart]'); await p.tap('.sheet .plain'); await p.waitForTimeout(100);
      assert.equal((await run()), undefined); assert.equal((await store(p, 'stats')).weeks[K].tries, 2);
      assert.equal((await run('2027-01')).scores.length, 2, 'the current week is untouched');
    }),

    // What earlier versions saved must carry on.
    run('older', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      await p.clock.setFixedTime(new Date(2026, 11, 30, 12));
      await p.evaluate(async () => {
        const { newGame } = await import('./js/engine.js');
        const g = { ...newGame({ mode: 'week', seed: 'old/day/2', week: { day: 2, rounds: 5, target: 100, fog: false, grow: 5, charms: ['net'], carry: [3, 4] } }), id: 'x' };
        localStorage['die-tomorrow.week'] = JSON.stringify({ v: 1, seed: 'old', day: 2, charms: ['net'], carry: [3, 4], scores: [120], offer: null, phase: 'day' });
        localStorage['die-tomorrow.games'] = JSON.stringify({ active: 'daily', by: { week: g, daily: { ...newGame({ mode: 'daily', seed: 'd' }), id: 'y' } } });
        localStorage['die-tomorrow.stats'] = JSON.stringify({ v: 2, modes: {}, days: { '2026-12-28': { score: 300, done: 5, rounds: [], replays: 0, bestReplay: 0 }, '2026-12-29': { score: 310 } }, seen: [], earned: [], week: { runs: 1, wins: 0 } });
      });
      await p.reload();
      const b = await p.textContent('[data-go=week]');
      assert(b.startsWith('Continue Tuesday') && b.includes('2-day streak'), b);
      await p.tap('[data-go=week]'); await p.tap('[data-act=play]'); await p.waitForTimeout(200);
      for (let i = 0; i < 5; i++) await round(p);
      await p.waitForSelector('.night');
      assert.equal((await store(p, 'runs'))['2026-53'].scores.length, 2);
      assert.equal(Object.keys((await store(p, 'stats')).days).length, 3);
    }),

    // Asking for a hint in Classic keeps the game out of the records.
    run('hint', async () => {
      const p = await open(390, 745, { taught: true, motion: 'off' });
      await p.tap('[data-go=classic]'); await p.waitForTimeout(200);
      await p.tap('[data-act=hint]'); await p.waitForTimeout(150); await shot(p, 'm-hint'); await p.tap('.sheet .go');
      assert(!(await active(p)).hinted);
      await p.tap('[data-act=hint]'); await p.tap('.sheet .plain'); await p.waitForTimeout(300);
      assert(/^(Try|Save)/.test(await p.textContent('.toast'))); await shot(p, 'm-hinted');
      for (let i = 0; i < 10; i++) await round(p);
      await p.waitForSelector('.results');
      assert.equal(await p.textContent('.compare'), 'You used a hint, so this isn’t recorded');
      assert.deepEqual((await store(p, 'stats')).modes, {});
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
      assert.equal(await p.locator('.history section').count(), 16);
      await p.locator('.history [data-close]').tap(); await p.waitForSelector('.history', { state: 'detached' });
      assert.equal(await p.locator('dialog').count(), 1, 'returns to Settings');
    }),

    run('keyboard', async () => {
      const p = await open(1280, 800, { taught: true, motion: 'off' }, { hasTouch: false });
      await p.click('[data-go=classic]'); await p.waitForTimeout(300);
      await p.keyboard.press('1');
      assert(await p.evaluate(() => document.activeElement.matches('.slot.can, .keep.can')));
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter');
      assert.notEqual((await active(p)).dice[0].loc.at, 'hand');
      await p.keyboard.press('u');
      for (const [n, k] of [['1', 'w'], ['2', 'w'], ['3', 'w'], ['4', 'w'], ['5', 'w']]) { await p.keyboard.press(n); await p.keyboard.press(k); }
      await p.click('[data-act=hint]'); await p.click('.sheet .plain'); await p.waitForTimeout(500); await shot(p, 'desk');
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
      await p.reload(); await p.click('[data-go=classic]'); await settle(p);
      assert.equal(await p.locator('.die').count(), 5);
      await round(p, 'immediate'); await shot(p, 'offline');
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
