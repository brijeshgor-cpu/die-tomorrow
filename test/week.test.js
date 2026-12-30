import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, move, confirm, turn, canTurn, undo, saveRest, saveMax, worth, pending, legalSlots, savedCount, multiplierFor, mustUse } from '../www/js/engine.js';
import { BY_ID, encode } from '../www/js/objectives.js';
import { CHARMS, DAYS, HOLD, newRun, dayGame, endDay, dawn, owned, dailyRun, plan, weekKey, weeksIn, span, keyFor, modern, recordWeek, daysOpen, skipTo, suns } from '../www/js/week.js';
import { emptyStats, record } from '../www/js/stats.js';
import { rng } from '../www/js/rng.js';

const deck = ['lucky', 'mountain', 'highroad', 'even', 'tightrope', 'mirror', 'poles', 'waltz', 'echo', 'dozen', 'merge', 'huddle', 'lowroad', 'small', 'fair', 'balance'];
const day = (rolls, charms = [], o = {}, life = 3) => newGame({ mode: 'week', seed: 't', script: { rolls, cards: deck.map((id) => ({ id, life })) }, week: { day: 1, rounds: 5, target: 50, fog: false, grow: 0, charms, carry: [], ...o } });
const uid = (g, id) => g.board.find((c) => c.id === id).uid;
const put = (g, v, id, i) => {
  const d = g.dice.find((x) => x.v === v && x.loc.at === 'hand');
  assert.equal(move(g, d.id, id === 'waste' ? { at: 'waste' } : id === 'save' ? { at: 'save', i } : { at: 'slot', uid: uid(g, id), i }), null);
};
const seven = (g) => { put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); };
const rest = (g) => { while (mustUse(g)) move(g, g.dice.find((d) => d.loc.at === 'hand').id, { at: 'waste' }); saveRest(g); return confirm(g); };
const L = BY_ID.lucky.pts;

test('charms that change what a card pays', () => {
  const score = (charms, rolls = [[3, 4, 1, 1, 1]], life) => { const g = day(rolls, charms, {}, life); seven(g); const p = pending(g).points, ev = rest(g); assert.equal(p, ev.points, 'the button promises what is paid'); return ev.points; };
  assert.equal(score([]), L);
  assert.equal(score(['change']), L + 12);
  assert.equal(score(['owl']), L, 'not its last round');
  assert.equal(score(['owl'], [[3, 4, 1, 1, 1]], 1), L + 15);
  assert.equal(score(['hot']), Math.round(L * multiplierFor(2)));
  const g = day([[5, 2, 1, 1, 1]], ['low']); put(g, 5, 'lucky', 0); put(g, 2, 'lucky', 1);
  assert.equal(rest(g).points, L + 5);
  const big = { id: Object.values(BY_ID).find((o) => o.n === 5).id, left: 2, slots: [3, 3, 3, 3, 3] };
  assert.equal(worth({ charms: ['big'], dice: [] }, big) - worth({ dice: [] }, big), 45);
});

test('Double Up pays for two cards in one round', () => {
  for (const [charms, more] of [[[], 0], [['double'], 35]]) {
    const g = day([[3, 4, 4, 5, 6]], charms);
    put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1);
    for (const [i, v] of [4, 5, 6].entries()) put(g, v, 'highroad', i);
    assert.equal(rest(g).points, L + BY_ID.highroad.pts + more);
  }
});

test('Safety Net forgives one empty round a day', () => {
  const g = day([[3, 4, 1, 1, 1], [1, 1, 1], [1, 1, 1]], ['net']);
  seven(g); rest(g);
  assert.equal(g.streak, 1);
  assert.equal(rest(g).net, true);
  assert.equal(g.streak, 1);
  assert.equal(rest(g).net, false);
  assert.equal(g.streak, 0);
});

