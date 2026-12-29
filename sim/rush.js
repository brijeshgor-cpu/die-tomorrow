// How long does Rush last? Plays it at several thinking speeds.
//   node sim/rush.js [games per row] [player] [seconds per round]
import { newGame, move, confirm, tick, timeUp } from '../www/js/engine.js';
import { choose } from '../www/js/planner.js';
import { rng } from '../www/js/rng.js';

const N = Number(process.argv[2]) || 60;
const mid = (a, p = 0.5) => a.sort((x, y) => x - y)[Math.floor(a.length * p)];
const [, , , WHO, SECS] = process.argv;
if (!WHO) console.log('player     secs/round  rounds  minutes (10%-90%)   score');
for (const who of WHO ? [WHO] : ['planner', 'immediate']) {
  for (const secs of SECS ? [Number(SECS)] : [8, 12, 16, 20, 30]) {
    const rounds = [], mins = [], scores = [];
    for (let i = 0; i < N; i++) {
      const g = newGame({ mode: 'rush', seed: `rush-${i}` }), r = rng(`think/${i}`);
      while (!g.over) {
        if (g.history.length > 2000) throw new Error('never ends');
        if (tick(g, secs * 1000 * (0.6 + r() * 0.8))) { timeUp(g); break; }
        const p = choose(g, who, r);
        for (const m of p.moves) move(g, m.die.id, { at: 'slot', uid: m.uid, i: m.i });
        for (const d of p.waste) move(g, d.id, { at: 'waste' });
        p.save.forEach((d, i) => move(g, d.id, { at: 'save', i }));
        confirm(g);
      }
      rounds.push(g.history.length); mins.push(g.lasted / 60000); scores.push(g.score);
    }
    console.log(who.padEnd(10), String(secs).padStart(9), String(mid(rounds)).padStart(8), `${mid(mins).toFixed(1).padStart(8)} (${mid(mins, 0.1).toFixed(1)}-${mid(mins, 0.9).toFixed(1)})`.padEnd(22), String(mid(scores)).padStart(5));
  }
}
