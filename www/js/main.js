// Navigation and the life of a game: start, resume, record, finish.
import { newGame } from './engine.js';
import { freshSeed } from './rng.js';
import { prefs, savedGame, activeMode, dropGame, leaveGame, keepGame, moveGame, slotOf, savePrefs, load, save } from './store.js';
import { record, recordKey, dayKey, unlocked, DICE_SETS } from './stats.js';
import { GameView } from './game.js';
import { newRun, dayGame, endDay, dawn, skipTo, daysOpen, owned, weekKey, yearOf, unfinished, modern, recordWeek } from './week.js';
import { weekScreen, dayEnd, charmScreen, yearScreen, weekName } from './weekui.js';
import { Coach, tutorialGame } from './tutorial.js';
import { home, results, statistics, settings, help, cardInfo, rushIntro, diceEarned, stats, saveStats } from './screens.js';
import { app, applyPrefs, sheet } from './ui.js';

let view = null;

// Every week in progress, by its key. Finished weeks live on in stats.weeks.
const runs = load('runs', null) ?? {};
const slot = (key) => `week/${key}`;
{
  const old = modern(load('week', null));        // before several weeks could be open at once
  if (old && !load('runs', null)) { runs[old.key] = old; moveGame('week', slot(old.key)); saveRuns(); }
}
function saveRuns() {
  for (const k in runs) if (!unfinished(runs[k]) && k !== weekKey()) delete runs[k];
  save('runs', runs);
}
/** The unfinished game for a week's current day, if there is one. */
function dayInPlay(run) {
  const g = run?.phase === 'day' && savedGame(slot(run.key));
  return g && g.v === 2 && !g.over && g.week.day === run.day ? g : null;
}
const showHome = () => home(go, { run: runs[weekKey()], playing: !!dayInPlay(runs[weekKey()]) });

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
  showHome();
}

async function go(where) {
  if (where === 'stats') { statistics(goHome); return scrollTo(0, 0); }
  if (where === 'settings') { await settings(); return showHome(); }
  if (where === 'help') { if (await help() === 'tutorial') teach(null); return; }
  if (!prefs.taught) return teach(where);
  if (where === 'week') return week();
  start(where === 'classic' && prefs.clock ? 'rush' : where);
}

function resumable(mode) {
  const g = savedGame(mode);
  return g && g.v === 2 && !g.over ? g : null;
}

