// Balance for the Long Year.
//   node sim/week.js charms [days]     what each charm adds to one ordinary day
//   node sim/week.js runs [weeks]      how far different players get, with random charms
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
import { newGame, move, confirm, turn, canTurn, has } from '../www/js/engine.js';
import { choose } from '../www/js/planner.js';
import { rng } from '../www/js/rng.js';
import { CHARMS, DAYS, GROW, HOLD, newRun, dayGame, endDay, dawn, keyFor } from '../www/js/week.js';

/** Plays a day out. The planner also decides which saved dice to turn. */
export function play(g, who, r) {
  while (!g.over) {
    if (has(g, 'second')) {
      for (const d of g.dice.filter((x) => x.kept)) {
        let best = [choose(g, 'todayonly', r).v, 0];
        for (const by of [-1, 1]) if (canTurn(g, d.id, by)) { turn(g, d.id, by); best = [[choose(g, 'todayonly', r).v, by], best].sort((a, b) => b[0] - a[0])[0]; turn(g, d.id, -by); }
        if (best[1]) turn(g, d.id, best[1]);
      }
    }
    const p = choose(g, who, r);
    const must = (why) => { if (why) throw new Error(why); };
    for (const m of p.moves) must(move(g, m.die.id, { at: 'slot', uid: m.uid, i: m.i }));
    for (const d of p.waste) must(move(g, d.id, { at: 'waste' }));
    p.save.forEach((d, i) => must(move(g, d.id, { at: 'save', i })));
    if (!confirm(g)) throw new Error('stuck');
  }
  return g;
}

const jobs = {
  charm: ({ ids, n }) => {
    let total = 0;
    for (let i = 0; i < n; i++) {
      const r = rng(`c/${i}`), carry = [1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6), 1 + Math.floor(r() * 6)].slice(0, ids.includes('deep') ? 3 : 2);
      total += play(newGame({ mode: 'week', seed: `d${i}`, week: { day: 3, rounds: 5, target: 0, grow: GROW, charms: ids, carry } }), 'planner', r).score;
    }
    return total / n;
  },
  runs: ({ who, pool, from, to }) => {
    const out = [];
    for (let i = from; i < to; i++) {
      const r = rng(`w/${i}`), run = newRun(keyFor(2027, (i % 52) + 1), `w${i}`), scores = [];
      // Plays on after a miss, so every day gets a full spread of scores.
      while (true) {
        const g = play(dayGame(run), who, r);
        scores.push(g.score);
        const real = g.week.target;
        g.week.target = 0;
        if (endDay(run, g, pool) === 'won') break;
        g.week.target = real;
        dawn(run, run.offer[0], run.charms[Math.floor(r() * HOLD)]);
      }
      out.push(scores.map((s, k) => [s, run.days[k].target]));
    }
    return out;
  },
};

if (!isMainThread) parentPort.on('message', ([k, a]) => parentPort.postMessage(jobs[k](a)));
else if (process.argv[1].endsWith('week.js')) await main();

async function pool(list) {
  const out = Array(list.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 1) }, async () => {
    const w = new Worker(new URL(import.meta.url), { workerData });
    while (next < list.length) { const i = next++; out[i] = await new Promise((ok, no) => { w.once('message', ok); w.once('error', no); w.postMessage(list[i]); }); }
    await w.terminate();
  }));
  return out;
}

async function main() {
  const [, , what, count] = process.argv, n = Number(count);
  if (what === 'charms') {
    const sets = [[], ...CHARMS.map((c) => [c.id])];
    const res = await pool(sets.map((ids) => ['charm', { ids, n: n || 150 }]));
    console.log('no charm', res[0].toFixed(0));
    CHARMS.map((c, i) => [c.name, res[i + 1] - res[0]]).sort((a, b) => b[1] - a[1]).forEach(([k, v]) => console.log(k.padEnd(16), (v >= 0 ? '+' : '') + v.toFixed(1), `${((100 * v) / res[0]).toFixed(0)}%`));
    return;
  }
  const ready = CHARMS.filter((c) => !c.goal).map((c) => c.id), all = CHARMS.map((c) => c.id), N = n || 90, step = 15;
  for (const [label, who, p] of [['strong, six charms', 'planner', ready], ['strong, all twelve', 'planner', all], ['simple, six charms', 'immediate', ready]]) {
    const parts = [];
    for (let i = 0; i < N; i += step) parts.push(['runs', { who, pool: p, from: i, to: Math.min(N, i + step) }]);
    const runs = (await pool(parts)).flat(), alive = runs.map(() => true);
    console.log(`\n${label}\nday        target  low10  mid  top10   pass  still in`);
    DAYS.forEach((d, k) => {
      const s = runs.map((x) => x[k][0]).sort((a, b) => a - b), ok = runs.filter((x) => x[k][0] >= x[k][1]).length / N, t = runs.map((x) => x[k][1]);
      runs.forEach((x, i) => { alive[i] &&= x[k][0] >= x[k][1]; });
      console.log(d.name.padEnd(10), `${Math.min(...t)}-${Math.max(...t)}`.padStart(7), String(s[Math.floor(N * 0.1)]).padStart(6), String(s[Math.floor(N / 2)]).padStart(5), String(s[Math.floor(N * 0.9)]).padStart(6), `${(ok * 100).toFixed(0)}%`.padStart(6), `${((100 * alive.filter(Boolean).length) / N).toFixed(0)}%`.padStart(8));
    });
  }
}
