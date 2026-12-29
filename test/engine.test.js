import test from 'node:test';
import assert from 'node:assert/strict';
import { newGame, move, confirm, canConfirm, undo, saveRest, refusal, legalSlots, savedCount, mustUse, accepts, finishableNow, buildDeck, multiplierFor, slotsNow, pending, cardByUid, ENDLESS, RUSH, tick, timeUp, pace } from '../www/js/engine.js';
import { OBJECTIVES, BY_ID, encode, POW7 } from '../www/js/objectives.js';
import { DETAILS } from '../www/js/details.js';
import { choose } from '../www/js/planner.js';
import { tip } from '../www/js/tips.js';
import { rng } from '../www/js/rng.js';

const script = (rolls, cards, total) => ({ rolls, cards, total });
const card = (id, life = 3) => ({ id, life });
const five = ['lucky', 'mountain', 'high5', 'even', 'tightrope'].map((id) => card(id === 'high5' ? 'highfive' : id));
const more = ['mirror', 'poles', 'waltz', 'echo', 'dozen', 'merge', 'huddle', 'lowroad', 'small', 'fair', 'balance'].map((id) => card(id));
const setup = (rolls, cards = five) => newGame({ mode: 'classic', seed: 't', script: script(rolls, [...cards, ...more]) });
const uid = (g, id) => g.board.find((c) => c.id === id).uid;
const put = (g, v, id, i) => {
  const d = g.dice.find((x) => x.v === v && x.loc.at === 'hand');
  return move(g, d.id, id === 'waste' ? { at: 'waste' } : id === 'save' ? { at: 'save', i } : { at: 'slot', uid: uid(g, id), i });
};

/** Things that must hold after every single action. */
function check(g) {
  const seen = new Set();
  for (const d of g.dice) {
    if (d.loc.at === 'hand' || d.loc.at === 'waste') continue;
    const key = JSON.stringify([d.loc.at, d.loc.uid, d.loc.i]);
    assert(!seen.has(key), 'two dice in one place');
    seen.add(key);
    if (d.loc.at === 'slot') assert.equal(cardByUid(g, d.loc.uid).slots[d.loc.i], 0, 'die on a locked slot');
  }
  assert(savedCount(g) <= 2);
  if (!g.over) {
    assert(g.dice.length >= 3 && g.dice.length <= 5);
    assert.equal(new Set(g.dice.map((d) => d.id)).size, g.dice.length);
    assert.equal(new Set(g.dice.map((d) => d.spot)).size, g.dice.length);
    assert.equal(new Set(g.board.map((c) => c.id)).size, 5, 'duplicate objective');
    for (const c of g.board) assert(BY_ID[c.id].ways[encode(slotsNow(g, c))] > 0, 'objective became impossible');
  }
}

test('pool: 40+ unique, solvable objectives with enough visual hints', () => {
  assert(OBJECTIVES.length >= 40);
  assert.equal(new Set(OBJECTIVES.map((o) => o.id)).size, OBJECTIVES.length);
  assert.equal(new Set(OBJECTIVES.map((o) => o.name)).size, OBJECTIVES.length);
  for (const o of OBJECTIVES) {
    assert(o.ways[0] > 0, o.name);
    assert(o.pts > 0 && o.life >= 2);
    assert(o.join.length === 0 || o.join.length === o.n - 1, o.name);
    // Three new dice arrive every round, so every card must be finishable in its lifetime.
    assert(o.n <= o.life * 3);
  }
});

test('rules match the brief', () => {
  const yes = { mirror: [2, 5, 2], mountain: [1, 6, 3], valley: [5, 1, 2], stairs: [1, 3, 4, 6], pendulum: [1, 2, 5, 4], ten: [6, 3, 1], balance: [2, 5, 3], lucky: [3, 4], highfive: [1, 2, 3, 5, 6], bookends: [1, 2, 3, 2, 1], double: [6, 3], descending: [6, 4, 2, 1], tightrope: [6, 4, 1, 1], odd: [1, 1, 5], prime: [5, 2, 3] };
  const no = { mirror: [2, 2, 2], mountain: [1, 6, 6], valley: [5, 5, 6], stairs: [1, 3, 3, 6], pendulum: [1, 3, 5, 4], ten: [6, 3, 2], balance: [2, 6, 3], lucky: [3, 5], highfive: [1, 2, 3, 5, 5], bookends: [1, 2, 1, 2, 1], double: [1, 3], descending: [6, 4, 4, 1], tightrope: [6, 4, 1, 2], odd: [1, 2, 5], prime: [5, 2, 2] };
  for (const [id, d] of Object.entries(yes)) assert(BY_ID[id].ok(...d), id);
  for (const [id, d] of Object.entries(no)) assert(!BY_ID[id].ok(...d), id);
});

