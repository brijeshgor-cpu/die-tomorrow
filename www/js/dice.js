// Dice faces as SVG. Colours come from CSS variables so a set can be swapped live.

const L = 27, C = 50, R = 73, T = 24, M = 47, B = 70;
const PIPS = {
  1: [[C, M]],
  2: [[L, T], [R, B]],
  3: [[L, T], [C, M], [R, B]],
  4: [[L, T], [R, T], [L, B], [R, B]],
  5: [[L, T], [R, T], [C, M], [L, B], [R, B]],
  6: [[L, T], [R, T], [L, M], [R, M], [L, B], [R, B]],
};

export function face(v) {
  const r = v === 1 ? 11 : 9;
  const pips = PIPS[v].map(([x, y]) =>
    `<circle class="lip" cx="${x}" cy="${y + 1.6}" r="${r + 0.6}"/><circle class="pip" cx="${x}" cy="${y}" r="${r}"/><circle cx="${x}" cy="${y}" r="${r}" class="dent" fill="url(#dent)"/>`).join('');
  return `<svg class="face" viewBox="0 0 100 100" aria-hidden="true">
    <rect class="side" x="2" y="7" width="96" height="92" rx="23"/>
    <rect class="top" x="2" y="1" width="96" height="92" rx="23"/>
    <rect x="2" y="1" width="96" height="92" rx="23" fill="url(#sheen)"/>
    <rect class="rim" x="3" y="2" width="94" height="90" rx="22"/>${pips}</svg>`;
}

export const WORDS = ['', 'one', 'two', 'three', 'four', 'five', 'six'];