test('Extra Time, Early Bird and Sunrise change the start of a day', () => {
  assert.deepEqual(day([[1, 1, 1, 1, 1]], ['extra']).board.map((c) => c.left), [4, 4, 4, 4, 4]);
  const real = (charms, d = 2) => newGame({ mode: 'week', seed: 'z', week: { day: d, rounds: 5, target: 1, grow: 5, charms, carry: d > 1 ? [6, 2] : [] } });
  assert.deepEqual([real([], 1).dice.length, real([]).dice.length, real(['early']).dice.length], [5, 5, 6]);
  assert.deepEqual(real([]).dice.slice(0, 2).map((d) => [d.v, d.kept]), [[6, true], [2, true]]);
  for (let i = 0; i < 200; i++) {
    const g = newGame({ mode: 'week', seed: `s${i}`, week: { day: 2, rounds: 5, target: 1, grow: 5, charms: ['sunrise'], carry: [] } });
    const half = g.board.filter((c) => c.slots.some(Boolean));
    assert.equal(half.length, 1);
    assert(BY_ID[half[0].id].ways[encode(half[0].slots)] > 0, 'it can still be finished');
  }
});

test('Deep Pockets saves three', () => {
  const g = day([[3, 4, 1, 1, 1], [2, 2, 2]], ['deep']);
  assert.equal(saveMax(g), 3);
  seven(g);
  assert.equal(mustUse(g), 0);
  saveRest(g);
  assert.equal(savedCount(g), 3);
  confirm(g);
  assert.equal(g.dice.length, 6);
  assert.equal(new Set(g.dice.map((d) => d.spot)).size, 6, 'each has its own place');
  assert.notEqual(move(day([[1, 1, 1, 1, 1]]), 1, { at: 'save', i: 2 }), null, 'but only with the charm');
});

test('Second Thoughts turns a saved die by one, both ways, with undo', () => {
  const g = day([[3, 4, 1, 6, 2], [2, 2, 2]], ['second']);
  assert.equal(canTurn(g, g.dice[0].id, 1), false, 'not a new die');
  seven(g); put(g, 2, 'waste'); rest(g);
  const [one, six] = [1, 6].map((v) => g.dice.find((d) => d.kept && d.v === v).id), v = (id) => g.dice.find((d) => d.id === id).v;
  assert.equal(canTurn(g, one, -1), false);
  assert.equal(canTurn(g, six, 1), false);
  assert(turn(g, six, -1));
  assert.equal(canTurn(g, six, -1), false, 'only one step from where it was saved');
  assert(turn(g, six, 1));
  assert.equal(v(six), 6);
  assert(turn(g, one, 1));
  undo(g);
  assert.equal(v(one), 1);
  assert.equal(canTurn(day([[1, 1, 1, 1, 1]]), 1, 1), false);
});

test('spring cards grow while they wait', () => {
  const g = day([[1, 1, 1, 1, 1], [3, 4, 1]], [], { grow: 5 });
  rest(g); seven(g);
  assert.equal(rest(g).base, L + 5);
});

test('a week: targets, nights, carried dice, three charms at most', () => {
  const run = newRun('2027-08', 'w'), pool = CHARMS.map((c) => c.id);
  for (let d = 1; d <= 7; d++) {
    const g = dayGame(run);
    assert.equal(g.week.day, d);
    assert.equal(g.total, run.days[d - 1].rounds);
    assert.deepEqual(g.dice.filter((x) => x.kept).map((x) => x.v), d === 1 ? [] : run.carry);
    assert.deepEqual(dayGame(JSON.parse(JSON.stringify(run))), g, 'the same after a reload');
    while (!g.over) rest(g);
    if (d < 7) assert.equal(g.carry.length, saveMax(g));
    g.score = g.week.target;
    assert.equal(endDay(run, g, pool), d < 7 ? 'night' : 'done');
    assert.equal(endDay(run, g, pool), run.phase, 'counted once');
    assert.equal(run.scores.length, d);
    if (d === 7) break;
    assert.equal(run.offer.length, 3);
    assert(run.offer.every((id) => !run.charms.includes(id)));
    assert.equal(dawn(run, 'nonsense'), false);
    if (run.charms.length === HOLD) assert.equal(dawn(run, run.offer[0]), false, 'must give one up');
    assert(dawn(run, run.offer[0], run.charms[0]));
    assert.equal(run.charms.length, Math.min(d, HOLD));
  }
  assert.equal(suns(run), 7);
});