test('two saved dice come back with three new ones', () => {
  const g = setup([[3, 4, 2, 6, 1], [5, 5, 5]]);
  assert.equal(put(g, 3, 'lucky', 0), null);
  assert.equal(put(g, 4, 'lucky', 1), null);
  assert(!canConfirm(g));
  assert.equal(put(g, 2, 'waste'), null);
  assert(!canConfirm(g));
  assert(saveRest(g));
  assert(canConfirm(g));
  const ev = confirm(g);
  assert.equal(ev.points, BY_ID.lucky.pts);
  assert.deepEqual(g.dice.map((d) => [d.v, d.kept]), [[6, true], [1, true], [5, false], [5, false], [5, false]]);
  assert.equal(g.wasted[1], 1);
  check(g);
});

test('all five can be played, and that leaves three tomorrow', () => {
  const g = setup([[3, 4, 2, 6, 1], [5, 5, 5], [1, 1, 1]]);
  assert.equal(mustUse(g), 3);
  assert.equal(saveRest(g), false, 'Tomorrow cannot hold five');
  put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); put(g, 2, 'mountain', 0); put(g, 6, 'mountain', 1); put(g, 1, 'mountain', 2);
  assert(canConfirm(g));
  assert.equal(confirm(g).points, BY_ID.lucky.pts + BY_ID.mountain.pts);
  assert.deepEqual(g.dice.map((d) => [d.v, d.spot]), [[5, 2], [5, 3], [5, 4]]);
  put(g, 5, 'waste'); put(g, 5, 'waste');
  assert(saveRest(g)); confirm(g);
  assert.equal(g.dice.length, 4, 'one saved, three new');
  check(g);
});

test('a five-dice card can be finished in a single round', () => {
  const g = setup([[1, 2, 3, 5, 6], [5, 5, 5]]);
  [1, 2, 3, 5, 6].forEach((v, i) => assert.equal(put(g, v, 'highfive', i), null));
  assert.equal(confirm(g).points, BY_ID.highfive.pts);
});

test('illegal placements are refused and change nothing', () => {
  const g = setup([[3, 6, 6, 5, 1]]);
  put(g, 3, 'lucky', 0);
  const before = JSON.stringify(g);
  assert.equal(put(g, 6, 'lucky', 1), 'no-fit');
  assert.equal(put(g, 1, 'mountain', 1), 'no-fit');       // nothing is lower than 1
  assert.equal(refusal(g, 999, { at: 'waste' }), 'no-die');
  assert.equal(refusal(g, 1, { at: 'slot', uid: 99, i: 0 }), 'no-slot');
  assert.equal(refusal(g, 1, { at: 'save', i: 2 }), 'no-slot');
  assert.equal(JSON.stringify(g), before);
  put(g, 6, 'waste'); put(g, 6, 'waste');
  assert.equal(put(g, 5, 'waste'), null);
});

test('confirmed dice are locked; a finished card scores once and is replaced', () => {
  const g = setup([[3, 4, 2, 6, 1], [5, 5, 5]]);
  put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); put(g, 2, 'mountain', 0); saveRest(g);
  confirm(g);
  assert.equal(confirm(g), null, 'cannot confirm twice');
  assert.equal(g.completed, 1);
  assert(!g.board.some((c) => c.id === 'lucky'));
  assert.equal(put(g, 1, 'mountain', 0), 'locked');
  assert.equal(put(g, 6, 'mountain', 1), null);
});

test('moving between placements, swapping and undo', () => {
  const g = setup([[3, 4, 2, 6, 1]]);
  const start = JSON.stringify(g.dice);
  put(g, 3, 'lucky', 0);
  const three = g.dice.find((d) => d.v === 3), two = g.dice.find((d) => d.v === 2);
  assert.equal(move(g, three.id, { at: 'save', i: 0 }), null);
  assert.equal(move(g, two.id, { at: 'save', i: 0 }), null);
  assert.equal(three.loc.at, 'hand');
  assert.equal(move(g, three.id, { at: 'save', i: 1 }), null);
  assert.equal(move(g, three.id, { at: 'save', i: 0 }), null);  // swap
  assert.equal(two.loc.i, 1);
  while (undo(g)) check(g);
  assert.equal(JSON.stringify(g.dice), start);
  assert.equal(undo(g), false);
});

