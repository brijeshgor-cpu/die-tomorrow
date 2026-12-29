// Game rules. No DOM, no storage, no clock: a game is a plain JSON object and
// every function here either reads it or moves it from one legal state to another.

import { rng, rollDie, shuffle } from './rng.js';
import { OBJECTIVES, BY_ID, POW7, encode } from './objectives.js';

export const ROUNDS = 10;
export const BOARD = 5;
export const FIRST = 5;  // dice in the first round
export const NEW = 3;    // new dice in every later round
export const SAVE = 2;   // most dice that can be carried into the next round
export const MULTIPLIERS = [1, 1.25, 1.5, 2];

export const ENDLESS = { start: 8, bank: 8, first: 30, step: 3 };

/**
 * Rush: no round limit, but a clock. Finished cards buy time, by size, and the
 * clock runs faster every few rounds so that every game ends. Relaxed doubles
 * both the starting time and what cards buy.
 */
export const RUSH = { start: 120, card: { 2: 4, 3: 7, 4: 11, 5: 16 }, heat: 5, every: 5, faster: 0.15 };
const ROUNDLESS = 9999;

export const multiplierFor = (streak) => MULTIPLIERS[Math.min(Math.max(streak, 1), 4) - 1];

const HAND = { at: 'hand' };

// Charms only exist in the Long Year; every other mode has none.
export const has = (g, charm) => !!g.charms?.includes(charm);
/** How many dice Tomorrow holds. */
export const saveMax = (g) => SAVE + (has(g, 'deep') ? 1 : 0);
export const CHARM = { low: 5, change: 12, double: 35, big: 45, owl: 15 };

// ── Dice and deck ──────────────────────────────────────────────────────────

function rollFor(g, round, count) {
  if (g.script?.rolls[round - 1]) return g.script.rolls[round - 1].slice();
  const r = rng(`${g.seed}/dice/${round}`);
  return Array.from({ length: count }, () => rollDie(r));
}

/** A shuffled deck, with each card's lifetime fixed at shuffle time. */
export function buildDeck(seed, pass = 0) {
  const r = rng(`${seed}/deck/${pass}`);
  return shuffle(OBJECTIVES, r).map((o) => ({ id: o.id, life: o.life + (r() < 0.25 ? 1 : 0) }));
}

/** Rounds left to play, counting the current one. */
export const roundsLeft = (g) => g.total - g.round + 1;

const cardOf = (c) => BY_ID[c.id];

/**
 * Draws the first card in the deck that suits the board. Skipped cards stay
 * where they are, so every player of a seed is dealt from the same sequence.
 */
function draw(g) {
  const left = roundsLeft(g);
  // Dice that can still reach the board before the end.
  const biggest = g.dice.length + NEW * (left - 1);
  const sizes = g.board.filter(Boolean).map((c) => cardOf(c).n);
  const open = BOARD - sizes.length;
  const small = sizes.filter((n) => n <= 3).length;
  const strict = (o) =>
    !g.board.some((c) => c && cardOf(c).fam === o.fam) &&
    !(o.end && g.board.some((c) => c && cardOf(c).end === o.end)) &&   // no two cards after the same total
    !(o.n === 5 && sizes.includes(5)) &&
    !(o.n === 2 && sizes.filter((n) => n === 2).length >= 2) &&
    !(o.n >= 4 && small + open - 1 < 2);           // always leave two quick cards
  const usable = (o) => o.n <= biggest && !g.board.some((c) => c && c.id === o.id);

  let i = g.deck.findIndex((c) => usable(cardOf(c)) && strict(cardOf(c)));
  if (i < 0) i = g.deck.findIndex((c) => usable(cardOf(c)));
  if (i < 0) {
    g.pass++;
    g.deck.push(...buildDeck(g.week?.deal ?? g.seed, g.pass));
    return draw(g);
  }
  const [c] = g.deck.splice(i, 1);
  // Never promise rounds that do not exist (Endless can still earn more).
  const life = g.mode === 'endless' ? c.life : Math.min(c.life + (has(g, 'extra') ? 1 : 0), left);
  return { uid: g.nextUid++, id: c.id, life, left: life, slots: Array(cardOf(c).n).fill(0) };
}