test('a missed target costs the charm, not the week, and days can be skipped', () => {
  const run = newRun('2027-09'), pool = owned(emptyStats()), g = dayGame(run);
  while (!g.over) rest(g);
  g.score = g.week.target - 1;
  assert.equal(endDay(run, g, pool), 'night');
  assert.deepEqual(run.offer, []);
  assert.equal(dawn(run, 'net'), false);
  assert(dawn(run));
  assert.deepEqual([run.day, run.charms, run.carry.length], [2, [], 2]);
  skipTo(run, 5);
  assert.deepEqual([run.day, run.scores, suns(run)], [5, [g.score, null, null, null], 0]);
  assert.deepEqual(dayGame(run).dice.filter((d) => d.kept).map((d) => d.v), run.carry);
  skipTo(run, 3); assert.equal(run.day, 5);
  skipTo(run, 99); assert.equal(run.day, 7);
});

test('days open one at a time, on the real day', () => {
  const at = (y, m, d) => new Date(y, m - 1, d, 12);
  assert.deepEqual([28, 29, 30, 31].map((d) => daysOpen('2026-53', at(2026, 12, d))), [1, 2, 3, 4]);
  assert.equal(daysOpen('2026-53', at(2027, 1, 3)), 7);
  assert.equal(daysOpen('2026-53', at(2027, 1, 4)), 7);
  assert.equal(daysOpen('2027-01', at(2027, 1, 4)), 1);
  assert.equal(daysOpen('2027-02', at(2027, 1, 4)), 0);
});

test('first attempts share dice, replays do not', () => {
  const dice = (r) => JSON.stringify(dayGame(r).dice.map((d) => d.v));
  assert.equal(dice(newRun('2027-20')), dice(newRun('2027-20')));
  assert(new Set(['a', 'b', 'c', 'd'].map((x) => dice(newRun('2027-20', x)))).size > 1);
});

test('with only the six ready charms there are always three to choose from', () => {
  const pool = owned(emptyStats()), run = newRun('2027-10', 'p');
  assert.equal(pool.length, 6);
  for (let d = 1; d < 7; d++) { endDay(run, { over: true, score: 999, carry: [], history: [], week: { day: d, target: 1 } }, pool); assert.equal(run.offer.length, 3); dawn(run, run.offer[0], run.charms[0]); }
});

test('charms are earned by playing, and kept', () => {
  const s = emptyStats(), over = (o) => ({ over: true, id: Math.random().toString(), mode: 'classic', score: 100, completed: 3, expired: 5, bestStreak: 2, placed: [1, 2, 3, 4, 5, 6], history: [{ done: 1, points: 40 }], ...o });
  record(s, over({ score: 350, bestStreak: 4, fives: 4 }));
  assert.deepEqual(owned(s).slice(6), ['hot', 'second']);
  record(s, over({ mode: 'week', fives: 6, history: [{ done: 1, points: 100 }] }));
  assert.equal(s.modes.week.games, 1);
  assert.deepEqual(owned(s).slice(6), ['hot', 'owl', 'second', 'big']);
  assert.deepEqual(owned({ ...emptyStats(), charms: ['deep'] }).slice(6), ['deep']);
  const days = (...k) => dailyRun(Object.fromEntries(k.map((x) => [`2026-12-${x}`, {}])));
  assert.deepEqual([days(), days('01', '02'), days('01', '02', '03'), days('01', '03', '04'), days('01', '03', '05'), days('01', '04')], [0, 2, 3, 3, 2, 1]);
});