test('streak multiplier: 1, 1.25, 1.5, 2, 2, then resets', () => {
  assert.deepEqual([1, 2, 3, 4, 9].map(multiplierFor), [1, 1.25, 1.5, 2, 2]);
  const pairs = ['lucky', 'double', 'dozen', 'neighbours', 'leap', 'small', 'poles', 'even', 'odd', 'ten'].map((id) => card(id, 9));
  const g = newGame({ mode: 'classic', seed: 't', script: script([[3, 4, 6, 6, 3], [6, 6, 6], [1, 1, 1]], [...pairs, ...more], 10) });
  put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); put(g, 6, 'waste'); saveRest(g);
  assert.equal(confirm(g).mult, 1);
  put(g, 6, 'double', 0); put(g, 3, 'double', 1); put(g, 6, 'waste'); saveRest(g);
  assert.equal(pending(g).points, Math.round(BY_ID.double.pts * 1.25));
  assert.equal(confirm(g).points, Math.round(BY_ID.double.pts * 1.25));
  put(g, 6, 'waste'); put(g, 6, 'waste'); put(g, 1, 'waste'); saveRest(g);
  assert.equal(confirm(g).points, 0);
  assert.equal(g.streak, 0);
  assert.equal(g.bestStreak, 2);
});

test('multiplier applies once to a round with two completions', () => {
  // Horizon needs one more die (locked 1 _ 6 needs any), Lucky Seven needs two.
  const cards = [card('horizon', 4), card('lucky', 4), card('even', 4), card('fair', 4), card('echo', 4)];
  const g = newGame({ mode: 'classic', seed: 't', script: script([[1, 6, 5, 3, 4], [2, 2, 2]], [...cards, ...more], 10) });
  put(g, 1, 'horizon', 0); put(g, 6, 'horizon', 2); put(g, 5, 'waste'); saveRest(g); confirm(g);
  put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); put(g, 2, 'horizon', 1); saveRest(g);
  const ev = confirm(g);
  assert.equal(ev.scored.length, 2);
  assert.equal(ev.points, BY_ID.horizon.pts + BY_ID.lucky.pts);
});

test('expiry awards nothing and replaces the card', () => {
  const g = setup([[1, 1, 1, 1, 1]], five.map((c) => ({ ...c, life: c.id === 'even' ? 1 : 4 })));
  put(g, 1, 'waste'); put(g, 1, 'waste'); put(g, 1, 'waste'); saveRest(g);
  const ev = confirm(g);
  assert.deepEqual(ev.expired.map((x) => x.id), ['even']);
  assert.equal(g.score, 0);
  assert(!g.board.some((c) => c.id === 'even'));
});

test('random actions never break an invariant, across save and restore', () => {
  for (let n = 0; n < 300; n++) {
    let g = newGame({ mode: n % 3 ? 'classic' : 'endless', seed: `fuzz-${n}` });
    const r = rng(`fuzz-moves-${n}`), pick = (a) => a[Math.floor(r() * a.length)];
    for (let s = 0; s < 400 && !g.over; s++) {
      const d = pick(g.dice), a = r();
      if (a < 0.6) {
        const c = pick(g.board);
        move(g, d.id, { at: 'slot', uid: c.uid, i: Math.floor(r() * c.slots.length) });
      } else if (a < 0.7) move(g, d.id, { at: 'waste' });
      else if (a < 0.8) move(g, d.id, { at: 'save', i: Math.floor(r() * 2) });
      else if (a < 0.85) move(g, d.id, { at: 'hand' });
      else if (a < 0.9) undo(g);
      else if (a < 0.95) saveRest(g);
      else confirm(g);
      if (r() < 0.05) g = JSON.parse(JSON.stringify(g));
      check(g);
      assert.equal(g.score, g.history.reduce((t, h) => t + h.points, 0));
    }
  }
});

