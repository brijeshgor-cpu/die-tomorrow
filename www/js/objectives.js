// The objective pool. Each entry is data plus one predicate over a full set of
// dice; everything else (legal slots, visual hints) is derived from it.
//
//   id, name, rule   what the player reads
//   pts, life        reward and rounds available (tuned in sim/, see docs/BALANCE.md)
//   fam              family: two cards of one family are never on the board together
//   hint             one glyph per slot, drawn inside the empty slot
//   join             glyphs between slots;  end: glyph after the last slot
//   ok(...dice)      true when the filled objective is complete

const sum = (...d) => d.reduce((a, b) => a + b, 0);
const distinct = (...d) => new Set(d).size === d.length;
const odd = (n) => n % 2 === 1;
const up = '‹', down = '›';
const any = (n) => Array(n).fill('');

export const OBJECTIVES = [
  // Two dice
  { id: 'lucky', name: 'Lucky Seven', rule: 'Total 7', pts: 15, life: 2, fam: 'sum2', hint: any(2), end: '= 7', ok: (a, b) => a + b === 7 },
  { id: 'double', name: 'Double Up', rule: 'One is twice the other', pts: 15, life: 2, fam: 'ratio', hint: ['x', '2x'], ok: (a, b) => a === 2 * b || b === 2 * a },
  { id: 'neighbours', name: 'Neighbours', rule: 'One apart', pts: 10, life: 2, fam: 'gap', hint: any(2), join: ['±1'], ok: (a, b) => Math.abs(a - b) === 1 },
  { id: 'poles', name: 'Poles Apart', rule: 'A one and a six', pts: 20, life: 3, fam: 'gap', hint: ['1', '6'], ok: (a, b) => a === 1 && b === 6 },
  { id: 'leap', name: 'Leapfrog', rule: 'Three apart', pts: 15, life: 2, fam: 'gap', hint: any(2), join: ['±3'], ok: (a, b) => Math.abs(a - b) === 3 },
  { id: 'small', name: 'Small Talk', rule: 'Total 4 or less', pts: 15, life: 2, fam: 'sum2', hint: any(2), end: '≤ 4', ok: (a, b) => a + b <= 4 },
  { id: 'dozen', name: 'The Dozen', rule: 'Multiply to 12', pts: 15, life: 3, fam: 'ratio', hint: any(2), join: ['×'], end: '= 12', ok: (a, b) => a * b === 12 },

  // Three dice
  { id: 'mirror', name: 'Mirror', rule: 'Ends match, middle differs', pts: 25, life: 3, fam: 'pattern', hint: ['A', 'B', 'A'], ok: (a, b, c) => a === c && a !== b },
  { id: 'mountain', name: 'Mountain', rule: 'Rise, then fall', pts: 20, life: 3, fam: 'wave', hint: any(3), join: [up, down], ok: (a, b, c) => a < b && b > c },
  { id: 'valley', name: 'Valley', rule: 'Fall, then rise', pts: 20, life: 3, fam: 'wave', hint: any(3), join: [down, up], ok: (a, b, c) => a > b && b < c },
  { id: 'ten', name: 'Perfect 10', rule: 'Total exactly 10', pts: 30, life: 3, fam: 'sum3', hint: any(3), end: '= 10', ok: (a, b, c) => a + b + c === 10 },
  { id: 'balance', name: 'Balance', rule: 'Outer two add to middle', pts: 25, life: 3, fam: 'equation', hint: ['a', 'a+b', 'b'], ok: (a, b, c) => a + c === b },
  { id: 'odd', name: 'Odd Squad', rule: 'Three odd numbers', pts: 25, life: 3, fam: 'parity', hint: ['odd', 'odd', 'odd'], ok: (...d) => d.every(odd) },
  { id: 'even', name: 'Even Keel', rule: 'Three even numbers', pts: 25, life: 3, fam: 'parity', hint: ['even', 'even', 'even'], ok: (...d) => !d.some(odd) },
  { id: 'prime', name: 'Prime Time', rule: 'A 2, a 3 and a 5', pts: 45, life: 4, fam: 'set', hint: any(3), end: '2 3 5', ok: (...d) => [2, 3, 5].every((p) => d.includes(p)) },
  { id: 'lowtide', name: 'Low Tide', rule: 'Total 6 or less', pts: 35, life: 3, fam: 'sum3', hint: any(3), end: '≤ 6', ok: (...d) => sum(...d) <= 6 },
  { id: 'hightide', name: 'High Tide', rule: 'Total 15 or more', pts: 30, life: 3, fam: 'sum3', hint: any(3), end: '≥ 15', ok: (...d) => sum(...d) >= 15 },
  { id: 'sunrise', name: 'Sunrise', rule: 'Each higher than the last', pts: 20, life: 3, fam: 'climb', hint: any(3), join: [up, up], ok: (a, b, c) => a < b && b < c },
  { id: 'sunset', name: 'Sunset', rule: 'Each lower than the last', pts: 20, life: 3, fam: 'climb', hint: any(3), join: [down, down], ok: (a, b, c) => a > b && b > c },
  { id: 'metronome', name: 'Metronome', rule: 'Rise in equal steps', pts: 30, life: 4, fam: 'climb', hint: any(3), join: ['+n', '+n'], ok: (a, b, c) => b > a && b - a === c - b },
  { id: 'huddle', name: 'Huddle', rule: 'Three in a row, any order', pts: 30, life: 3, fam: 'set', hint: any(3), end: 'in a row', ok: (...d) => distinct(...d) && Math.max(...d) - Math.min(...d) === 2 },
  { id: 'horizon', name: 'Horizon', rule: 'One, any die, six', pts: 35, life: 3, fam: 'gap', hint: ['1', '', '6'], ok: (a, b, c) => a === 1 && c === 6 },
  { id: 'waltz', name: 'Waltz', rule: 'Only threes and sixes', pts: 35, life: 4, fam: 'set', hint: ['3·6', '3·6', '3·6'], ok: (...d) => d.every((n) => n % 3 === 0) },
  { id: 'merge', name: 'Merge', rule: 'First two add to the third', pts: 25, life: 3, fam: 'equation', hint: any(3), join: ['+', '='], ok: (a, b, c) => a + b === c },
  { id: 'multiply', name: 'Multiply', rule: 'First two multiply to third', pts: 30, life: 3, fam: 'equation', hint: any(3), join: ['×', '='], ok: (a, b, c) => a * b === c },
  { id: 'lowroad', name: 'Low Road', rule: 'Nothing above 3', pts: 30, life: 3, fam: 'range', hint: ['1–3', '1–3', '1–3'], ok: (...d) => d.every((n) => n <= 3) },
  { id: 'highroad', name: 'High Road', rule: 'Nothing below 4', pts: 25, life: 3, fam: 'range', hint: ['4–6', '4–6', '4–6'], ok: (...d) => d.every((n) => n >= 4) },

  // Four dice
  { id: 'stairs', name: 'Staircase', rule: 'Each higher than the last', pts: 45, life: 4, fam: 'climb', hint: any(4), join: [up, up, up], ok: (a, b, c, d) => a < b && b < c && c < d },
  { id: 'descending', name: 'Descending', rule: 'Each lower than the last', pts: 45, life: 4, fam: 'climb', hint: any(4), join: [down, down, down], ok: (a, b, c, d) => a > b && b > c && c > d },
  { id: 'pendulum', name: 'Pendulum', rule: 'Alternate odd and even', pts: 35, life: 3, fam: 'parity', hint: any(4), join: ['~', '~', '~'], ok: (a, b, c, d) => odd(a) !== odd(b) && odd(b) !== odd(c) && odd(c) !== odd(d) },
  { id: 'tightrope', name: 'Tightrope', rule: 'Total exactly 12', pts: 55, life: 4, fam: 'sum4', hint: any(4), end: '= 12', ok: (...d) => sum(...d) === 12 },
  { id: 'zigzag', name: 'Zigzag', rule: 'Up, down, up', pts: 35, life: 3, fam: 'wave', hint: any(4), join: [up, down, up], ok: (a, b, c, d) => a < b && b > c && c < d },
  { id: 'sandwich', name: 'Sandwich', rule: 'One pair inside another', pts: 60, life: 4, fam: 'pattern', hint: ['A', 'B', 'B', 'A'], ok: (a, b, c, d) => a === d && b === c && a !== b },
  { id: 'echo', name: 'Echo', rule: 'Two numbers, repeated', pts: 60, life: 4, fam: 'pattern', hint: ['A', 'B', 'A', 'B'], ok: (a, b, c, d) => a === c && b === d && a !== b },
  { id: 'fair', name: 'Fair Share', rule: 'Both sides total the same', pts: 50, life: 4, fam: 'equation', hint: any(4), join: ['+', '=', '+'], ok: (a, b, c, d) => a + b === c + d },
  { id: 'daybreak', name: 'Daybreak', rule: 'Two low, then two high', pts: 35, life: 3, fam: 'range', hint: ['1–3', '1–3', '4–6', '4–6'], ok: (a, b, c, d) => a <= 3 && b <= 3 && c >= 4 && d >= 4 },
  { id: 'corners', name: 'Four Corners', rule: 'Four different numbers', pts: 40, life: 3, fam: 'set', hint: ['≠', '≠', '≠', '≠'], ok: distinct },
  { id: 'feather', name: 'Featherweight', rule: 'Total 8 or less', pts: 60, life: 4, fam: 'sum4', hint: any(4), end: '≤ 8', ok: (...d) => sum(...d) <= 8 },
  { id: 'heavy', name: 'Heavyweight', rule: 'Total 20 or more', pts: 55, life: 4, fam: 'sum4', hint: any(4), end: '≥ 20', ok: (...d) => sum(...d) >= 20 },
  { id: 'twosevens', name: 'Twin Sevens', rule: 'Each pair totals 7', pts: 60, life: 4, fam: 'sum2', hint: any(4), join: ['+', '|', '+'], ok: (a, b, c, d) => a + b === 7 && c + d === 7 },
  { id: 'tiptoe', name: 'Tiptoe', rule: 'Move one step each time', pts: 55, life: 4, fam: 'gap', hint: any(4), join: ['±1', '±1', '±1'], ok: (a, b, c, d) => Math.abs(a - b) === 1 && Math.abs(b - c) === 1 && Math.abs(c - d) === 1 },

  // Five dice
  { id: 'highfive', name: 'High Five', rule: 'Five different numbers', pts: 90, life: 4, fam: 'set', hint: ['≠', '≠', '≠', '≠', '≠'], ok: distinct },
  { id: 'bookends', name: 'Bookends', rule: 'Reads the same both ways', pts: 85, life: 4, fam: 'pattern', hint: ['A', 'B', 'C', 'B', 'A'], ok: (a, b, c, d, e) => a === e && b === d && distinct(a, b, c) },
  { id: 'longclimb', name: 'Long Climb', rule: 'Never step down', pts: 55, life: 3, fam: 'climb', hint: any(5), join: ['≤', '≤', '≤', '≤'], ok: (a, b, c, d, e) => a <= b && b <= c && c <= d && d <= e },
  { id: 'coaster', name: 'Rollercoaster', rule: 'Up, down, up, down', pts: 55, life: 3, fam: 'wave', hint: any(5), join: [up, down, up, down], ok: (a, b, c, d, e) => a < b && b > c && c < d && d > e },
  { id: 'eighteen', name: 'Coming of Age', rule: 'Total exactly 18', pts: 85, life: 4, fam: 'sum5', hint: any(5), end: '= 18', ok: (...d) => sum(...d) === 18 },
  { id: 'checker', name: 'Checkerboard', rule: 'Odd, even, odd, even, odd', pts: 70, life: 3, fam: 'parity', hint: ['odd', 'even', 'odd', 'even', 'odd'], ok: (...d) => d.every((n, i) => odd(n) === (i % 2 === 0)) },
  { id: 'summit', name: 'Summit', rule: 'Climb twice, fall twice', pts: 75, life: 3, fam: 'wave', hint: any(5), join: [up, up, down, down], ok: (a, b, c, d, e) => a < b && b < c && c > d && d > e },

  // Variations: familiar rules with a twist
  { id: 'five', name: 'Take Five', rule: 'Total 5', pts: 15, life: 2, fam: 'sum2', hint: any(2), end: '= 5', ok: (a, b) => a + b === 5 },
  { id: 'nine', name: 'Cloud Nine', rule: 'Total 9', pts: 15, life: 2, fam: 'sum2', hint: any(2), end: '= 9', ok: (a, b) => a + b === 9 },
  { id: 'big', name: 'Big Talk', rule: 'Total 10 or more', pts: 15, life: 2, fam: 'sum2', hint: any(2), end: '≥ 10', ok: (a, b) => a + b >= 10 },
  { id: 'hop', name: 'Hopscotch', rule: 'Two apart', pts: 15, life: 2, fam: 'gap', hint: any(2), join: ['±2'], ok: (a, b) => Math.abs(a - b) === 2 },
  { id: 'jump', name: 'Long Jump', rule: 'Four apart', pts: 15, life: 3, fam: 'gap', hint: any(2), join: ['±4'], ok: (a, b) => Math.abs(a - b) === 4 },
  { id: 'triple', name: 'Triple Up', rule: 'One is triple the other', pts: 15, life: 3, fam: 'ratio', hint: ['x', '3x'], ok: (a, b) => a === 3 * b || b === 3 * a },
  { id: 'lives', name: 'Nine Lives', rule: 'Total exactly 9', pts: 30, life: 3, fam: 'sum3', hint: any(3), end: '= 9', ok: (...d) => sum(...d) === 9 },
  { id: 'noon', name: 'Twelve Noon', rule: 'Total exactly 12', pts: 30, life: 3, fam: 'sum3', hint: any(3), end: '= 12', ok: (...d) => sum(...d) === 12 },
  { id: 'heaven', name: 'Heavenly 7', rule: 'Total exactly 7', pts: 35, life: 3, fam: 'sum3', hint: any(3), end: '= 7', ok: (...d) => sum(...d) === 7 },
  { id: 'takeaway', name: 'Take Away', rule: 'First minus second is third', pts: 25, life: 3, fam: 'equation', hint: any(3), join: ['−', '='], ok: (a, b, c) => a - b === c },
  { id: 'divide', name: 'Divide', rule: 'First over second is third', pts: 30, life: 3, fam: 'equation', hint: any(3), join: ['÷', '='], ok: (a, b, c) => a === b * c },
  { id: 'square', name: 'Square Meal', rule: 'Only ones and fours', pts: 35, life: 4, fam: 'set', hint: ['1·4', '1·4', '1·4'], ok: (...d) => d.every((n) => n === 1 || n === 4) },
  { id: 'oddson', name: 'Odds On', rule: 'A 1, a 3 and a 5', pts: 45, life: 4, fam: 'set', hint: any(3), end: '1 3 5', ok: (...d) => [1, 3, 5].every((n) => d.includes(n)) },
  { id: 'stevens', name: 'Even Stevens', rule: 'A 2, a 4 and a 6', pts: 45, life: 4, fam: 'set', hint: any(3), end: '2 4 6', ok: (...d) => [2, 4, 6].every((n) => d.includes(n)) },
  { id: 'countdown', name: 'Countdown', rule: 'Fall in equal steps', pts: 30, life: 4, fam: 'climb', hint: any(3), join: ['−n', '−n'], ok: (a, b, c) => b < a && a - b === b - c },
  { id: 'oddout', name: 'Odd One Out', rule: 'Even, odd, even', pts: 25, life: 3, fam: 'parity', hint: ['even', 'odd', 'even'], ok: (a, b, c) => !odd(a) && odd(b) && !odd(c) },
  { id: 'cliff', name: 'Cliff Edge', rule: 'Two high, then one low', pts: 25, life: 3, fam: 'range', hint: ['4–6', '4–6', '1–3'], ok: (a, b, c) => a >= 4 && b >= 4 && c <= 3 },
  { id: 'valentine', name: 'Valentine', rule: 'Total exactly 14', pts: 55, life: 4, fam: 'sum4', hint: any(4), end: '= 14', ok: (...d) => sum(...d) === 14 },
  { id: 'sixteen', name: 'Sweet Sixteen', rule: 'Total exactly 16', pts: 55, life: 4, fam: 'sum4', hint: any(4), end: '= 16', ok: (...d) => sum(...d) === 16 },
  { id: 'zagzig', name: 'Zagzig', rule: 'Down, up, down', pts: 35, life: 3, fam: 'wave', hint: any(4), join: [down, up, down], ok: (a, b, c, d) => a > b && b < c && c > d },
  { id: 'nightfall', name: 'Nightfall', rule: 'Two high, then two low', pts: 35, life: 3, fam: 'range', hint: ['4–6', '4–6', '1–3', '1–3'], ok: (a, b, c, d) => a >= 4 && b >= 4 && c <= 3 && d <= 3 },
  { id: 'team', name: 'Same Team', rule: 'All odd or all even', pts: 45, life: 4, fam: 'parity', hint: any(4), ok: (...d) => d.every(odd) || !d.some(odd) },
  { id: 'tall', name: 'Tall Order', rule: 'First three add to the last', pts: 60, life: 4, fam: 'equation', hint: any(4), join: ['+', '+', '='], ok: (a, b, c, d) => a + b + c === d },
  { id: 'love', name: 'Fifteen Love', rule: 'Total exactly 15', pts: 85, life: 4, fam: 'sum5', hint: any(5), end: '= 15', ok: (...d) => sum(...d) === 15 },
  { id: 'score', name: 'Full Score', rule: 'Total exactly 20', pts: 85, life: 4, fam: 'sum5', hint: any(5), end: '= 20', ok: (...d) => sum(...d) === 20 },
  { id: 'landslide', name: 'Landslide', rule: 'Never step up', pts: 55, life: 3, fam: 'climb', hint: any(5), join: ['≥', '≥', '≥', '≥'], ok: (a, b, c, d, e) => a >= b && b >= c && c >= d && d >= e },
  { id: 'canyon', name: 'Canyon', rule: 'Fall twice, climb twice', pts: 75, life: 3, fam: 'wave', hint: any(5), join: [down, down, up, up], ok: (a, b, c, d, e) => a > b && b > c && c < d && d < e },
  { id: 'chess', name: 'Chessboard', rule: 'Even, odd, even, odd, even', pts: 70, life: 3, fam: 'parity', hint: ['even', 'odd', 'even', 'odd', 'even'], ok: (...d) => d.every((n, i) => odd(n) === (i % 2 === 1)) },
];

export const BY_ID = Object.fromEntries(OBJECTIVES.map((o) => [o.id, o]));

// ── Legal placements ───────────────────────────────────────────────────────
// A partly filled objective is encoded in base 7 (0 = empty slot, 1–6 = die).
// ways[code] counts the fillings of the empty slots that satisfy the rule, so a
// placement is legal exactly when the objective can still be completed.

export const POW7 = [1, 7, 49, 343, 2401, 16807];
export const encode = (slots) => slots.reduce((c, v, i) => c + v * POW7[i], 0);

for (const o of OBJECTIVES) {
  const n = (o.n = o.hint.length);
  o.join ??= [];
  const ways = (o.ways = new Uint16Array(POW7[n]));
  const slots = Array(n);
  for (let code = POW7[n] - 1; code >= 0; code--) {
    let c = code, empty = -1;
    for (let i = 0; i < n; i++) {
      slots[i] = c % 7;
      c = (c - slots[i]) / 7;
      if (!slots[i]) empty = i;
    }
    if (empty < 0) ways[code] = o.ok(...slots) ? 1 : 0;
    else for (let v = 1; v <= 6; v++) ways[code] += ways[code + v * POW7[empty]];
  }
}