test('no mix of charms breaks a game', () => {
  for (let n = 0; n < 1200; n++) {
    const r = rng(`mix/${n}`), any = (a) => a[Math.floor(r() * a.length)];
    const charms = CHARMS.map((c) => c.id).filter(() => r() < 0.4), d = 1 + Math.floor(r() * 7);
    const g = newGame({ mode: 'week', seed: `mix-${n}`, week: { day: d, rounds: 5, target: 9, grow: 5, charms, carry: d > 1 ? [1, 6, 3].slice(0, any([0, 1, 2])) : [] } });
    for (let k = 0; !g.over && k < 300; k++) {
      const x = any(g.dice);
      if (r() < 0.15) turn(g, x.id, any([-1, 1]));
      else if (r() < 0.1) undo(g);
      else move(g, x.id, any([...legalSlots(g, x.id), { at: 'waste' }, { at: 'save', i: Math.floor(r() * saveMax(g)) }]));
      assert(g.dice.every((y) => y.v >= 1 && y.v <= 6));
      if (!mustUse(g) && r() < 0.4) { saveRest(g); const p = pending(g).points, ev = confirm(g); assert.equal(ev.points, p); }
    }
    assert(g.carry.length <= saveMax(g));
  }
});

test('weeks match the calendar', () => {
  const at = (y, m, d, h = 12) => weekKey(new Date(y, m - 1, d, h));
  assert.equal(at(2026, 12, 27, 23), '2026-52');
  assert.equal(at(2026, 12, 28, 0), '2026-53', 'turns over at midnight on Monday');
  assert.equal(at(2027, 1, 3, 23), '2026-53');
  assert.equal(at(2027, 1, 4), '2027-01');
  assert.deepEqual([2026, 2027, 2028, 2032].map(weeksIn), [53, 52, 52, 53]);
  assert.deepEqual(span('2026-53').map((d) => [d.getMonth() + 1, d.getDate()]), [[12, 28], [1, 3]]);
  for (let n = 1; n <= 52; n++) for (const d of span(keyFor(2027, n))) assert.equal(weekKey(d), keyFor(2027, n));
});

test('each week has its own cards and targets, and a replay changes only the dice', () => {
  const all = Array.from({ length: 52 }, (_, i) => keyFor(2027, i + 1)), sig = (x) => JSON.stringify(x);
  assert.equal(new Set(all.map((k) => sig(plan(k).map((d) => d.target)))).size, 52);
  assert(new Set(all.map((k) => plan(k).findIndex((d) => d.fog))).size >= 4, 'fog moves about');
  for (const k of all) {
    const p = plan(k);
    assert.deepEqual(p, plan(k));
    assert.equal(p.filter((d) => d.fog).length, 1);
    assert(p.every((d) => d.target % 5 === 0 && d.target >= 55 && d.target <= 365), sig(p));
  }
  const cards = (k, s) => sig(dayGame(newRun(k, s)).board.map((c) => [c.id, c.life])), dice = (k, s) => sig(dayGame(newRun(k, s)).dice.map((d) => d.v));
  assert.equal(cards(all[0], 'a'), cards(all[0], 'b'));
  assert(new Set(['a', 'b', 'c', 'd'].map((s) => dice(all[0], s))).size > 1);
  assert(new Set(all.map((k) => cards(k, 'a'))).size > 50);
});

test('the best attempt at each week is kept, and older runs carry on', () => {
  const s = emptyStats(), at = (n, score) => { const r = newRun('2027-05'); r.phase = 'done'; r.scores = r.days.map((d, i) => (i < n ? 400 + score : null)); return recordWeek(s, r); };
  assert.equal(at(4, 0), false);
  assert.deepEqual(s.weeks['2027-05'], { tries: 1, wins: 0, best: 1600, suns: 4 });
  assert.equal(at(5, 10), true);
  assert.equal(at(5, 0), false);
  assert.deepEqual(s.weeks['2027-05'], { tries: 3, wins: 2, best: 2050, suns: 5 });
  const old = modern({ v: 1, seed: 'q', day: 2, charms: ['net'], carry: [1, 2], scores: [90], offer: null, phase: 'day' }, '2026-53');
  assert.deepEqual([old.key, old.days[1].target, old.days[3].fog, dayGame(old).dice.length], ['2026-53', 100, true, 5]);
  const two = modern({ ...newRun('2026-52', 'z'), v: 2, phase: 'lost' });
  assert.deepEqual([two.v, two.phase, two.key], [3, 'done', '2026-52']);
});
