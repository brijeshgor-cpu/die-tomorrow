// Navigation and the life of a game: start, resume, record, finish.
import { newGame } from './engine.js';
import { freshSeed } from './rng.js';
import { prefs, savedGame, activeMode, dropGame, leaveGame, keepGame, savePrefs, load, save } from './store.js';
import { record, recordKey, dayKey, unlocked, DICE_SETS } from './stats.js';
import { GameView } from './game.js';
import { newRun, dayGame, endDay, dawn, owned, weekKey, yearOf, unfinished, modern, recordWeek } from './week.js';
import { weekScreen, dayEnd, charmScreen, yearScreen, weekName } from './weekui.js';
import { Coach, tutorialGame } from './tutorial.js';
import { home, results, statistics, settings, help, cardInfo, rushIntro, stats, saveStats } from './screens.js';
import { app, applyPrefs, sheet } from './ui.js';

let view = null;
let run = modern(load('week', null));
const saveRun = () => save('week', run);

/** Marks newly earned charms as owned for good, and returns them. */
function earnCharms() {
  const fresh = owned(stats).filter((id) => !stats.charms?.includes(id));
  stats.charms = owned(stats);
  return fresh;
}
earnCharms();        // quietly, for anything earned before charms existed
const clear = () => { view?.destroy(); view = null; scrollTo(0, 0); };

function goHome() {
  clear();
  leaveGame();
  home(go, run);
}

async function go(where) {
  if (where === 'stats') { statistics(goHome); return scrollTo(0, 0); }
  if (where === 'settings') { await settings(); return home(go, run); }
  if (where === 'help') { if (await help() === 'tutorial') teach(null); return; }
  if (!prefs.taught) return teach(where);
  if (where === 'week') return week();
  start(where);
}

function resumable(mode) {
  const g = savedGame(mode);
  if (mode === 'week' && !(run?.phase === 'day' && g?.week?.day === run.day)) return null;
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

// ── The Long Year ──────────────────────────────────────────────────────────

/** Opens a week, this one unless told otherwise. Nothing is started until Play. */
function week(key = weekKey()) {
  clear();
  leaveGame();
  const mine = unfinished(run) && run.key === key;
  if (mine && run.phase === 'night') return night([]);
  const shown = mine ? run : newRun(key, freshSeed());
  weekScreen(shown, stats, mine && !!resumable('week'), !mine && unfinished(run) ? run : null, async (act) => {
    if (act === 'play') {
      if (!mine) {
        if (started() && !await sure(`Leave ${weekName(run.key).toLowerCase()}?`, `You’re on ${run.days[run.day - 1].name} in ${weekName(run.key).toLowerCase()}. You’ll lose that attempt, but you can replay the week.`, 'Leave it')) return;
        run = shown;
        dropGame('week');
        saveRun();
      }
      return playDay();
    }
    if (act === 'charms') return book(key);
    if (act === 'year') return year(yearOf(key), key);
    if (act === 'other') return week(run.key);
    if (act === 'restart') {
      if (await sure('Start the week again?', 'You’ll lose this week’s days and charms. Charms you’ve earned stay in your collection.', 'Start again')) { run = null; saveRun(); dropGame('week'); week(key); }
      return;
    }
    goHome();
  });
  scrollTo(0, 0);
}

/** True when there is progress worth asking about before dropping it. */
const started = () => unfinished(run) && (run.day > 1 || run.phase === 'night' || !!resumable('week'));
const sure = (title, text, yes) => sheet({ title, body: `<p>${text}</p>`, actions: [{ label: 'Keep playing', value: '', kind: 'go ready' }, { label: yes, value: 'yes', kind: 'plain' }] });

function book(key) { charmScreen(stats, () => week(key)); scrollTo(0, 0); }

function year(n, from) {
  clear();
  yearScreen(n, stats, unfinished(run) ? run : null, (act, to) => (act === 'week' ? week(to) : act === 'year' ? year(to, from) : week(from)));
}

function playDay() {
  let g = resumable('week');
  const fresh = !g;
  if (fresh) { g = dayGame(run); g.id = freshSeed(); }
  keepGame(g);
  play(g, fresh);
}

function night(earned, best = false) {
  clear();
  const { key } = run;
  dayEnd(run, earned, best, (act, take, drop) => {
    if (act === 'dawn' || act === 'keep') { dawn(run, take, drop); saveRun(); return week(key); }
    if (act === 'year') return year(yearOf(key), key);
    act === 'again' ? week(key) : goHome();
  });
}

/** Rush explains its clock first, so no time is lost reading. */
async function chooseRush() {
  goHome();
  const pick = await rushIntro();
  if (pick) start('rush', true, pick === 'relaxed');
}

function play(g, rolling) {
  clear();
  let outcome = null, before = null, charms = [], best = false;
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
      charms = earnCharms();
      if (g.mode === 'week') {
        endDay(run, g, owned(stats));
        if (!unfinished(run)) best = recordWeek(stats, run);
        saveRun();
      }
      saveStats();
      dropGame(g.mode);
    },
    onOver: () => {
      if (g.mode === 'week') return night(charms, best);
      clear();
      const fresh = DICE_SETS.filter((d) => unlocked(stats).includes(d.id) && !before.includes(d.id));
      results(g, outcome, fresh, (to) => (to === 'again' ? start(g.mode, true, g.relaxed) : goHome()), charms);
    },
  });
  if (rolling) view.roll(g.dice);
}

async function pause(g) {
  const teaching = g.mode === 'tutorial';
  // A first daily attempt cannot be restarted: everyone gets one honest try.
  const locked = (g.mode === 'daily' && !stats.days[g.date]) || g.mode === 'week';
  const pick = await sheet({
    title: 'Paused', cls: 'pause',
    body: g.mode === 'week' ? '<p>Your week is saved.</p>' : locked ? '<p>This is your one scored attempt at today’s challenge. It will wait for you if you leave.</p>' : teaching ? '' : g.mode === 'rush' ? '<p>The clock has stopped, and your cards are hidden until you carry on.</p>' : '<p>Your game is saved.</p>',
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
  const finish = (to) => { prefs.taught = true; savePrefs(); to === 'week' ? week() : to ? start(to) : goHome(); };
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
          actions: [{ label: { classic: 'Play Classic', daily: 'Play the Daily Challenge', endless: 'Play Endless', practice: 'Start practising', rush: 'Play Rush', week: 'Start the Long Year' }[to], value: 'go', kind: 'go ready' }, { label: 'Return Home', value: 'home', kind: 'plain' }],
        });
        finish(pick === 'go' ? to : null);
      },
    }),
  });
}

applyPrefs();
const last = activeMode();
if (last === 'week' && resumable('week')) playDay();
else if (last && resumable(last)) start(last);
else goHome();

// Coming back on a new day: today's date and challenge need redrawing.
let shownDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && shownDay !== dayKey()) { shownDay = dayKey(); if (document.querySelector('.home')) home(go, run); }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window.self) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* still playable online */ });
}
