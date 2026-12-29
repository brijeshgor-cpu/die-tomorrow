// Everything that is not the game board: home, results, statistics, settings, help.
import { face } from './dice.js';
import { prefs, load, save, savedGame } from './store.js';
import { emptyMode, emptyStats, dailyStreak, dayKey, fromKey, shiftDay, DICE_SETS, unlocked, upgrade } from './stats.js';
import { BY_ID } from './objectives.js';
import { DETAILS } from './details.js';
import { HISTORY, VERSION, longDate } from './history.js';
import { MULTIPLIERS, RUSH } from './engine.js';
import { charmsEarned, weekName, weekDates } from './weekui.js';
import { DAYS, weekKey, unfinished } from './week.js';
import { burst, setSky, $, $$, app, el, sheet, setPref, animate, still, ICON, wordmark, niceDate, times, plural, clock } from './ui.js';
import { sound } from './sound.js';

const old = load('stats', null);
if (old?.v === 1) save('stats-first-rules', old);      // kept, in case it is ever wanted
export const stats = Object.assign(emptyStats(), upgrade(old));
export const saveStats = () => save('stats', stats);
if (old?.v === 1) saveStats();
const modeStats = (m) => stats.modes[m] ?? emptyMode();

// ── Home ───────────────────────────────────────────────────────────────────