function fillBoard(g) {
  const added = [];
  for (let i = 0; i < BOARD; i++) {
    if (!g.board[i]) {
      g.board[i] = draw(g);
      added.push(g.board[i].uid);
    }
  }
  // The last place is the widest on screen; a five-dice card always gets it.
  const big = g.board.findIndex((c) => cardOf(c).n === 5), end = BOARD - 1;
  if (big >= 0 && big !== end && cardOf(g.board[end]).n < 5) [g.board[big], g.board[end]] = [g.board[end], g.board[big]];
  return added;
}

// ── Lifecycle ──────────────────────────────────────────────────────────────

/**
 * @param {{mode: string, seed: string, date?: string, script?: object}} opts
 *   script fixes rolls and cards, and is used only by the tutorial.
 *   week describes one day of the Long Year: { day, rounds, target, charms, carry, grow, fog, deal }.
 *   deal seeds the cards apart from the dice, so a replayed week has the same cards but new rolls.
 */
export function newGame({ mode, seed, date = null, script = null, relaxed = false, week = null }) {
  const g = {
    v: 2, mode, seed: String(seed), date, script,
    round: 1, total: script?.total ?? week?.rounds ?? ({ endless: ENDLESS.start, rush: ROUNDLESS }[mode] ?? ROUNDS),
    score: 0, streak: 0, bestStreak: 0,
    completed: 0, expired: 0,
    placed: Array(6).fill(0), wasted: Array(6).fill(0),
    history: [], board: Array(BOARD).fill(null),
    deck: [], pass: 0, nextUid: 1, nextDie: 1,
    dice: [], undo: [], over: false,
    meter: 0, goal: ENDLESS.first,
  };
  if (mode === 'rush') Object.assign(g, { relaxed, clock: RUSH.start * 1000 * (relaxed ? 2 : 1), lasted: 0 });
  g.deck = script ? script.cards.map((c) => ({ ...c })) : buildDeck(week?.deal ?? seed);
  if (week) {
    const { charms, carry, ...rules } = week;
    Object.assign(g, { charms: [...charms], week: rules, carry: [], streak: charms.includes('hot') ? 1 : 0 });
  }
  // A new day of the week starts like any other round: what was saved, plus three.
  const old = week?.day > 1 ? week.carry : [], fresh = (week?.day > 1 ? NEW : FIRST) + (has(g, 'early') ? 1 : 0);
  const from = week?.day > 1 ? saveMax(g) : 0;
  g.dice = [
    ...old.map((v, i) => ({ id: g.nextDie++, v, kept: true, spot: i, loc: HAND })),
    ...rollFor(g, 1, fresh).map((v, i) => ({ id: g.nextDie++, v, kept: false, spot: from + i, loc: HAND })),
  ];
  fillBoard(g);
  if (has(g, 'sunrise')) sunrise(g);
  return g;
}

/** Half fills one of the bigger cards with dice that can still finish it. */
function sunrise(g) {
  const r = rng(`${g.seed}/sunrise`);
  const c = [4, 5, 3].map((n) => g.board.find((x) => cardOf(x).n === n)).find(Boolean);
  if (!c) return;
  const { ways, n } = cardOf(c);
  for (let i = 0; i < Math.floor(n / 2); i++) {
    const fit = [1, 2, 3, 4, 5, 6].filter((v) => ways[encode(c.slots) + v * POW7[i]]);
    c.slots[i] = fit[Math.floor(r() * fit.length)];
  }
}

// ── Reading a round ────────────────────────────────────────────────────────

