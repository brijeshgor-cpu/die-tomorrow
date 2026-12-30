// The Long Year: one short game for every real day, seven to a week, and the
// charms that bend its rules. Missing a target costs a charm, never the week.
// Pure functions over plain objects, like the engine.
import { newGame } from './engine.js';
import { rng, shuffle } from './rng.js';

export const HOLD = 3;        // most charms carried at once
export const WIN = 5;         // targets beaten that win a week
export const GROW = 5;        // points a card gains for every round it waits
export const FIRST_YEAR = 2026;

export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'].map((name) => ({ name }));
const BASE = [80, 100, 120, 140, 160, 180, 280];

// ── The calendar ───────────────────────────────────────────────────────────
// Weeks run Monday to Sunday and are numbered as calendars do (ISO 8601), so
// week 1 holds the year's first Thursday and a few years have a 53rd week.

const DAY = 864e5;
const thursday = (ms) => ms + (3 - ((new Date(ms).getUTCDay() + 6) % 7)) * DAY;
/** The week a date falls in, by the player's own clock, like '2026-53'. */
export function weekKey(d = new Date()) {
  const t = thursday(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())), y = new Date(t).getUTCFullYear();
  return `${y}-${String(1 + Math.floor((t - Date.UTC(y, 0, 1)) / (7 * DAY))).padStart(2, '0')}`;
}
export const keyFor = (year, n) => `${year}-${String(n).padStart(2, '0')}`;
export const yearOf = (key) => Number(key.slice(0, 4));
export const numberOf = (key) => Number(key.slice(5));
export const weeksIn = (year) => numberOf(weekKey(new Date(year, 11, 28)));
/** Monday and Sunday of a week, as local dates. */
export function span(key) {
  const mon = new Date(thursday(Date.UTC(yearOf(key), 0, 4)) - 3 * DAY + (numberOf(key) - 1) * 7 * DAY);
  return [0, 6].map((n) => new Date(mon.getUTCFullYear(), mon.getUTCMonth(), mon.getUTCDate() + n));
}

/** How many of a week's days can be played: up to today this week, all of a past one. */
export function daysOpen(key, now = new Date()) {
  const k = weekKey(now);
  return key < k ? 7 : key > k ? 0 : ((now.getDay() + 6) % 7) + 1;
}

/** What a week asks for: random targets and a random foggy day, the same for every player. */
export function plan(key) {
  const r = rng(`year/${key}`), hard = 0.85 + r() * 0.3, fog = 1 + Math.floor(r() * 5);
  return DAYS.map(({ name }, i) => ({
    name, rounds: i === 6 ? 7 : 5, fog: i === fog,
    target: Math.round((BASE[i] * hard * (0.88 + r() * 0.24)) / 5) * 5,
    note: i === fog ? 'Fog hides how long each card will stay.' : i === 6 ? 'The big finish: seven rounds, and nothing left to save for.' : '',
  }));
}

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
  { id: 'sunrise', name: 'Sunrise', text: 'One card starts each day half filled.', how: 'Play the Long Year 3 days running (one miss forgiven)', goal: (s) => [dailyRun(s.days), 3] },
];
export const CHARM_BY_ID = Object.fromEntries(CHARMS.map((c) => [c.id, c]));

/** Charms this player owns. Once earned they are listed in stats.charms, and stay. */
export const owned = (s) => CHARMS.filter((c) => { if (!c.goal || s.charms?.includes(c.id)) return true; const [a, b] = c.goal(s); return a >= b; }).map((c) => c.id);

// ── A run ──────────────────────────────────────────────────────────────────

/**
 * One attempt at a week. key fixes its cards and targets; seed fixes the dice
 * and the charms on offer. Everyone's first attempt shares a seed, so scores
 * can be compared; replays pass their own.
 */
export const newRun = (key, seed = `first/${key}`) => ({ v: 3, key, days: plan(key), seed: String(seed), day: 1, charms: [], carry: [], scores: [], offer: null, phase: 'day' });
export const today = (run) => run.days[run.day - 1];
export const unfinished = (run) => !!run && run.phase !== 'done';
export const hit = (run, i) => run.scores[i] != null && run.scores[i] >= run.days[i].target;
/** Targets beaten so far. */
export const suns = (run) => run.scores.filter((_, i) => hit(run, i)).length;
export const totalOf = (run) => run.scores.reduce((a, b) => a + (b ?? 0), 0);

/** Brings runs saved by earlier versions up to date. */
export function modern(run, key = weekKey()) {
  if (!run || run.v === 3) return run;
  const days = run.days ?? plan(key).map((d, i) => ({ ...d, target: BASE[i], fog: i === 3, note: i === 6 ? d.note : i === 3 ? 'Fog hides how long each card will stay.' : '' }));
  return { ...run, v: 3, key: run.key ?? key, days, phase: run.phase === 'won' || run.phase === 'lost' ? 'done' : run.phase };
}

/** Keeps the best of every attempt at a week in stats.weeks. Returns true for a better total than before. */
export function recordWeek(stats, run) {
  const w = ((stats.weeks ??= {})[run.key] ??= { tries: 0, wins: 0, best: 0, suns: 0 });
  const total = totalOf(run), beat = w.tries > 0 && total > w.best;
  w.tries++;
  w.suns = Math.max(w.suns ?? 0, suns(run));
  w.best = Math.max(w.best, total);
  if (suns(run) >= WIN) w.wins++;
  return beat;
}

/** The game for the run's current day. */
export function dayGame(run) {
  const { rounds, target, fog } = today(run);
  return newGame({ mode: 'week', seed: `${run.seed}/day/${run.day}`, week: { day: run.day, rounds, target, fog, grow: GROW, deal: `year/${run.key}/${run.day}`, charms: run.charms, carry: run.carry } });
}

/** Records a finished day. A beaten target brings a choice of charms that night. */
export function endDay(run, g, pool) {
  if (run.phase !== 'day' || !g.over || g.week.day !== run.day) return run.phase;
  run.scores.push(g.score);
  run.last = g.history.map((h) => h.done);
  if (run.day === DAYS.length) return (run.phase = 'done');
  run.carry = g.carry;
  run.offer = g.score < g.week.target ? [] : shuffle(pool.filter((id) => !run.charms.includes(id)), rng(`${run.seed}/night/${run.day}`)).slice(0, 3);
  return (run.phase = 'night');
}

/** Leaves days unplayed, up to the day given. Saved dice are kept. */
export function skipTo(run, day) {
  while (run.phase === 'day' && run.day < Math.min(day, DAYS.length)) { run.scores.push(null); run.day++; }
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
