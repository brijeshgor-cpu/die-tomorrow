import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyStats, record, dailyStreak, shiftDay, unlocked, upgrade } from '../www/js/stats.js';

const over = (o) => ({ over: true, id: Math.random().toString(), mode: 'classic', score: 100, completed: 3, expired: 5, bestStreak: 2, placed: [1, 2, 3, 4, 5, 6], history: [{ done: 1 }], ...o });

test('a game is recorded once', () => {
  const s = emptyStats(), g = over({ id: 'a' });
  assert.equal(record(s, g).isBest, true);
  record(s, g);
  assert.equal(s.modes.classic.games, 1);
  assert.deepEqual(record(s, over({ score: 90 })), { previousBest: 100, isBest: false });
});

test('games with hints, tutorial and unfinished games change nothing', () => {
  const s = emptyStats();
  for (const o of [{ hinted: true }, { mode: 'practice' }, { mode: 'tutorial' }, { over: false }]) record(s, over(o));
  assert.deepEqual(s, emptyStats());
});

test('the first Long Year game on a date is that date’s score', () => {
  const s = emptyStats(), date = '2026-12-28';
  record(s, over({ mode: 'week', score: 200 }), date);
  record(s, over({ mode: 'week', score: 500 }), date);
  record(s, over({ score: 700 }), '2026-12-29');
  assert.deepEqual(s.days, { [date]: { score: 200 } });
  assert.equal(s.modes.week.best, 500);
});

test('day streak spans months and survives until tomorrow is missed', () => {
  const s = emptyStats();
  for (const date of ['2026-12-30', '2026-12-31', '2027-01-01']) record(s, over({ mode: 'week' }), date);
  assert.equal(dailyStreak(s, '2027-01-01'), 3);
  assert.equal(dailyStreak(s, '2027-01-02'), 3);
  assert.equal(dailyStreak(s, '2027-01-03'), 0);
  assert.equal(shiftDay('2024-02-28', 1), '2024-02-29');
});

test('dice sets unlock from milestones', () => {
  const s = emptyStats();
  assert.deepEqual(unlocked(s), ['ivory']);
  record(s, over({ score: 400, bestStreak: 4 }));
  assert.deepEqual(unlocked(s), ['ivory', 'clay', 'midnight']);
});

test('records from the first rules are cleared but earned dice stay', () => {
  const s = { v: 1, days: {}, seen: [], modes: { classic: { games: 9, best: 450, bestStreak: 5, done: 70 } } };
  const n = upgrade(s);
  assert.deepEqual(n.modes, {});
  assert.deepEqual(unlocked(n), ['ivory', 'sage', 'clay', 'slate', 'midnight']);
  assert.equal(upgrade(n), n);
});

test('version history, changelog and package agree', async () => {
  const { readFileSync } = await import('node:fs');
  const { HISTORY, VERSION, changelog } = await import('../www/js/history.js');
  const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), 'utf8');
  assert.equal(read('CHANGELOG.md'), changelog(), 'run npm run changelog');
  assert.equal(JSON.parse(read('package.json')).version, `${VERSION}.0`);
  const n = HISTORY.map((r) => r.v.split(".").reduce((a, n) => a * 1000 + Number(n), 0));
  assert.deepEqual(n, [...n].sort((a, b) => b - a), 'newest first');
});

test('relaxed rush keeps its own best', () => {
  const s = emptyStats();
  record(s, over({ mode: 'rush', score: 200 }));
  assert.equal(record(s, over({ mode: 'rush', relaxed: true, score: 500 })).previousBest, 0);
  assert.equal(s.modes.rush.best, 200);
  assert.equal(s.modes.relaxed.best, 500);
});
