// Computer players. Used by the simulator to balance the game and by Practice
// mode to suggest a move. They see exactly what a person sees: no peeking at rolls.

import { BY_ID, POW7, encode } from './objectives.js';
import { NEW, SAVE, CHARM, has, saveMax, multiplierFor, roundsLeft } from './engine.js';

const DRAWS = 13;
const BITS = Array.from({ length: 256 }, (_, n) => [0, 1, 2, 3, 4, 5, 6, 7].filter((i) => n & (1 << i)).length);

/**
 * chance(o)[code + m * 7^n]: probability of completing objective o from a partly
 * filled state if m more random dice are offered one at a time, played perfectly.
 */
function chance(o) {
  if (o.chance) return o.chance;
  const size = POW7[o.n];
  const t = new Float32Array(size * DRAWS);
  const digit = (code, i) => Math.floor(code / POW7[i]) % 7;
  for (let code = 0; code < size; code++) {
    let full = true;
    for (let i = 0; i < o.n; i++) if (!digit(code, i)) full = false;
    if (full) t[code] = o.ways[code];
  }
  for (let m = 1; m < DRAWS; m++) {
    const prev = (m - 1) * size, cur = m * size;
    for (let code = 0; code < size; code++) {
      if (!o.ways[code]) continue;
      const stay = t[prev + code];
      let total = 0;
      for (let v = 1; v <= 6; v++) {
        let best = stay;
        for (let i = 0; i < o.n; i++) {
          if (!digit(code, i)) best = Math.max(best, t[prev + code + v * POW7[i]]);
        }
        total += best;
      }
      t[cur + code] = total / 6;
    }
  }
  return (o.chance = t);
}

export function odds(o, code, draws) {
  const t = chance(o), size = POW7[o.n];
  const m = Math.min(Math.max(draws, 0), DRAWS - 1), lo = Math.floor(m), f = m - lo;
  const a = t[code + lo * size];
  return f ? a + f * (t[code + (lo + 1) * size] - a) : a;
}

/** Of the three new dice each round, roughly how many one objective can draw on. */
const SHARE = 1.5;

// Each strategy prices one card after a set of dice is added to it.
//   card(ctx) -> value;  ctx: { o, left, after, count, done, mult, ahead }
//   scoring: extra value if at least one objective completes this round
//   plan:    whether it plays out possible next rounds before choosing
export const STRATEGIES = {
  immediate: {
    label: 'Immediate scoring',
    card: ({ pts, count, done, mult }) => (done ? pts * mult : count * 0.5),
  },
  highvalue: {
    label: 'High-value first',
    card: ({ o, count, done }) => count * o.pts + (done ? o.pts * 3 : 0),
  },
  deadline: {
    label: 'Deadline first',
    card: ({ o, left, count, done }) => count * 40 / left + (done ? o.pts : 0),
  },
  streak: {
    label: 'Streak first',
    card: ({ o, left, after, count, done }) => (done ? 5 - count * 4 : 12 * odds(o, after, (left - 1) * SHARE) * count),
    scoring: () => 1000,
  },
  planner: {
    label: 'Forward planning',
    plan: true,
    card: ({ o, pts, left, after, done, mult, ahead }) =>
      done ? pts * mult + 11 : pts * ahead * odds(o, after, (left - 1) * SHARE),
    // Keeping a streak alive is worth more while there are rounds left to use it.
    scoring: (rounds) => Math.min(rounds - 1, 4) * 4,
  },
};

// The same judgement without looking at tomorrow: isolates what saving dice is worth.
STRATEGIES.todayonly = { ...STRATEGIES.planner, label: 'Planner, blind to tomorrow', plan: false };

// What the saving decision is worth: the same planner with it taken away.
STRATEGIES.neversave = { ...STRATEGIES.planner, label: 'Planner, never saves', most: 0 };
STRATEGIES.alwaystwo = { ...STRATEGIES.planner, label: 'Planner, always saves two', least: 2 };