export function home(go, run = null) {
  const week = weekKey(), inWeek = unfinished(run) && run.key === week && (run.day > 1 || savedGame('week'));
  const today = dayKey(), day = stats.days[today], streak = dailyStreak(stats);
  const open = (m) => { const g = savedGame(m); return g && !g.over && (m !== 'daily' || g.date === today) ? g : null; };
  const best = modeStats('classic').best, inClassic = open('classic'), inDaily = open('daily'), inRush = open('rush');
  const small = (m, name) => `<button class="link" data-go="${m}">${name}${open(m) ? `<small>Round ${open(m).round}</small>` : ''}</button>`;
  setSky('home');
  const cloud = (c) => `<svg class="cloud ${c}" viewBox="0 0 120 50" aria-hidden="true"><path d="M22 48a18 18 0 010-36 24 24 0 0144-4 17 17 0 0127 11 15 15 0 015 29z"/></svg>`;
  app.innerHTML = `
    <section class="home">
      <div class="sky">
        <i class="bigsun" aria-hidden="true"></i>${cloud('c1')}${cloud('c2')}
        <svg class="hills" viewBox="0 0 400 120" preserveAspectRatio="none" aria-hidden="true"><path class="far" d="M0 70C60 10 130 20 190 62S330 96 400 30V120H0z"/><path class="near" d="M0 100C70 60 150 118 230 84S350 58 400 84V120H0z"/></svg>
        ${wordmark('h1')}
        <p class="tag">Play today. Plan tomorrow.</p>
        <div class="hero" aria-hidden="true">
          ${[4, 1, 6].map((v, i) => `<span class="h${i}" data-set="${['coral', 'cream', 'sky'][i]}">${face(v)}</span>`).join('')}
          ${[5, 3].map((v, i) => `<span class="rise r${i}" data-set="gold">${face(v)}</span>`).join('')}
        </div>
      </div>
      <div class="ground"><svg class="grass" viewBox="0 0 400 24" preserveAspectRatio="none" aria-hidden="true"><path d="M0 14C80 -4 150 2 220 12S350 22 400 6V25H0z"/></svg>
        <button class="btn go ready" data-go="classic"><span>${inClassic ? 'Continue Classic' : 'Play Classic'}</span><small>${inClassic ? `Round ${inClassic.round} of 10` : best ? `Best ${best}` : '10 rounds'}</small></button>
        <div class="duo">
          <button class="btn plain" data-go="daily"><span>Daily<em>${day ? `Today’s score ${day.score}` : niceDate(new Date(), { weekday: 'short', day: 'numeric', month: 'short' })}</em></span><small>${inDaily ? `Continue round ${inDaily.round}` : streak ? `${streak}-day streak` : 'No streak yet'}</small></button>
          <button class="btn plain sunset" data-go="rush"><span>Rush<em>Beat the sunset</em></span><small>${inRush ? `Continue round ${inRush.round}` : modeStats('rush').best ? `Best ${modeStats('rush').best}` : `${RUSH.start} seconds`}</small></button>
        </div>
        <button class="btn plain blossom" data-go="week"><span>The Long Year<em>${weekName(week)}, ${weekDates(week)}</em></span><small>${inWeek ? DAYS[run.day - 1].name : stats.weeks?.[week]?.wins ? 'Won' : stats.weeks?.[week] ? 'Try again' : 'New'}</small></button>
        <div class="modes">${small('endless', 'Endless')}${small('practice', 'Practice')}</div>
        <nav>
          <button data-go="stats">${ICON.stats}Statistics</button>
          <button data-go="help">${ICON.help}How to Play</button>
          <button data-go="settings">${ICON.settings}Settings</button>
        </nav>
      </div>
    </section>`;
  $('.home').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  // The dice on the home screen are there to be poked.
  $$('.hero span').forEach((n) => n.addEventListener('pointerdown', () => { sound.place(); tumble(n); }));
  fidget($('.hero'));
  $$('.rise').forEach((n, i) => animate(n, [{ transform: 'translateY(60%)' }, { transform: 'none' }], { duration: 900, delay: 150 + i * 120, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}

/** One die flips over and lands on a new face. */
function tumble(n) {
  n.innerHTML = face(1 + Math.floor(Math.random() * 6));
  n.busy = animate(n, [{ transform: 'none' }, { transform: 'translateY(-46%) rotate(170deg) scale(1.08)', offset: 0.45 }, { transform: 'translateY(0) rotate(360deg) scale(1.08, .9)', offset: 0.85 }, { transform: 'rotate(360deg)' }], { duration: 620, easing: 'cubic-bezier(.3,.6,.4,1)' });
}

function jiggle(n, delay = 0) {
  n.busy = animate(n, [{ transform: 'none' }, { transform: 'translateY(-7%) rotate(-9deg)' }, { transform: 'translateY(0) rotate(8deg) scale(1.03, .97)' }, { transform: 'translateY(-4%) rotate(-5deg)' }, { transform: 'rotate(3deg)' }, { transform: 'none' }], { duration: 640, delay, easing: 'ease-in-out' });
}

/** Restless dice: every second or so one jiggles; now and then one flips, or they all shiver. */
function fidget(hero) {
  const dice = $$('span', hero);
  let turn = 0;
  const next = () => {
    if (!hero.isConnected) return;
    if (!document.hidden && !still() && !document.querySelector('dialog[open]')) {
      const free = dice.filter((n) => n.busy?.playState !== 'running'), n = free[Math.floor(Math.random() * free.length)];
      turn++;
      if (turn % 7 === 0) free.forEach((d, i) => jiggle(d, i * 70));
      else if (n) turn % 4 === 0 ? tumble(n) : jiggle(n);
    }
    setTimeout(next, 900 + Math.random() * 900);
  };
  setTimeout(next, 1300);
}

// ── Results ────────────────────────────────────────────────────────────────

function summary(g) {
  const hits = g.history.filter((h) => h.done).length;
  const top = g.history.reduce((b, h, i) => (h.points > g.history[b].points ? i : b), 0);
  const first = hits === g.history.length ? 'You scored in every round' : hits ? `You scored in ${hits} of ${g.history.length} rounds` : 'No objectives this time';
  if (!hits) return `${first}. Start with the two-dice cards and build a streak from there.`;
  const second = g.bestStreak >= 2 ? `, with a best streak of ${g.bestStreak}` : '';
  return `${first}${second}. Round ${top + 1} was your strongest, worth ${g.history[top].points}.`;
}

export function shareText(g) {
  const row = g.history.map((h) => (h.done > 1 ? '🟢' : h.done ? '🟩' : '⬜')).join('');
  const name = g.mode === 'daily' ? `Daily ${niceDate(fromKey(g.date), { day: 'numeric', month: 'short', year: 'numeric' })}` : { classic: 'Classic', endless: 'Endless', practice: 'Practice', rush: g.relaxed ? 'Rush (relaxed)' : 'Rush' }[g.mode];
  const top = Math.max(1, ...g.history.map((h) => h.mult));
  return `Dicety, ${name}\n${g.score} points, ${plural(g.completed, 'objective')}, best multiplier ${times(top)}\n${g.mode === 'rush' ? `${plural(g.history.length, 'round')} before sunset` : g.mode === 'endless' ? plural(g.history.length, 'round') : row}`;
}

export function results(g, rec, fresh, go, charms = []) {
  const top = Math.max(1, ...g.history.map((h) => h.mult)), max = Math.max(1, ...g.history.map((h) => h.points));
  const gap = g.score - rec.previousBest;
  const compare = g.mode === 'practice' ? 'Practice game, not recorded'
    : rec.replay ? `Replay. Your first score was ${stats.days[g.date].score}`
    : rec.isBest ? (rec.previousBest ? `New personal best, up ${gap}` : 'Your first personal best')
    : gap === 0 ? 'Level with your personal best' : `${-gap} short of your best, ${rec.previousBest}`;
  const many = g.history.length > 14;
  setSky(rec.isBest ? 0 : 4);
  app.innerHTML = `
    <section class="results ${rec.isBest ? 'isbest' : ''}">
      <div class="sunbox"><i class="sun" aria-hidden="true"></i>
        <p class="r-mode">${g.mode === 'daily' ? `Daily Challenge, ${niceDate(fromKey(g.date))}` : { classic: 'Classic', endless: `Endless, ${g.history.length} rounds`, practice: 'Practice', rush: `Rush${g.relaxed ? ', relaxed' : ''}, ${plural(g.history.length, 'round')}` }[g.mode]}</p>
        <output class="score final">${g.score}</output>
        <p class="compare">${compare}</p>
      </div>
      <p class="summary">${summary(g)}</p>
      <figure class="rounds ${many ? 'many' : ''}" aria-label="Points by round: ${g.history.map((h, i) => `round ${i + 1}, ${h.points}`).join('; ')}">
        ${g.history.map((h, i) => `<div class="${h.done ? '' : 'zero'}"><b>${h.points || ''}</b><i data-heat="${MULTIPLIERS.indexOf(h.mult)}" style="height:${h.points ? Math.max(5, (h.points / max) * 100) : 0}%"></i><span>${many && (i + 1) % 5 ? '' : i + 1}</span></div>`).join('')}
      </figure>
      <dl class="facts"><div><dd>${g.completed}</dd><dt>Completed</dt></div>${g.mode === 'rush' ? `<div><dd>${clock(g.lasted)}</dd><dt>Time lasted</dt></div>` : `<div><dd>${g.expired}</dd><dt>Expired</dt></div>`}<div><dd>${times(top)}</dd><dt>Top multiplier</dt></div></dl>
      ${fresh.length ? `<p class="unlock">${fresh.map((d) => `<span data-set="${d.id}">${face(5)}</span>`).join('')}<span>${fresh.map((d) => d.name).join(' and ')} dice unlocked. Choose them in Settings.</span></p>` : ''}
      ${charmsEarned(charms)}
      <div class="actions">
        <button class="btn go ready" data-go="again">Play Again</button>
        <div class="pair"><button class="btn plain" data-go="share">Share Results</button><button class="btn plain" data-go="home">Return Home</button></div>
      </div>
    </section>`;
  $('.results').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) b.dataset.go === 'share' ? share(g, b) : go(b.dataset.go); });
  if (rec.isBest) { sound.best(); [250, 650, 1050].forEach((ms) => setTimeout(() => { const box = $('.results'); if (box) burst(box, $('.final', box), 26); }, ms)); }
  $$('.rounds i').forEach((n, i) => animate(n, [{ transform: 'scaleY(0)' }, { transform: 'none' }], { duration: 420, delay: Math.min(i, 20) * 35, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'backwards' }));
}

