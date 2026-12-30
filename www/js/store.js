// Local persistence. Falls back to memory when storage is unavailable
// (private browsing, embedded frames), so the game still plays.

const memory = {};
const PREFIX = 'die-tomorrow.';   // the game's first name; changing it would lose everyone's scores

export function load(key, fallback) {
  try {
    const raw = localStorage.getItem(PREFIX + key);
    if (raw) return JSON.parse(raw);
  } catch { /* fall through */ }
  return memory[key] ? JSON.parse(memory[key]) : fallback;
}

export function save(key, value) {
  const raw = JSON.stringify(value);
  memory[key] = raw;
  try { localStorage.setItem(PREFIX + key, raw); } catch { /* memory only */ }
}

export const prefs = Object.assign(
  { clock: false, theme: 'auto', sound: true, motion: 'auto', autosave: true, dice: 'ivory', taught: false },
  load('prefs', {}),
);
export const savePrefs = () => save('prefs', prefs);

// One unfinished game per slot, plus which one was on screen. A slot is a mode,
// or one week of the Long Year, so several weeks can be in progress.
const games = load('games', { active: null, by: {} });
export const savedGame = (mode) => games.by[mode] ?? null;
export const activeMode = () => games.active;
export const slotOf = (g) => g.slot ?? g.mode;
export function keepGame(g) { games.by[slotOf(g)] = g; games.active = slotOf(g); save('games', games); }
/** Files a game saved by an earlier version under its new slot. */
export function moveGame(from, to) { const g = games.by[from]; if (!g) return; delete games.by[from]; g.slot = to; games.by[to] = g; if (games.active === from) games.active = to; save('games', games); }
export function dropGame(slot) { delete games.by[slot]; if (games.active === slot) games.active = null; save('games', games); }
export function leaveGame() { games.active = null; save('games', games); }