/** Chooses a full round. Returns { moves: [{die, uid, i}], waste: [die], save: [die, ...] }. */
export function choose(g, strategy, rand = Math.random) {
  if (strategy === 'random') return chooseRandom(g, rand);
  const S = STRATEGIES[strategy];
  const state = {
    // extra: points a card has gained from growing or from charms that pay by size
    cards: g.board.map((c) => ({ o: BY_ID[c.id], left: c.left, code: encode(c.slots), extra: (c.grown ?? 0) + (has(g, 'change') && c.slots.length === 2 ? CHARM.change : 0) + (has(g, 'big') && c.slots.length === 5 ? CHARM.big : 0) })),
    low: has(g, 'low'), owl: has(g, 'owl'), most: saveMax(g), grow: g.week?.grow ?? 0,
    // The last round of a day still has a tomorrow, except on Sunday.
    keep: g.week && g.week.day < 7 && roundsLeft(g) === 1 ? 6 : 0,
    dice: g.dice.map((d) => d.v), streak: g.streak, rounds: roundsLeft(g),
  };
  const options = solve(state, S, rand, S.plan ? LOOK.options : 1);
  const best = S.plan && state.rounds > 1 ? lookAhead(state, options, S, rand) : options[0];
  return {
    v: best.v,
    moves: best.moves.map((m) => ({ die: g.dice[m.d], uid: g.board[m.k].uid, i: m.i })),
    waste: g.dice.filter((_, d) => best.use & ~best.mask & (1 << d)),
    save: g.dice.filter((_, d) => !(best.use & (1 << d))),
  };
}

const LOOK = { options: 14, samples: 8 };

/**
 * Plays each promising round, rolls a few possible tomorrows with the saved
 * dice, and keeps the option whose average next round is worth most.
 */
function lookAhead(state, options, S, rand) {
  const rolls = Array.from({ length: LOOK.samples }, () => Array.from({ length: NEW }, () => 1 + Math.floor(rand() * 6)));
  let best = null;
  for (const op of options) {
    const kept = state.dice.filter((_, d) => !(op.use & (1 << d)));
    const codes = state.cards.map((k) => k.code);
    for (const m of op.moves) codes[m.k] += state.dice[m.d] * POW7[m.i];
    const cards = [];
    state.cards.forEach((k, n) => {
      if (!op.done.includes(n) && k.left > 1) cards.push({ o: k.o, left: k.left - 1, code: codes[n], extra: k.extra + state.grow });
    });
    const next = { ...state, keep: 0, cards, streak: op.done.length ? state.streak + 1 : 0, rounds: state.rounds - 1 };
    let v = 0;
    for (const roll of rolls) v += solve({ ...next, dice: [...kept, ...roll] }, S, rand, 1)[0].v;
    v = v / rolls.length + op.now;
    if (!best || v > best.v) best = { ...op, v };
  }
  return best;
}