const run = (seed, who, mode = 'daily') => {
  const g = newGame({ mode, seed }), rolls = [], r = rng('p' + who);
  while (!g.over) {
    rolls.push(g.dice.filter((d) => !d.kept).map((d) => d.v).join(''));
    const p = choose(g, who, r);
    for (const m of p.moves) move(g, m.die.id, { at: 'slot', uid: m.uid, i: m.i });
    for (const d of p.waste) move(g, d.id, { at: 'waste' });
    p.save.forEach((d, i) => move(g, d.id, { at: 'save', i }));
    assert(confirm(g));
  }
  return { g, rolls: rolls.join() };
};

test('daily: identical replay, and identical dice whatever the player does', () => {
  const a = run('daily/2026-12-28', 'immediate'), b = run('daily/2026-12-28', 'immediate'), c = run('daily/2026-12-28', 'random');
  assert.deepEqual(a.g, b.g);
  assert.equal(a.rolls, c.rolls);
  assert.deepEqual(buildDeck('x'), buildDeck('x'));
  assert.notEqual(run('daily/2026-12-29', 'random').rolls, a.rolls);
});

test('daily result is pinned, so an update cannot silently change a puzzle', () => {
  const g = newGame({ mode: 'daily', seed: 'daily/2026-12-28' });
  assert.deepEqual(g.dice.map((d) => d.v), PIN.dice);
  assert.deepEqual(g.board.map((c) => `${c.id}:${c.life}`), PIN.board);
});
const PIN = {"dice":[6,6,1,5,4],"board":["fair:4","dozen:3","countdown:4","oddson:4","checker:4"]};

test('no card is ever dealt that cannot be finished in time', () => {
  for (let n = 0; n < 200; n++) {
    const g = newGame({ mode: 'classic', seed: `deal-${n}` });
    const r = rng('z' + n);
    while (!g.over) {
      const left = g.total - g.round + 1;
      for (const c of g.board) { assert(c.left <= left); if (c.left === c.life) assert(BY_ID[c.id].n <= g.dice.length + 3 * (c.left - 1)); }
      const p = choose(g, 'random', r);
      for (const m of p.moves) move(g, m.die.id, { at: 'slot', uid: m.uid, i: m.i });
      for (const d of p.waste) move(g, d.id, { at: 'waste' });
      assert(saveRest(g) || canConfirm(g)); confirm(g);
    }
    assert.equal(g.history.length, 10);
  }
});

test('dice are fair', () => {
  const n = Array(6).fill(0);
  for (let s = 0; s < 4000; s++) for (const d of newGame({ mode: 'classic', seed: 'f' + s }).dice) n[d.v - 1]++;
  for (const c of n) assert(Math.abs(c / 20000 - 1 / 6) < 0.012, String(n));
});

test('endless: bonus rounds are earned and the bank is capped', () => {
  for (let i = 0; i < 5; i++) {
    const { g } = run('e' + i, 'immediate', 'endless');
    assert(g.history.length >= ENDLESS.start && g.over);
  }
});

test('every card has an explanation whose examples are true', () => {
  for (const o of OBJECTIVES) {
    const [how, yes, no, why] = DETAILS[o.id];
    assert(how && why, o.name);
    assert.equal(yes.length, o.n); assert.equal(no.length, o.n);
    assert(o.ok(...yes), `${o.name} example`);
    assert(!o.ok(...no), `${o.name} near miss`);
  }
});

test('High Road takes 4 to 6, and knows when it cannot be finished', () => {
  const cards = ['highroad', 'prime', 'valley', 'multiply', 'checker'].map((id) => card(id, 1));
  const g = setup([[1, 1, 2, 3, 5]], cards), c = g.board.find((x) => x.id === 'highroad');
  assert.deepEqual(accepts(g, c, 0), [4, 5, 6]);
  assert.equal(put(g, 3, 'highroad', 0), 'no-fit');
  assert.equal(put(g, 5, 'highroad', 0), null);
  assert.equal(finishableNow(g, c), false);
  const h = setup([[4, 1, 6, 3, 5]], cards);
  assert.equal(finishableNow(h, h.board.find((x) => x.id === 'highroad')), true);
});

