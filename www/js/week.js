// The Long Year: a run of seven days, and the charms that bend its rules.
// Pure functions over plain objects, like the engine.
import { newGame } from './engine.js';
import { rng, shuffle } from './rng.js';

export const HOLD = 3;        // most charms carried at once
export const GROW = 5;        // spring: points a card gains for every round it waits

export const DAYS = [
  { name: 'Monday', target: 80, note: '' },
  { name: 'Tuesday', target: 100, note: '' },
  { name: 'Wednesday', target: 120, note: '' },
  { name: 'Thursday', target: 140, fog: true, note: 'Fog hides how long each card will stay.' },
  { name: 'Friday', target: 160, note: '' },
  { name: 'Saturday', target: 180, note: '' },
  { name: 'Sunday', target: 280, rounds: 7, note: 'The big finish: seven rounds, and nothing left to save for.' },
].map((d) => ({ rounds: 5, fog: false, ...d }));

const mode = (s, m, k) => s.modes[m]?.[k] ?? 0;
/** Most dailies played close together, forgiving one missed day in between. */
export function dailyRun(days) {
  const n = Object.keys(days).map((k) => Date.parse(`${k}T00:00Z`) / 864e5).sort((a, b) => a - b);
  let best = 0;
  n.forEach((from, i) => {
    let count = 1, last = from, pass = 1;
    for (const d of n.slice(i + 1)) {
      if (d - last > 1 + pass) break;
      if (d - last === 2) pass = 0;
      last = d; count++;
    }
    best = Math.max(best, count);
  });
  return best;
}

/** goal(stats) gives [so far, needed]; charms without one are ready from the start. */
export const CHARMS = [
  { id: 'net', name: 'Safety Net', text: 'Your multiplier survives one empty round each day.' },
  { id: 'low', name: 'Low Roller', text: 'Every 1 or 2 on a finished card adds 5 points.' },
  { id: 'early', name: 'Early Bird', text: 'Roll one extra die in the first round of each day.' },
  { id: 'change', name: 'Small Change', text: 'Two-dice cards pay 12 more.' },
  { id: 'extra', name: 'Extra Time', text: 'New cards stay one round longer.' },
  { id: 'double', name: 'Double Up', text: 'Finish two cards in one round for 35 more.' },
  { id: 'hot', name: 'Hot Hand', text: 'Start each day at ×1.25.', how: 'Score in 4 rounds in a row', goal: (s) => [Math.max(s.marks?.streak ?? 0, ...Object.values(s.modes).map((m) => m.bestStreak)), 4] },
  { id: 'owl', name: 'Night Owl', text: 'Cards finished on their last round pay 15 more.', how: 'Score 100 in one round', goal: (s) => [s.marks?.round ?? 0, 100] },
  { id: 'second', name: 'Second Thoughts', text: 'Turn each saved die one number up or down.', how: 'Score 350 in Classic', goal: (s) => [mode(s, 'classic', 'best'), 350] },
  { id: 'big', name: 'Big Spender', text: 'Five-dice cards pay 45 more.', how: 'Finish ten 5-dice cards', goal: (s) => [s.marks?.fives ?? 0, 10] },
  { id: 'deep', name: 'Deep Pockets', text: 'Save three dice, not two.', how: 'Score 450 in Classic', goal: (s) => [mode(s, 'classic', 'best'), 450] },
  { id: 'sunrise', name: 'Sunrise', text: 'One card starts each day half filled.', how: 'Play the Daily 3 days running (one miss forgiven)', goal: (s) => [dailyRun(s.days), 3] },
];
export const CHARM_BY_ID = Object.fromEntries(CHARMS.map((c) => [c.id, c]));

/** Charms this player owns. Once earned they are listed in stats.charms, and stay. */
export const owned = (s) => CHARMS.filter((c) => { if (!c.goal || s.charms?.includes(c.id)) return true; const [a, b] = c.goal(s); return a >= b; }).map((c) => c.id);

// ── A run ──────────────────────────────────────────────────────────────────

export const newRun = (seed) => ({ v: 1, seed: String(seed), day: 1, charms: [], carry: [], scores: [], offer: null, phase: 'day' });
export const today = (run) => DAYS[run.day - 1];

/** The game for the run's current day. */
export function dayGame(run) {
  const { rounds, target, fog } = today(run);
  return newGame({ mode: 'week', seed: `${run.seed}/day/${run.day}`, week: { day: run.day, rounds, target, fog, grow: GROW, charms: run.charms, carry: run.carry } });
}

/** Records a finished day. Moves the run to 'night', 'won' or 'lost'. */
export function endDay(run, g, pool) {
  if (run.phase !== 'day' || !g.over || g.week.day !== run.day) return run.phase;
  run.scores.push(g.score);
  if (g.score < g.week.target) return (run.phase = 'lost');
  if (run.day === DAYS.length) return (run.phase = 'won');
  run.carry = g.carry;
  run.offer = shuffle(pool.filter((id) => !run.charms.includes(id)), rng(`${run.seed}/night/${run.day}`)).slice(0, 3);
  return (run.phase = 'night');
}

/** Takes a charm (or none), swapping one out when the hand is full, and moves to the next day. */
export function dawn(run, take = null, drop = null) {
  if (run.phase !== 'night') return false;
  if (take) {
    if (!run.offer.includes(take)) return false;
    if (run.charms.length >= HOLD) {
      if (!run.charms.includes(drop)) return false;
      run.charms = run.charms.map((c) => (c === drop ? take : c));
    } else run.charms = [...run.charms, take];
  }
  run.offer = null;
  run.day++;
  run.phase = 'day';
  return true;
}
