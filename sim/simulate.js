// Plays many games with each strategy on the same seeds and reports balance.
//   node sim/simulate.js [games per strategy] [--json file] [--mode endless]
import { writeFileSync } from 'node:fs';
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { newGame, move, confirm, canConfirm } from '../www/js/engine.js';
import { OBJECTIVES, BY_ID } from '../www/js/objectives.js';
import { choose, STRATEGIES } from '../www/js/planner.js';
import { rng } from '../www/js/rng.js';

const args = process.argv.slice(2);
const flag = (n) => (args.includes(n) ? args[args.indexOf(n) + 1] : null);
const GAMES = Number(args[0]) || 10000;
const MODE = flag('--mode') ?? 'classic';
const NAMES = ['random', ...Object.keys(STRATEGIES)];

const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const q = (s, p) => s[Math.min(s.length - 1, Math.floor(p * s.length))];
const corr = (a, b) => { const x = mean(a), y = mean(b); return mean(a.map((v, i) => (v - x) * (b[i] - y))) / (sd(a) * sd(b)); };
const pct = (x) => (100 * x).toFixed(1) + '%';

function play(name, i, log) {
  const g = newGame({ mode: MODE, seed: `sim-${i}` });
  const rand = rng(`ai/${name}/${i}`);
  let guard = 0;
  while (!g.over) {
    if (++guard > 2000) throw new Error('game did not end');
    const p = choose(g, name, rand);
    for (const m of p.moves) must(move(g, m.die.id, { at: 'slot', uid: m.uid, i: m.i }));
    for (const d of p.waste) must(move(g, d.id, { at: 'waste' }));
    if (g.round < g.total) log.saves[p.save.length] = (log.saves[p.save.length] ?? 0) + 1;
    p.save.forEach((d, k) => must(move(g, d.id, { at: 'save', i: k })));
    if (!canConfirm(g)) throw new Error('incomplete round');
    const ev = confirm(g);
    for (const c of ev.scored) log.done[c.id]++;
    for (const c of ev.expired) log.lost[c.id]++;
  }
  return g;
}
const must = (why) => { if (why) throw new Error('illegal move: ' + why); };
const zero = () => Object.fromEntries(OBJECTIVES.map((o) => [o.id, 0]));

/** Plays games [from, to) with one strategy and returns raw tallies. */
function batch(name, from, to) {
  const r = { name, from, scores: [], rounds: [], done: zero(), lost: zero(), scoring: 0, placed: Array(6).fill(0), wasted: Array(6).fill(0), mults: {}, saves: {} };
  for (let i = from; i < to; i++) {
    const g = play(name, i, r);
    r.scores.push(g.score); r.rounds.push(g.history.length);
    for (const h of g.history) if (h.done) { r.scoring++; r.mults[h.mult] = (r.mults[h.mult] ?? 0) + 1; }
    g.placed.forEach((n, k) => (r.placed[k] += n)); g.wasted.forEach((n, k) => (r.wasted[k] += n));
  }
  return r;
}

if (!isMainThread) {
  parentPort.on('message', (job) => parentPort.postMessage(batch(...job)));
} else await main();

