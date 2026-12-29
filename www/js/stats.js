// Records and milestones. Pure functions over a plain stats object.

export const emptyStats = () => ({ v: 2, modes: {}, days: {}, seen: [], earned: [] });
export const emptyMode = () => ({ games: 0, total: 0, best: 0, bestStreak: 0, bestRounds: 0, done: 0, expired: 0, placed: Array(6).fill(0), log: [] });

export const dayKey = (d = new Date()) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const fromKey = (k) => new Date(...k.split('-').map((n, i) => n - (i === 1)));
export const shiftDay = (k, by) => { const d = fromKey(k); d.setDate(d.getDate() + by); return dayKey(d); };

/** Relaxed Rush keeps its own records, apart from the standard clock. */
export const recordKey = (g) => (g.mode === 'rush' && g.relaxed ? 'relaxed' : g.mode);

/**
 * Adds a finished game exactly once (keyed by game id). Practice and tutorial
 * games never count. Only the first finished attempt at a daily counts; later
 * ones are kept beside it as replays.
 * Returns { previousBest, isBest, replay }.
 */
export function record(stats, g) {
  const none = { previousBest: 0, isBest: false, replay: false };
  if (!g.over || g.mode === 'practice' || g.mode === 'tutorial') return none;
  if (stats.seen.includes(g.id)) return none;
  stats.seen = [...stats.seen, g.id].slice(-50);

  // Feats that earn charms count in every mode.
  const k = (stats.marks ??= { round: 0, fives: 0, streak: 0 });
  k.round = Math.max(k.round, ...g.history.map((h) => h.points ?? 0));
  k.fives += g.fives ?? 0;
  k.streak = Math.max(k.streak, g.bestStreak);
  if (g.mode === 'week') return none;

  if (g.mode === 'daily') {
    const day = stats.days[g.date];
    if (day) {
      const previousBest = Math.max(day.score, day.bestReplay);
      day.replays++;
      day.bestReplay = Math.max(day.bestReplay, g.score);
      return { previousBest, isBest: false, replay: true };
    }
    stats.days[g.date] = { score: g.score, done: g.completed, rounds: g.history.map((h) => h.done), replays: 0, bestReplay: 0 };
  }

  const m = (stats.modes[recordKey(g)] ??= emptyMode());
  const previousBest = m.best;
  m.games++;
  m.total += g.score;
  m.best = Math.max(m.best, g.score);
  m.bestStreak = Math.max(m.bestStreak, g.bestStreak);
  m.bestRounds = Math.max(m.bestRounds, g.history.length);
  m.done += g.completed;
  m.expired += g.expired;
  m.placed = m.placed.map((n, i) => n + g.placed[i]);
  m.log = [...m.log, g.score].slice(-100);
  return { previousBest, isBest: g.score > previousBest, replay: false };
}

/** Days in a row with a finished daily, still alive if today's is not played yet. */
export function dailyStreak(stats, today = dayKey()) {
  let k = stats.days[today] ? today : shiftDay(today, -1), n = 0;
  while (stats.days[k]) { n++; k = shiftDay(k, -1); }
  return n;
}

const total = (s, f) => Object.values(s.modes).reduce((t, m) => t + m[f], 0);
export const DICE_SETS = [
  { id: 'ivory', name: 'Ivory', how: '', goal: () => [1, 1] },
  { id: 'sage', name: 'Sage', how: 'Finish 3 games', goal: (s) => [total(s, 'games'), 3] },
  { id: 'clay', name: 'Clay', how: 'Reach the 2× multiplier', goal: (s) => [Math.max(0, ...Object.values(s.modes).map((m) => m.bestStreak)), 4] },
  { id: 'slate', name: 'Slate', how: 'Complete 60 objectives', goal: (s) => [total(s, 'done'), 60] },
  { id: 'forest', name: 'Forest', how: 'Finish 5 daily challenges', goal: (s) => [Object.keys(s.days).length, 5] },
  { id: 'midnight', name: 'Midnight', how: 'Score 400 in Classic', goal: (s) => [s.modes.classic?.best ?? 0, 400] },
];
export const unlocked = (s) => DICE_SETS.filter((d) => { const [a, b] = d.goal(s); return a >= b || s.earned?.includes(d.id); }).map((d) => d.id);

/** Scores from the old rules are not comparable: start afresh, but keep dice already earned. */
export const upgrade = (old) => (!old || old.v === 2 ? old : { ...emptyStats(), earned: unlocked(old) });