export const cardByUid = (g, uid) => g.board.find((c) => c.uid === uid);
export const dieById = (g, id) => g.dice.find((d) => d.id === id);
export const isUsed = (d) => d.loc.at === 'slot' || d.loc.at === 'waste';
export const savedCount = (g) => g.dice.filter((d) => d.loc.at === 'save').length;
export const handCount = (g) => g.dice.filter((d) => d.loc.at === 'hand').length;
/** Dice that must still be played or discarded because Tomorrow cannot hold them. */
export const mustUse = (g) => Math.max(0, handCount(g) - (saveMax(g) - savedCount(g)));

/** True when a card needs more dice than its remaining rounds can supply. */
export const outOfReach = (g, c) => c.slots.filter((v) => !v).length > g.dice.length + NEW * (c.left - 1);

/** Slot values including this round's unconfirmed dice, optionally ignoring some. */
export function slotsNow(g, card, except = []) {
  const s = card.slots.slice();
  for (const d of g.dice) {
    if (d.loc.at === 'slot' && d.loc.uid === card.uid && !except.includes(d.id)) s[d.loc.i] = d.v;
  }
  return s;
}

export const isFilled = (g, card) => slotsNow(g, card).every(Boolean);

export function dieAt(g, loc) {
  return g.dice.find((d) => d.loc.at === loc.at && d.loc.uid === loc.uid && d.loc.i === loc.i);
}

/** Why a move is refused, or null when it is legal. */
export function refusal(g, dieId, loc) {
  if (g.over) return 'over';
  const die = dieById(g, dieId);
  if (!die) return 'no-die';
  if (loc.at === 'hand') return null;

  if (loc.at === 'save') {
    if (!(loc.i >= 0 && loc.i < saveMax(g))) return 'no-slot';
    return null;                       // an occupied space swaps
  }
  if (loc.at === 'waste') return null;

  if (loc.at === 'slot') {
    const card = cardByUid(g, loc.uid);
    if (!card || !(loc.i >= 0 && loc.i < card.slots.length)) return 'no-slot';
    if (card.slots[loc.i]) return 'locked';
    const guest = dieAt(g, loc);
    const s = slotsNow(g, card, [dieId, guest?.id]);
    if (!BY_ID[card.id].ways[encode(s) + die.v * POW7[loc.i]]) return 'no-fit';
    return null;
  }
  return 'no-slot';
}

/** Faces a slot would accept as things stand, for explaining a refusal. */
export function accepts(g, card, i, except = []) {
  const s = slotsNow(g, card, except);
  if (s[i]) return [];
  return [1, 2, 3, 4, 5, 6].filter((v) => BY_ID[card.id].ways[encode(s) + v * POW7[i]]);
}

/** Whether a card can still be completed this round with the dice on the table. */
export function finishableNow(g, card) {
  const { ways } = BY_ID[card.id], dice = g.dice.map((d) => d.v);
  const fill = (code, i, used) => {
    if (i === card.slots.length) return true;
    if (card.slots[i]) return fill(code, i + 1, used);
    return dice.some((v, d) => !(used & (1 << d)) && ways[code + v * POW7[i]] && fill(code + v * POW7[i], i + 1, used | (1 << d)));
  };
  return fill(encode(card.slots), 0, 0);
}

/** Every slot on the board this die could legally take right now. */
export function legalSlots(g, dieId) {
  const out = [];
  for (const c of g.board) {
    for (let i = 0; i < c.slots.length; i++) {
      const loc = { at: 'slot', uid: c.uid, i };
      if (!refusal(g, dieId, loc)) out.push(loc);
    }
  }
  return out;
}

export const canConfirm = (g) => !g.over && handCount(g) === 0 && savedCount(g) <= saveMax(g);

/** What a card pays, before the multiplier, if it is finished with these dice. */
export function worth(g, c, slots = slotsNow(g, c)) {
  const { pts, n } = cardOf(c);
  let p = pts + (c.grown ?? 0);
  if (n === 2 && has(g, 'change')) p += CHARM.change;
  if (n === 5 && has(g, 'big')) p += CHARM.big;
  if (has(g, 'low')) p += CHARM.low * slots.filter((v) => v === 1 || v === 2).length;
  return has(g, 'owl') && c.left === 1 ? p + CHARM.owl : p;
}
const together = (g, n) => (n > 1 && has(g, 'double') ? CHARM.double : 0);