function start(mode, again = false, relaxed = false) {
  let g = again ? null : resumable(mode);
  if (mode === 'rush' && !g && !again) return chooseRush();
  if (!g) {
    g = newGame({ mode, seed: freshSeed(), relaxed });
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
  const run = runs[key] ?? newRun(key, stats.weeks?.[key] ? freshSeed() : undefined);
  if (run.phase === 'night') return night(run);
  const other = Object.keys(runs).sort().reverse().find((k) => k < key && unfinished(runs[k]) && runs[k].scores.length);
  weekScreen(run, stats, { playing: !!dayInPlay(run), other: runs[other] }, async (act) => {
    if (act === 'play') { runs[key] = run; saveRuns(); return playDay(run); }
    if (act === 'skip') { skipTo(run, daysOpen(key)); runs[key] = run; saveRuns(); return week(key); }
    if (act === 'classic') return go('classic');
    if (act === 'charms') { charmScreen(stats, () => week(key)); return scrollTo(0, 0); }
    if (act === 'year') return year(yearOf(key), key);
    if (act === 'other') return week(other);
    if (act === 'again') return again(key);
    if (act === 'restart') {
      if (await sheet({ title: 'Start the week again?', body: '<p>You’ll go back to Monday with new dice and no charms. Your best try is kept, and so is your day streak.</p>', actions: [{ label: 'Keep playing', value: '', kind: 'go ready' }, { label: 'Start again', value: 'yes', kind: 'plain' }] })) {
        if (run.scores.length) { recordWeek(stats, run); saveStats(); }
        again(key);
      }
      return;
    }
    goHome();
  });
  scrollTo(0, 0);
}

function again(key) { delete runs[key]; saveRuns(); dropGame(slot(key)); week(key); }

function year(n, from) {
  clear();
  yearScreen(n, stats, runs, (act, to) => (act === 'week' ? week(to) : act === 'year' ? year(to, from) : week(from)));
}

function playDay(run) {
  let g = dayInPlay(run);
  const fresh = !g;
  if (fresh) { g = dayGame(run); g.id = freshSeed(); g.slot = slot(run.key); }
  keepGame(g);
  play(g, fresh);
}

function night(run, news = {}) {
  clear();
  dayEnd(run, news, (act, take, drop) => {
    if (act === 'dawn' || act === 'keep') { dawn(run, take, drop); saveRuns(); return week(run.key); }
    if (act === 'year') return year(yearOf(run.key), run.key);
    act === 'again' ? again(run.key) : goHome();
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
  const run = g.mode === 'week' ? runs[slotOf(g).slice(5)] : null;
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
      if (run) {
        endDay(run, g, owned(stats));
        if (!unfinished(run)) best = recordWeek(stats, run);
        saveRuns();
      }
      saveStats();
      dropGame(slotOf(g));
    },
    onOver: () => {
      const fresh = DICE_SETS.filter((d) => unlocked(stats).includes(d.id) && !before.includes(d.id));
      if (run) return night(run, { earned: charms, dice: diceEarned(fresh), best });
      clear();
      results(g, outcome, fresh, (to) => (to === 'again' ? start(g.mode, true, g.relaxed) : goHome()), charms);
    },
  });
  if (rolling) view.roll(g.dice);
}

async function pause(g) {
  const teaching = g.mode === 'tutorial';
  const locked = g.mode === 'week';
  const pick = await sheet({
    title: 'Paused', cls: 'pause',
    body: g.mode === 'week' ? '<p>Your week is saved.</p>' : teaching ? '' : g.mode === 'rush' ? '<p>The clock has stopped, and your cards are hidden until you carry on.</p>' : '<p>Your game is saved.</p>',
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
  const finish = (to) => { prefs.taught = true; savePrefs(); to ? go(to) : goHome(); };
  view = new GameView(app, tutorialGame(), {
    best: 0,
    onPause: () => pause(view.g),
    onInfo: cardInfo,
    onSettings: async () => { await settings(); view?.render({ snap: true }); },
    onOver: () => {},
    coach: new Coach({
      onSkip: () => finish(next),
      onDone: async () => {
        const to = next ?? 'week';
        const pick = await sheet({
          title: 'That’s the whole game', cls: 'pause',
          body: '<p>Ten rounds, one score. Spend big today or save for tomorrow. Complete cards in back-to-back rounds and your multiplier climbs to ×2.</p>',
          actions: [{ label: { classic: 'Play Classic', week: 'Start the Long Year' }[to], value: 'go', kind: 'go ready' }, { label: 'Return Home', value: 'home', kind: 'plain' }],
        });
        finish(pick === 'go' ? to : null);
      },
    }),
  });
}

applyPrefs();
const last = activeMode();
if (last?.startsWith('week/') && dayInPlay(runs[last.slice(5)])) playDay(runs[last.slice(5)]);
else if (['classic', 'rush', 'endless'].includes(last) && resumable(last)) start(last);
else goHome();

// Coming back on a new day: another day of the week has opened.
let shownDay = dayKey();
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && shownDay !== dayKey()) { shownDay = dayKey(); if (document.querySelector('.home')) showHome(); else if (document.querySelector('.week')) week(); }
});

if ('serviceWorker' in navigator && location.protocol.startsWith('http') && window.top === window.self) {
  navigator.serviceWorker.register('sw.js').catch(() => { /* still playable online */ });
}
