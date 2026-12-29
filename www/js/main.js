// Navigation and the life of a game: start, resume, record, finish.
import { newGame } from './engine.js';
import { freshSeed } from './rng.js';
import { prefs, savedGame, activeMode, dropGame, leaveGame, keepGame, savePrefs } from './store.js';
import { record, recordKey, dayKey, unlocked, DICE_SETS } from './stats.js';
import { GameView } from './game.js';
import { Coach, tutorialGame } from './tutorial.js';
import { home, results, statistics, settings, help, cardInfo, rushIntro, stats, saveStats } from './screens.js';
import { app, applyPrefs, sheet } from './ui.js';

let view = null;
const clear = () => { view?.destroy(); view = null; scrollTo(0, 0); };

function goHome() {
  clear();
  leaveGame();
  home(go);
}

async function go(where) {
  if (where === 'stats') { statistics(goHome); return scrollTo(0, 0); }
  if (where === 'settings') { await settings(); return home(go); }
  if (where === 'help') { if (await help() === 'tutorial') teach(null); return; }
  if (!prefs.taught) return teach(where);
  start(where);
}

function resumable(mode) {
  const g = savedGame(mode);
  return g && g.v === 2 && !g.over && (mode !== 'daily' || g.date === dayKey()) ? g : null;
}

function start(mode, again = false, relaxed = false) {
  let g = again ? null : resumable(mode);
  if (mode === 'rush' && !g && !again) return chooseRush();
  if (!g) {
    const date = mode === 'daily' ? dayKey() : null;
    g = newGame({ mode, date, seed: date ? `daily/${date}` : freshSeed(), relaxed });
    g.id = freshSeed();
    keepGame(g);
    play(g, true);
  } else {
    keepGame(g);
    play(g, false);
    if (mode === 'rush') pause(g);       // never drop anyone back into a running clock
  }
}

/** Rush explains its clock first, so no time is lost reading. */
async function chooseRush() {
  goHome();
  const pick = await rushIntro();
  if (pick) start('rush', true, pick === 'relaxed');
}

function play(g, rolling) {
  clear();
  let outcome = null, before = null;
  view = new GameView(app, g, {
    best: stats.modes[recordKey(g)]?.best ?? 0,
    onPause: () => pause(g),
    onInfo: cardInfo,
    onSettings: async () => { if (await settings() === 'reset') return goHome(); view?.render({ snap: true }); },
    onRound: (ev) => {
      if (!ev.over) return;
      // Recorded in the same tick as the last move, so it can neither be lost nor counted twice.
      before = unlocked(stats);
      outcome = record(stats, g);
      saveStats();
      dropGame(g.mode);
    },
    onOver: () => {
      clear();
      const fresh = DICE_SETS.filter((d) => unlocked(stats).includes(d.id) && !before.includes(d.id));
      results(g, outcome, fresh, (to) => (to === 'again' ? start(g.mode, true, g.relaxed) : goHome()));
    },
  });
  if (rolling) view.roll(g.dice);
}

async function pause(g) {
  const teaching = g.mode === 'tutorial';
  // A first daily attempt cannot be restarted: everyone gets one honest try.
  const locked = g.mode === 'daily' && !stats.days[g.date];
  const pick = await sheet({
    title: 'Paused', cls: 'pause',
    body: locked ? '<p>This is your one scored attempt at today’s challenge. It will wait for you if you leave.</p>' : teaching ? '' : g.mode === 'rush' ? '<p>The clock has stopped, and your cards are hidden until you carry on.</p>' : '<p>Your game is saved.</p>',
    actions: [
      { label: 'Resume', value: '', kind: 'go ready' },
      ...(teaching || locked ? [] : [{ label: 'Start over', value: 'restart', kind: 'plain' }]),
      ...(teaching ? [] : [{ label: 'How to Play', value: 'help', kind: 'plain' }]),
      { label: 'Return Home', value: 'home', kind: 'plain' },
    ],
  });
  if (pick === 'home') goHome();
  if (pick === 'restart') { dropGame(g.mode); start(g.mode, true, g.relaxed); }
  if (pick === 'help') {
    if (await help() === 'tutorial') return teach(g.mode);
    if (g.mode === 'rush') pause(g);
  }
}

/** Runs the tutorial, then moves on to whatever the player had asked for. */
function teach(next) {
  clear();
  const finish = (to) => { prefs.taught = true; savePrefs(); to ? start(to) : goHome(); };
  view = new GameView(app, tutorialGame(), {
    best: 0,
    onPause: () => pause(view.g),
    onInfo: cardInfo,
    onSettings: async () => { await settings(); view?.render({ snap: true }); },
    onOver: () => {},
    coach: new Coach({
      onSkip: () => finish(next),
      onDone: async () => {
        const to = next ?? 'classic';
        const pick = await sheet({
          title: 'That’s the whole game', cls: 'pause',
          body: '<p>Ten rounds, one score. Spend big today or save for tomorrow. Complete cards in back-to-back rounds and your multiplier climbs to ×2.</p>',
          actions: [{ label: { classic: 'Play Classic', daily: 'Play the Daily Challenge', endless: 'Play Endless', practice: 'Start practising', rush: 'Play Rush' }[to], value: 'go', kind: 'go ready' }, { label: 'Return Home', value: 'home', kind: 'plain' }],
        });
        finish(pick === 'go' ? to : null);
      },
    }),
  });
}

applyPrefs();
const last = activeMode();
if (last && resumable(last)) start(last);
else goHome();

// Coming back on a new day: today's date and challenge need redrawing.
let shownDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && shownDay !== dayKey()) { shownDay = dayKey(); if (document.querySelector('.home')) home(go); }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window.self) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* still playable online */ });
}