/** Points this round would score if it were confirmed as it stands. */
export function pending(g) {
  const cards = g.board.filter((c) => isFilled(g, c));
  const base = cards.reduce((t, c) => t + worth(g, c), 0) + together(g, cards.length);
  const mult = multiplierFor(g.streak + 1);
  return { cards, base, mult, points: Math.round(base * mult) };
}

// ── Moves within a round ───────────────────────────────────────────────────

const snapshot = (g) => g.dice.map((d) => ({ id: d.id, loc: d.loc, v: d.v }));

/** Moves a die. Returns null on success or the reason it was refused. */
export function move(g, dieId, loc) {
  const why = refusal(g, dieId, loc);
  if (why) return why;
  const die = dieById(g, dieId);
  const here = die.loc;
  if (here.at === loc.at && here.uid === loc.uid && here.i === loc.i) return null;

  const before = snapshot(g);
  const guest = loc.at === 'slot' || loc.at === 'save' ? dieAt(g, loc) : null;
  if (guest) {
    guest.loc = HAND;
    die.loc = { ...loc };
    // A true swap when the displaced die is welcome where this one came from.
    if (here.at !== 'hand' && !refusal(g, guest.id, here)) guest.loc = here;
  } else {
    die.loc = { ...loc };
  }
  g.undo.push(before);
  return null;
}

/** Second Thoughts: a saved die in hand may be turned one up or down from how it was saved. */
export function canTurn(g, id, by) {
  const d = dieById(g, id);
  if (!d?.kept || d.loc.at !== 'hand' || !has(g, 'second') || g.over) return false;
  const v = d.v + by;
  return v >= 1 && v <= 6 && Math.abs(v - (d.base ?? d.v)) <= 1;
}
export function turn(g, id, by) {
  if (!canTurn(g, id, by)) return false;
  g.undo.push(snapshot(g));
  const d = dieById(g, id);
  d.base ??= d.v;
  d.v += by;
  return true;
}

/** Sends whatever is left in hand to Tomorrow, if it fits. */
export function saveRest(g) {
  const hand = g.dice.filter((d) => d.loc.at === 'hand');
  if (!hand.length || mustUse(g)) return false;
  for (const d of hand) {
    const i = [0, 1, 2].find((n) => !dieAt(g, { at: 'save', i: n }));
    d.loc = { at: 'save', i };
  }
  return true;
}

export function undo(g) {
  const last = g.undo.pop();
  if (!last) return false;
  for (const { id, loc, v } of last) Object.assign(dieById(g, id), { loc, v: v ?? dieById(g, id).v });
  return true;
}

// ── Ending a round ─────────────────────────────────────────────────────────

/**
 * Locks this round's dice, scores it, ages the board and deals the next round.
 * Returns a description of what happened for the UI to animate, or null.
 */