async function share(g, btn) {
  const text = shareText(g), touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.share) {
    try { return await navigator.share({ text }); } catch (e) { if (e.name === 'AbortError') return; }
  }
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = 'Copied';
    setTimeout(() => { btn.textContent = 'Share Results'; }, 1600);
  } catch {
    sheet({ title: 'Share results', body: `<p>Select and copy this text.</p><textarea readonly rows="4" aria-label="Results">${text}</textarea>`, wire: (d) => { const t = $('textarea', d); t.onfocus = () => t.select(); } });
  }
}

// ── Statistics ─────────────────────────────────────────────────────────────

function lineChart(log) {
  const pts = log.slice(-30);
  if (pts.length < 2) return '<p class="empty">Your score line appears after two games.</p>';
  const W = 320, H = 110, hi = Math.max(...pts), lo = Math.min(...pts), span = hi - lo || 1;
  const x = (i) => 6 + (i / (pts.length - 1)) * (W - 48), y = (v) => 12 + (1 - (v - lo) / span) * (H - 24);
  const avg = pts.reduce((a, b) => a + b, 0) / pts.length, end = pts.length - 1;
  return `<svg class="line" viewBox="0 0 ${W} ${H}" role="img" aria-label="Last ${pts.length} scores, from ${pts[0]} to ${pts[end]}, average ${Math.round(avg)}">
    <line class="avg" x1="6" x2="${W - 42}" y1="${y(avg)}" y2="${y(avg)}"/>
    <polyline points="${pts.map((v, i) => `${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ')}"/>
    <circle cx="${x(end)}" cy="${y(pts[end])}" r="4"/><text x="${x(end) + 10}" y="${y(pts[end]) + 4}">${pts[end]}</text></svg>
    <p class="note">Last ${pts.length} games. The dashed line is your average.</p>`;
}

export function statistics(back, mode = 'classic') {
  setSky(2);
  const byRounds = mode === 'endless' || mode === 'rush', easy = modeStats('relaxed');
  const m = modeStats(mode), tried = m.done + m.expired, used = Math.max(1, ...m.placed), all = m.placed.reduce((a, b) => a + b, 0);
  const today = dayKey(), cells = Array.from({ length: 28 }, (_, i) => shiftDay(today, i - 27));
  app.innerHTML = `
    <section class="page">
      <header class="bar"><button class="icon" data-back aria-label="Back">${ICON.back}</button><h1>Statistics</h1><span class="icon"></span></header>
      <div class="seg" role="group" aria-label="Mode">${[['classic', 'Classic'], ['daily', 'Daily'], ['rush', 'Rush'], ['endless', 'Endless']].map(([k, n]) => `<button data-mode="${k}" aria-pressed="${k === mode}">${n}</button>`).join('')}</div>
      <div class="bigbest"><dd>${m.best || '–'}</dd><dt>Personal best</dt></div>
      <dl class="facts four">
        <div><dd>${m.games}</dd><dt>Games played</dt></div>
        <div><dd>${m.games ? Math.round(m.total / m.games) : '–'}</dd><dt>Average score</dt></div>
        <div><dd>${m.bestStreak || '–'}</dd><dt>Best scoring streak</dt></div>
        <div><dd>${byRounds ? m.bestRounds || '–' : dailyStreak(stats)}</dd><dt>${byRounds ? 'Most rounds' : 'Daily streak'}</dt></div>
      </dl>
      ${mode === 'rush' && easy.games ? `<p class="note">Relaxed Rush: best ${easy.best} from ${plural(easy.games, 'game')}.</p>` : ''}
      <h2>Objectives</h2>
      <div class="rate"><div class="rail"><i style="width:${tried ? (m.done / tried) * 100 : 0}%"></i></div><p class="note">${tried ? `${m.done} completed, ${Math.round((m.done / tried) * 100)}% of those that left the board` : 'Finish a game to see your completion rate.'}</p></div>
      ${mode === 'daily' ? `<h2>Last four weeks</h2><div class="days">${cells.map((k) => { const d = stats.days[k]; return `<div class="${d ? 'on' : ''}" ${k === today ? 'aria-current="date"' : ''} aria-label="${niceDate(fromKey(k))}: ${d ? `${d.score} points` : 'not played'}"><span>${fromKey(k).getDate()}</span><b>${d ? d.score : ''}</b></div>`; }).join('')}</div>` : ''}
      <h2>Scores over time</h2>${lineChart(m.log)}
      <h2>Dice you place</h2>
      <div class="usage">${m.placed.map((n, i) => `<div aria-label="${i + 1}: ${n} placed"><b>${all ? Math.round((n / all) * 100) + '%' : ''}</b><i style="height:${(n / used) * 64}px"></i>${face(i + 1)}</div>`).join('')}</div>
    </section>`;
  $('.page').addEventListener('click', (e) => {
    if (e.target.closest('[data-back]')) back();
    const s = e.target.closest('[data-mode]');
    if (s) { statistics(back, s.dataset.mode); $(`[data-mode="${s.dataset.mode}"]`).focus(); }
  });
}

// ── Settings ───────────────────────────────────────────────────────────────

export function settings() {
  const have = unlocked(stats);
  const seg = (key, opts, label) => `<div class="set"><span>${label}</span><div class="seg" role="group" aria-label="${label}">${opts.map(([v, n]) => `<button data-key="${key}" data-val="${v}" aria-pressed="${String(prefs[key]) === String(v)}">${n}</button>`).join('')}</div></div>`;
  const body = `
    ${seg('theme', [['auto', 'Auto'], ['light', 'Light'], ['dark', 'Dark']], 'Appearance')}
    ${seg('sound', [[true, 'On'], [false, 'Off']], 'Sound')}
    ${seg('motion', [['auto', 'Auto'], ['on', 'Full'], ['off', 'Reduced']], 'Motion')}
    ${seg('autosave', [[true, 'On'], [false, 'Off']], 'Save leftover dice for me')}
    <h3>Dice</h3>
    <div class="sets">${DICE_SETS.map((d) => { const ok = have.includes(d.id), [a, b] = d.goal(stats); return `<button data-key="dice" data-val="${d.id}" data-set="${d.id}" aria-pressed="${prefs.dice === d.id}" ${ok ? '' : 'disabled'}>${face(5)}<b>${d.name}</b><small>${ok ? '' : `${d.how} (${Math.min(a, b)} of ${b})`}</small></button>`; }).join('')}</div>
    <button class="about" data-history><img src="icons/icon.svg" alt="" width="44" height="44"><span><b>What’s new</b><small>Version ${VERSION}</small></span></button>
    <button class="link danger" data-reset>Reset statistics</button>`;
  return sheet({ title: 'Settings', body, wire: (d) => d.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-key]');
    if (b) {
      const v = { true: true, false: false }[b.dataset.val] ?? b.dataset.val;
      setPref(b.dataset.key, v);
      $$(`[data-key="${b.dataset.key}"]`, d).forEach((x) => x.setAttribute('aria-pressed', x === b));
      if (b.dataset.key === 'sound') sound.place();
    }
    if (e.target.closest('[data-history]')) await history();
    if (e.target.closest('[data-reset]')) {
      const yes = await sheet({ title: 'Reset statistics?', body: '<p>This clears every score, the daily history and any unlocked dice on this device. It can’t be undone.</p>', actions: [{ label: 'Reset statistics', value: 'yes', kind: 'warn' }, { label: 'Keep them', value: '', kind: 'plain' }] });
      if (yes) {
        Object.assign(stats, emptyStats());
        saveStats();
        setPref('dice', 'ivory');
        d.close('reset');
      }
    }
  }) });
}

// ── Version history ────────────────────────────────────────────────────────

export function history() {
  let day = '';
  const release = (r) => {
    const heading = r.date === day ? '' : `<h3>${longDate(day = r.date)}</h3>`;
    return `${heading}<section><h4><span>${r.v}</span>${r.name}</h4><ul>${r.notes.map((n) => `<li>${n}</li>`).join('')}</ul></section>`;
  };
  return sheet({ title: 'What’s new', cls: 'history', body: HISTORY.map(release).join('') });
}

// ── Card rules ─────────────────────────────────────────────────────────────

const KINDS = { sun: 'Totals', sky: 'Climbs and falls', plum: 'Patterns', coral: 'Odd, even, high and low', leaf: 'How numbers relate', rose: 'Sets of numbers' };

/** Explains one card. info: { hue, status, fits } describes it on the current board. */
export function cardInfo(id, { hue, status, fits }) {
  const o = BY_ID[id], [how, yes, no, why] = DETAILS[id];
  const row = (d) => `<span class="ex">${d.map(face).join('')}</span>`;
  return sheet({
    title: o.name, cls: 'info',
    body: `<p class="kind"><span data-hue="${hue}">${KINDS[hue]}</span>${o.pts} points</p>
      <p class="how">${how}</p>
      <dl class="egs"><div><dt>Scores</dt><dd>${row(yes)}</dd></div><div><dt>Misses</dt><dd>${row(no)}<small>This ${why}.</small></dd></div></dl>
      <p class="now">${status} ${fits}</p>`,
    actions: [{ label: 'Got it', value: '', kind: 'go ready' }],
  });
}

// ── Rush ───────────────────────────────────────────────────────────────────

/** Explains the clock and lets the player pick a pace. Resolves to 'normal', 'relaxed' or ''. */
export function rushIntro() {
  const best = (m) => (modeStats(m).best ? `Best ${modeStats(m).best}` : '');
  return sheet({
    title: 'Beat the sunset', cls: 'rush',
    body: `<p>Score all you can before the sun goes down. There’s no round limit, and every card you finish buys more daylight.</p>
      <dl class="buys">${Object.entries(RUSH.card).map(([n, s]) => `<div><dt>${n} dice</dt><dd>+${s}s</dd></div>`).join('')}</dl>
      <p>Reaching ×2 adds ${RUSH.heat} more seconds. The sun sinks faster every ${RUSH.every} rounds.</p>`,
    actions: [
      { label: `<span>Start</span><small>${best('rush') || `${RUSH.start} seconds`}</small>`, value: 'normal', kind: 'go ready' },
      { label: `<span>Relaxed<em>Twice the time</em></span><small>${best('relaxed') || `${RUSH.start / 30} minutes`}</small>`, value: 'relaxed', kind: 'plain' },
    ],
  });
}

// ── How to play ────────────────────────────────────────────────────────────

// Inside another page (the Claude app) the guide opens on the web instead of replacing the game.
const framed = window.top !== window.self;
const guide = framed ? 'href="https://brijeshgor-cpu.github.io/die-tomorrow/www/guide.html" target="_blank" rel="noopener"' : 'href="guide.html"';

export function help() {
  const row = (vs) => `<span class="mini" aria-hidden="true">${vs.map((v) => (typeof v === 'number' ? face(v) : `<i>${v}</i>`)).join('')}</span>`;
  return sheet({
    title: 'How to play', cls: 'help',
    body: `<ol>
      <li>${row([4, 3, 1])}<p><b>Play as many dice as you like.</b> Place them on cards, or discard them in Waste.</p></li>
      <li class="tm">${row([6, 5])}<p><b>Save up to two for tomorrow.</b> You always get three new dice, so save none and you start with just three.</p></li>
      <li>${row([2, 5, 2])}<p><b>Fill every slot to score.</b> A card can take several rounds, but it leaves when its rounds run out. Tap any card to see its rules.</p></li>
      <li>${row(MULTIPLIERS.map(times))}<p><b>Score in back-to-back rounds.</b> The multiplier climbs, and a round without a completed card resets it.</p></li>
    </ol>
    <a class="link more" ${guide}>See the full guide with screenshots</a>
    <p class="keys">Keyboard: 1–5 picks a die, arrows choose a slot, Enter places it. T saves, W discards, U undoes, F finishes.</p>`,
    actions: [{ label: 'Play the tutorial', value: 'tutorial', kind: 'go ready' }],
  });
}
