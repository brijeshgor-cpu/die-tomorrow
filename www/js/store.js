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
  { theme: 'auto', sound: true, motion: 'auto', autosave: true, dice: 'ivory', taught: false },
  load('prefs', {}),
);
export const savePrefs = () => save('prefs', prefs);

// One unfinished game per mode, plus which one was on screen.
const games = load('games', { active: null, by: {} });
export const savedGame = (mode) => games.by[mode] ?? null;
export const activeMode = () => games.active;
export function keepGame(g) { games.by[g.mode] = g; games.active = g.mode; save('games', games); }
export function dropGame(mode) { delete games.by[mode]; if (games.active === mode) games.active = null; save('games', games); }
export function leaveGame() { games.active = null; save('games', games); }