export function confirm(g) {
  if (!canConfirm(g)) return null;
  const ev = { round: g.round, scored: [], expired: [], added: [], base: 0, mult: 1, points: 0, extra: 0, time: 0, net: false, over: false };

  for (const d of g.dice) {
    if (d.loc.at === 'slot') {
      cardByUid(g, d.loc.uid).slots[d.loc.i] = d.v;
      g.placed[d.v - 1]++;
    } else if (d.loc.at === 'waste') g.wasted[d.v - 1]++;
  }

  for (let i = 0; i < BOARD; i++) {
    const c = g.board[i];
    if (c.slots.every(Boolean)) {
      const pts = worth(g, c, c.slots);
      ev.scored.push({ uid: c.uid, id: c.id, pts });
      ev.base += pts;
      if (c.slots.length === 5) g.fives = (g.fives ?? 0) + 1;
      g.board[i] = null;
    } else if (--c.left <= 0) {
      ev.expired.push({ uid: c.uid, id: c.id });
      g.board[i] = null;
    } else if (g.week?.grow) c.grown = (c.grown ?? 0) + g.week.grow;
  }
  ev.base += together(g, ev.scored.length);

  // Safety Net forgives one empty round a day.
  if (!ev.scored.length && g.streak && has(g, 'net') && !g.netUsed) ev.net = g.netUsed = true;
  else g.streak = ev.scored.length ? g.streak + 1 : 0;
  g.bestStreak = Math.max(g.bestStreak, g.streak);
  if (ev.scored.length) ev.mult = multiplierFor(g.streak);
  ev.points = Math.round(ev.base * ev.mult);
  g.score += ev.points;
  g.completed += ev.scored.length;
  g.expired += ev.expired.length;
  g.history.push({ base: ev.base, mult: ev.mult, points: ev.points, done: ev.scored.length });

  if (g.mode === 'endless') ev.extra = earnRounds(g, ev.base);
  if (g.mode === 'rush' && g.clock > 0) g.clock += (ev.time = timeFor(g, ev.scored)) * 1000;

  const kept = g.dice.filter((d) => d.loc.at === 'save').sort((a, b) => a.loc.i - b.loc.i);
  g.undo = [];

  if (g.round >= g.total) {
    // Anything still open ran out of tomorrows.
    for (const c of g.board) if (c) { ev.expired.push({ uid: c.uid, id: c.id }); g.expired++; }
    g.board = g.board.map(() => null);
    if (g.week) g.carry = kept.map((d) => d.v);
    g.dice = [];
    g.deck = [];
    ev.over = g.over = true;
    return ev;
  }

  g.round++;
  // Three new dice whatever was saved: spending all five leaves three tomorrow.
  g.dice = [
    ...kept.map((d, i) => ({ id: d.id, v: d.v, kept: true, spot: i, loc: HAND })),
    ...rollFor(g, g.round, NEW).map((v, i) => ({ id: g.nextDie++, v, kept: false, spot: saveMax(g) + i, loc: HAND })),
  ];
  ev.added = fillBoard(g);
  return ev;
}

// ── Rush ───────────────────────────────────────────────────────────────────

/** Seconds earned by the cards finished in one round. */
function timeFor(g, scored) {
  const cards = scored.reduce((t, s) => t + RUSH.card[BY_ID[s.id].n], 0);
  return (cards + (g.streak === MULTIPLIERS.length ? RUSH.heat : 0)) * (g.relaxed ? 2 : 1);
}

/** How fast the clock runs: 1 is real time. */
export const pace = (g) => 1 + RUSH.faster * Math.floor((g.round - 1) / RUSH.every);

/** Runs the clock for some real milliseconds of thinking. Returns true once it is empty. */
export function tick(g, ms) {
  if (g.over) return false;
  g.lasted += ms;
  g.clock = Math.max(0, g.clock - ms * pace(g));
  return g.clock === 0;
}

/**
 * Sunset. Cards already filled still score; the rest of the round is lost.
 * An unfinished round that scored nothing is left out of the history.
 */
export function timeUp(g) {
  g.clock = 0;
  g.total = g.round;
  for (const d of g.dice) if (d.loc.at === 'hand') d.loc = { at: 'waste' };
  const ev = confirm(g);
  if (ev && !ev.scored.length && g.history.length > 1) g.history.pop();
  return ev;
}

/**
 * Endless: objective points (before the multiplier) fill a meter, and each full
 * meter buys one round. The goal rises every time, so no farm lasts forever.
 */
function earnRounds(g, base) {
  let extra = 0;
  g.meter += base;
  while (g.meter >= g.goal) {
    g.meter -= g.goal;
    g.goal += ENDLESS.step;
    if (g.total - g.round < ENDLESS.bank) { g.total++; extra++; }
  }
  return extra;
}