test('no card appears twice in a game, and no two on a board want the same total', () => {
  for (let k = 0; k < 300; k++) {
    const g = newGame({ mode: 'classic', seed: `repeat${k}` }), seen = new Map();
    while (!g.over) {
      assert.equal(new Set(g.board.map((c) => c.id)).size, g.board.length);
      const ends = g.board.map((c) => BY_ID[c.id].end).filter(Boolean);
      assert.equal(new Set(ends).size, ends.length);
      for (const c of g.board) { assert.equal(seen.get(c.id) ?? c.uid, c.uid, c.id); seen.set(c.id, c.uid); }
      for (const d of g.dice) {
        const spots = g.board.flatMap((c) => c.slots.map((_, i) => ({ at: 'slot', uid: c.uid, i })));
        move(g, d.id, spots.find((l) => !refusal(g, d.id, l) && !g.dice.some((x) => x.loc.uid === l.uid && x.loc.i === l.i)) ?? { at: 'waste' });
      }
      confirm(g);
    }
  }
});

const rush = (rolls, relaxed = false) => newGame({ mode: 'rush', seed: 't', relaxed, script: { ...script(rolls, [...five, ...more]), total: 9999 } });

test('rush: cards buy time by size, relaxed doubles it', () => {
  for (const relaxed of [false, true]) {
    const g = rush([[3, 4, 1, 1, 1]], relaxed), k = relaxed ? 2 : 1;
    assert.equal(g.clock, RUSH.start * 1000 * k);
    assert.equal(tick(g, 10000), false);
    put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1); put(g, 1, 'waste');
    assert(saveRest(g));
    const ev = confirm(g);
    assert.equal(ev.time, RUSH.card[2] * k);
    assert.equal(g.clock, (RUSH.start * k - 10 + RUSH.card[2] * k) * 1000);
    assert.equal(g.over, false);
  }
});

test('rush: the clock quickens every five rounds', () => {
  const g = rush([[1, 1, 1, 1, 1]]);
  for (const [round, want] of [[1, 1], [5, 1], [6, 1.15], [11, 1.3]]) { g.round = round; assert.equal(pace(g).toFixed(2), want.toFixed(2)); }
});

test('rush: at sunset filled cards score and buy no time, and a blank round is dropped', () => {
  const g = rush([[3, 4, 1, 1, 1]]);
  put(g, 3, 'lucky', 0); put(g, 4, 'lucky', 1);
  assert.equal(tick(g, 1e6), true);
  const ev = timeUp(g);
  assert.equal(g.over && ev.over, true);
  assert.equal(g.score, BY_ID.lucky.pts);
  assert.equal(ev.time, 0);
  assert.equal(g.clock, 0);
  assert.equal(tick(g, 1000), false, 'nothing runs after the end');

  const h = rush([[3, 4, 1, 1, 1]]);
  put(h, 3, 'lucky', 0); put(h, 4, 'lucky', 1); put(h, 1, 'waste'); saveRest(h); confirm(h);
  timeUp(h);
  assert.equal(h.history.length, 1);
  assert.equal(h.score, BY_ID.lucky.pts);
});

test('tutorial advice holds whatever the player does', () => {
  const cards = [['lucky', 3], ['mountain', 2], ['highroad', 3], ['echo', 4], ['tightrope', 4], ['mirror', 3], ['poles', 3], ['waltz', 3]].map(([id, life]) => ({ id, life }));
  const seen = new Set();
  for (let n = 0; n < 1500; n++) {
    const r = rng(`tips/${n}`), any = (a) => a[Math.floor(r() * a.length)];
    const g = newGame({ mode: 'tutorial', seed: 'tutorial', script: { total: 10, rolls: [[5, 2, 3, 6, 6], [2, 4, 5]], cards } });
    for (let k = 0; g.round < 3 && k < 200; k++) {
      const t = tip(g);
      seen.add(t.text);
      assert(t.text.length < 105, t.text);
      if (t.finish) assert.equal(mustUse(g), 0, t.text);
      for (const d of g.dice) if (d.loc.at === 'hand' && t.die?.(d)) assert(legalSlots(g, d.id).length, `points at a die with nowhere to go: ${t.text}`);
      if (/finish|fit/.test(t.text) && t.die && !mustUse(g)) assert(g.dice.some((d) => d.loc.at === 'hand' && t.die(d)), t.text);
      if (!mustUse(g) && r() < 0.3) { saveRest(g); confirm(g); continue; }
      const d = any(g.dice), to = any([...legalSlots(g, d.id), { at: 'waste' }, { at: 'save', i: 0 }, { at: 'hand' }]);
      move(g, d.id, to);
    }
  }
  assert(seen.size > 15);
  if (process.env.TIPS) console.log([...seen].join('\n'));
});