async function main() {
const t0 = Date.now(), jobs = [], parts = [];
const STEP = Math.max(50, Math.ceil(GAMES / 40));
for (const n of NAMES) for (let i = 0; i < GAMES; i += STEP) jobs.push([n, i, Math.min(GAMES, i + STEP)]);
await Promise.all(Array.from({ length: availableParallelism() }, () => new Promise((resolve, reject) => {
  const w = new Worker(new URL(import.meta.url), { argv: args });
  const next = () => { const j = jobs.pop(); if (j) w.postMessage(j); else { w.terminate(); resolve(); } };
  w.on('message', (r) => { parts.push(r); next(); });
  w.on('error', reject);
  next();
})));

const out = {}, add = (a, b) => { for (const k in b) a[k] = (a[k] ?? 0) + b[k]; return a; };
const total = (x) => Object.values(x).reduce((a, b) => a + b, 0);
for (const name of NAMES) {
  const set = parts.filter((p) => p.name === name).sort((a, b) => a.from - b.from);
  const all = (k, init) => set.reduce((t, p) => add(t, p[k]), init);
  const scores = set.flatMap((p) => p.scores), rounds = set.flatMap((p) => p.rounds);
  const log = { done: all('done', {}), lost: all('lost', {}) }, placed = all('placed', []), wasted = all('wasted', []);
  const done = total(log.done), lost = total(log.lost), s = scores.slice().sort((a, b) => a - b);
  out[name] = { name, scores, log, mean: mean(scores), sd: sd(scores), p5: q(s, .05), p25: q(s, .25), p50: q(s, .5), p75: q(s, .75), p95: q(s, .95), max: s.at(-1), min: s[0],
    done: done / GAMES, completion: done / (done + lost), expiry: lost / (done + lost), waste: total(wasted) / (total(placed) + total(wasted)),
    scoring: set.reduce((t, p) => t + p.scoring, 0) / total(rounds), rounds: mean(rounds), maxRounds: Math.max(...rounds), placed, wasted, mults: all('mults', {}), saves: all('saves', {}) };
}

console.log(`${MODE}: ${GAMES} games x ${NAMES.length} strategies, same seeds (${((Date.now() - t0) / 1000).toFixed(0)}s)\n`);
console.log('strategy    mean   sd   p5  p25  p50  p75  p95  max | done/game complete expire discard scoring-rounds rounds(max) | beats random, planner beats it');
for (const n of NAMES) {
  const r = out[n], beat = (a, b) => mean(a.map((v, i) => (v > b[i] ? 1 : v === b[i] ? .5 : 0)));
  console.log(n.padEnd(10), r.mean.toFixed(0).padStart(5), r.sd.toFixed(0).padStart(4), ...[r.p5, r.p25, r.p50, r.p75, r.p95, r.max].map((x) => String(x).padStart(4)), '|', r.done.toFixed(1), pct(r.completion), pct(r.expiry), pct(r.waste), pct(r.scoring), r.rounds.toFixed(1), `(${r.maxRounds})`, '|', pct(beat(r.scores, out.random.scores)), pct(beat(out.planner.scores, r.scores)));
}
console.log('\nDice saved per round (0 / 1 / 2)');
for (const n of NAMES) console.log(' ', n.padEnd(10), [0, 1, 2].map((k) => pct((out[n].saves[k] ?? 0) / total(out[n].saves)).padStart(6)).join(' '));
console.log('\nLuck: correlation of scores on the same seed');
for (const n of NAMES) if (n !== 'planner') console.log('  planner ~', n.padEnd(10), corr(out.planner.scores, out[n].scores).toFixed(2));

const P = out.planner;
console.log('\nDie value    1     2     3     4     5     6   (planner: placed share, discard rate)');
const tot = P.placed.reduce((a, b) => a + b);
console.log('  placed ', P.placed.map((n) => pct(n / tot).padStart(5)).join(' '));
console.log('  discard', P.placed.map((n, i) => pct(P.wasted[i] / (n + P.wasted[i])).padStart(5)).join(' '));

console.log('\nObjective       n pts life | planner completes  expected pts/die | immediate completes');
const rows = OBJECTIVES.map((o) => {
  const rate = (r) => r.log.done[o.id] / ((r.log.done[o.id] + r.log.lost[o.id]) || 1);
  return { id: o.id, name: o.name, n: o.n, pts: o.pts, life: o.life, rate: rate(P), seen: P.log.done[o.id] + P.log.lost[o.id], value: (rate(P) * o.pts) / o.n, easy: rate(out.immediate) };
}).sort((a, b) => a.n - b.n || b.rate - a.rate);
for (const r of rows) console.log(r.name.padEnd(15), r.n, String(r.pts).padStart(3), r.life, '|', pct(r.rate).padStart(6), r.value.toFixed(1).padStart(6), '|', pct(r.easy).padStart(6), ' seen', r.seen);
for (const n of [2, 3, 4, 5]) { const x = rows.filter((r) => r.n === n); console.log(`  ${n}-dice average: completes ${pct(mean(x.map((r) => r.rate)))}, ${mean(x.map((r) => r.value)).toFixed(1)} pts/die`); }

if (flag('--json')) {
  for (const r of Object.values(out)) { const h = {}; r.scores.forEach((s) => { const b = Math.floor(s / 50) * 50; h[b] = (h[b] ?? 0) + 1; }); r.histogram = h; delete r.scores; delete r.log; }
  writeFileSync(flag('--json'), JSON.stringify({ mode: MODE, games: GAMES, strategies: out, objectives: rows }, null, 1));
}
}