/** Ranks complete rounds by value under a strategy, best first. */
function solve(state, S, rand, keepTop) {
  const { cards, dice, streak, rounds, low, owl, most, keep } = state;
  const N = dice.length, FULL = 1 << N;
  const mult = multiplierFor(streak + 1);
  const ahead = (mult + multiplierFor(streak + 2)) / 2;

  // Best way to put each subset of dice on each card.
  const fits = cards.map(({ o, left, code, extra }) => {
    const value = new Float64Array(FULL).fill(-Infinity), path = Array(FULL), done = new Uint8Array(FULL);
    let empty = 0;
    for (let i = 0; i < o.n; i++) if (!(Math.floor(code / POW7[i]) % 7)) empty++;
    const ctx = { o, pts: 0, left, after: 0, count: 0, done: false, mult, ahead };
    const visit = (from, after, mask, count, tail) => {
      const full = count === empty;
      ctx.after = after; ctx.count = count; ctx.done = full;
      ctx.pts = o.pts + extra;
      if (low) for (let i = 0; i < o.n; i++) { const d = Math.floor(after / POW7[i]) % 7; if (d === 1 || d === 2) ctx.pts += CHARM.low; }
      if (owl && left === 1) ctx.pts += CHARM.owl;
      const v = S.card(ctx) + (count ? rand() * 1e-3 : 0);
      if (v > value[mask]) { value[mask] = v; path[mask] = tail; done[mask] = full ? 1 : 0; }
      if (full) return;
      for (let d = from; d < N; d++) {
        for (let i = 0; i < o.n; i++) {
          if (Math.floor(after / POW7[i]) % 7) continue;
          const next = after + dice[d] * POW7[i];
          if (o.ways[next]) visit(d + 1, next, mask | (1 << d), count + 1, { d, i, tail });
        }
      }
    };
    visit(0, code, 0, 0, null);
    const masks = [];
    for (let m = 0; m < FULL; m++) if (value[m] > -Infinity) masks.push(m);
    return { value, path, done, masks };
  });

  // Combine cards. Layer index: dice used, and whether anything completes.
  let layer = Array(FULL * 2).fill(null);
  layer[0] = { v: 0, m: 0, prev: null };
  for (const f of fits) {
    const next = Array(FULL * 2).fill(null);
    for (let s = 0; s < FULL * 2; s++) {
      const cur = layer[s];
      if (!cur) continue;
      const mask = s >> 1;
      for (const m of f.masks) {
        if (m & mask) continue;
        const t = ((m | mask) << 1) | (s & 1) | f.done[m], v = cur.v + f.value[m];
        if (!next[t] || v > next[t].v) next[t] = { v, m, prev: cur };
      }
    }
    layer = next;
  }

  const bonus = S.scoring ? S.scoring(rounds) : 0;
  const found = [];
  for (let use = 0; use < FULL; use++) {
    const kept = N - BITS[use];
    if (kept > (S.most ?? most) || kept < Math.min(S.least ?? 0, N)) continue;
    for (let s = 0; s < FULL * 2; s++) {
      const cur = layer[s], mask = s >> 1;
      if (!cur || mask & ~use) continue;
      const v = cur.v + (s & 1 ? bonus : 0) + kept * keep + rand() * 1e-3;
      if (keepTop === 1) { if (!found[0] || v > found[0].v) found[0] = { v, mask, use, cur, scores: s & 1 }; } else found.push({ v, mask, use, cur, scores: s & 1 });
    }
  }
  found.sort((a, b) => b.v - a.v);
  return found.slice(0, keepTop).map(({ v, mask, use, cur, scores }) => {
    const moves = [], done = [];
    let now = scores ? bonus : 0;
    for (let k = fits.length - 1, c = cur; k >= 0; k--, c = c.prev) {
      for (let p = fits[k].path[c.m]; p; p = p.tail) moves.push({ k, d: p.d, i: p.i });
      if (fits[k].done[c.m]) { done.push(k); now += fits[k].value[c.m]; }
    }
    return { v, now, mask, use, moves, done };
  });
}

function chooseRandom(g, rand) {
  const dice = g.dice.slice();
  for (let i = dice.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [dice[i], dice[j]] = [dice[j], dice[i]];
  }
  const slots = new Map(g.board.map((c) => [c.uid, c.slots.slice()]));
  const moves = [], waste = [];
  const keep = Math.floor(rand() * (SAVE + 1)), use = dice.length - keep;
  for (const die of dice.slice(0, use)) {
    const legal = [];
    for (const c of g.board) {
      const s = slots.get(c.uid), code = encode(s);
      s.forEach((v, i) => { if (!v && BY_ID[c.id].ways[code + die.v * POW7[i]]) legal.push({ die, uid: c.uid, i }); });
    }
    if (!legal.length) { waste.push(die); continue; }
    const m = legal[Math.floor(rand() * legal.length)];
    slots.get(m.uid)[m.i] = die.v;
    moves.push(m);
  }
  return { moves, waste, save: dice.slice(use) };
}

