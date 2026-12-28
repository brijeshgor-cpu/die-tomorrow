// Suggests points from measured difficulty: how likely a card is to be finished
// from empty with a fair supply of dice. Harder cards within a size pay more.
//   node sim/price.js [--write]
import { readFileSync, writeFileSync } from 'node:fs';
import { OBJECTIVES } from '../www/js/objectives.js';
import { odds } from '../www/js/planner.js';

const TIER = { 2: 14, 3: 26, 4: 48, 5: 70 };       // average card of each size
const DRAWS = { 2: 5, 3: 5, 4: 7, 5: 8 };
const POWER = 0.5;

const file = new URL('../www/js/objectives.js', import.meta.url);
let src = readFileSync(file, 'utf8');
for (const n of [2, 3, 4, 5]) {
  const set = OBJECTIVES.filter((o) => o.n === n).map((o) => ({ o, p: odds(o, 0, DRAWS[n]) }));
  const mean = set.reduce((t, x) => t + x.p ** -POWER, 0) / set.length;
  for (const { o, p } of set.sort((a, b) => b.p - a.p)) {
    const pts = Math.max(10, 5 * Math.round((TIER[n] * p ** -POWER) / mean / 5));
    console.log(n, o.name.padEnd(15), (p * 100).toFixed(0).padStart(3) + '%', String(o.pts).padStart(3), '->', pts);
    if (process.argv.includes('--write')) src = src.replace(new RegExp(`(id: '${o.id}'.*?pts: )\\d+`), `$1${pts}`);
  }
}
if (process.argv.includes('--write')) writeFileSync(file, src);
