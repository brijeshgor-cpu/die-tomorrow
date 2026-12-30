// Screens for the Long Year: the week ahead, each night's choice, and the charms.
import { face } from './dice.js';
import { sound } from './sound.js';
import { DAYS, CHARMS, CHARM_BY_ID, HOLD, GROW, WIN, FIRST_YEAR, today, owned, hit, suns, totalOf, unfinished, weekKey, keyFor, yearOf, numberOf, weeksIn, span, daysOpen } from './week.js';
import { burst, setSky, $, $$, app, el, sheet, animate, say, share, ICON, plural, niceDate } from './ui.js';

const svg = (d) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
const ART = {
  net: '<path d="M3 7c4 9 14 9 18 0M6 11l12 0M9 8v7M15 8v7M12 8v8"/>',
  low: '<path d="M12 4v11M7 11l5 5 5-5M6 20h12"/>',
  early: '<path d="M4 17h16M7 17a5 5 0 0110 0M12 5v3M5 9l2 2M19 9l-2 2"/>',
  change: '<circle cx="9" cy="10" r="5"/><circle cx="16" cy="15" r="4"/>',
  extra: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  double: '<rect x="4" y="8" width="10" height="10" rx="2.5"/><path d="M10 5h7a3 3 0 013 3v7"/>',
  hot: '<path d="M12 3c1 4 5 5 5 10a5 5 0 01-10 0c0-2 1-3 2-4 0 2 1 3 2 3 1-3 0-6 1-9z"/>',
  owl: '<path d="M19 14A8 8 0 119 5a6.500 6.500 0 0010 9z"/>',
  second: '<path d="M8 4v16M4 8l4-4 4 4M16 20V4M12 16l4 4 4-4"/>',
  big: '<path d="M12 4l2.400 5 5.600.7-4.100 3.800 1.100 5.500-5-2.800L7 19l1.100-5.500L4 9.700 9.600 9z"/>',
  deep: '<path d="M5 6h14v7a7 7 0 01-14 0zM9 10h6"/>',
  sunrise: '<circle cx="12" cy="12" r="8"/><path d="M12 4a8 8 0 010 16z" fill="currentColor"/>',
};
const icon = (id) => svg(ART[id]);
export const chip = (id) => `<button class="charm" data-charm="${id}">${icon(id)}${CHARM_BY_ID[id].name}</button>`;
export const charmInfo = (id) => sheet({ title: CHARM_BY_ID[id].name, body: `<p class="how">${CHARM_BY_ID[id].text}</p>`, actions: [{ label: 'Got it', value: '', kind: 'go ready' }] });

const bar = (title, sub = '') => `<header class="bar"><button class="icon" data-act="back" aria-label="Back">${ICON.back}</button><div class="where"><h1>${title}</h1>${sub ? `<span class="round">${sub}</span>` : ''}</div><span class="icon"></span></header>`;

const short = (d) => d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
export const weekName = (key) => `Week ${numberOf(key)}`;
export const weekDates = (key) => span(key).map(short).join(' to ');

/** The week as an arc of suns: beaten days are gold, today is up next, later days are still to open. */
const arc = (run) => { const open = daysOpen(run.key); return `<ol class="arc">${run.days.map((d, i) => {
  const score = run.scores[i], won = hit(run, i), past = i < run.scores.length, now = i === run.day - 1 && run.phase === 'day' && i < open;
  const state = past ? (score == null ? 'skipped' : `${score} points, target ${d.target}`) : `target ${d.target}${i < open ? '' : ', not open yet'}`;
  return `<li class="${won ? 'won' : past ? 'missed' : now ? 'now' : i < open ? 'open' : ''}" style="--up:${1 - ((i - 3) / 3) ** 2}" aria-label="${d.name}: ${state}"><b>${past ? score ?? '–' : d.target}</b><span>${d.name.slice(0, 3)}</span></li>`;
}).join('')}</ol>`; };

const listen = (root, go) => root.addEventListener('click', (e) => {
  const c = e.target.closest('[data-charm]'), a = e.target.closest('[data-act]');
  if (c) return charmInfo(c.dataset.charm);
  if (a) go(a.dataset.act);
});

/** The morning: where the week stands and what today asks. info: { playing, other } */
export function weekScreen(run, stats, { playing, other }, go) {
  const n = owned(stats).length, past = stats.weeks?.[run.key], open = daysOpen(run.key), live = run.key === weekKey();
  const over = run.phase === 'done', wait = !over && run.day > open, d = today(run), behind = live && !over && run.day < open;
  const best = past?.tries ? `<p>Your best try: ${past.best} points, ${past.suns ?? 0} of 7 targets.</p>` : '';
  const saved = run.day > 1 && !over ? (run.carry.length ? `<p class="carried"><span>Dice you saved</span>${run.carry.map((v) => `<i data-set="gold">${face(v)}</i>`).join('')}</p>` : '<p>You have no saved dice, so you start with three.</p>') : '';
  const ask = over ? `<h2>${suns(run)} of 7 targets</h2><p>${totalOf(run)} points this week. A new week opens on Monday.</p>`
    : wait ? `<h2>${d.name} opens tomorrow</h2><p>Score <b>${d.target}</b> in ${d.rounds === 5 ? 'five' : 'seven'} rounds.${d.note ? ` ${d.note}` : ''}</p>${saved}`
    : `<h2>${d.name}</h2><p>Score <b>${d.target}</b> in ${d.rounds === 5 ? 'five' : 'seven'} rounds.${d.note ? ` ${d.note}` : ''}</p>${saved}${behind ? `<p>Today is ${DAYS[open - 1].name}. Earlier days stay open until you play or skip them.</p>` : ''}${run.day === 1 ? best : ''}`;
  setSky(1);
  app.innerHTML = `<section class="page week">${bar(weekName(run.key), weekDates(run.key))}
    ${arc(run)}
    <div class="ask">${ask}</div>
    ${run.day === 1 ? `<ul class="ways"><li>One short game opens each day. Beat ${WIN} of the 7 targets to win the week.</li><li>Beat a target and you choose a charm that night. It bends the rules for the rest of the week.</li><li>Dice you save on the last round are there in the morning.</li><li>Cards grow by ${GROW} points for every round they wait.</li></ul>`
      : over ? '' : `<h2>Your charms</h2>${run.charms.length ? `<ul class="held">${run.charms.map((id) => `<li>${icon(id)}<div><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</div></li>`).join('')}</ul>` : '<p class="note">None yet. Beat a target to choose one.</p>'}`}
    <div class="actions">${over ? `<button class="btn go ready" data-act="again">Replay ${weekName(run.key).toLowerCase()}</button>` : wait ? '<button class="btn go ready" data-act="classic">Play Classic</button>' : `<button class="btn go ready" data-act="play">${playing ? 'Continue' : 'Play'} ${d.name}</button>`}
      <div class="pair"><button class="btn plain" data-act="year">The year</button><button class="btn plain" data-act="charms"><span>Charms</span><small>${n} of ${CHARMS.length}</small></button></div>
      ${behind && !playing ? `<button class="link" data-act="skip">Skip to ${DAYS[open - 1].name}</button>` : ''}
      ${other ? `<button class="link" data-act="other">Finish ${weekName(other.key).toLowerCase()} (${today(other).name})</button>` : ''}
      ${!over && (run.day > 1 || playing) ? '<button class="link" data-act="restart">Start the week again</button>' : ''}</div>
  </section>`;
  listen($('.week'), go);
}

const plus = (names) => (names.length ? `<p class="unlock">${names.map((id) => icon(id)).join('')}<span>${new Intl.ListFormat('en-GB').format(names.map((id) => CHARM_BY_ID[id].name))} earned. ${names.length > 1 ? 'They can' : 'It can'} turn up when you beat a target in the Long Year.</span></p>` : '');
export const charmsEarned = plus;

const shareDay = (run, i) => {
  const d = run.days[i], date = new Date(span(run.key)[0]);
  date.setDate(date.getDate() + i);
  return `Dicety, ${niceDate(date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}\n${run.scores[i]} points, target ${d.target} ${hit(run, i) ? 'beaten ☀️' : 'missed'}\n${(run.last ?? []).map((n) => (n > 1 ? '🟢' : n ? '🟩' : '⬜')).join('')}`;
};

/** After a day: the result, then tonight's choice or the end of the week. extra: { earned, dice, best } */
export function dayEnd(run, { earned = [], dice = '', best = false }, go) {
  const i = run.scores.length - 1, d = run.days[i], score = run.scores[i], gap = score - d.target;
  const done = !unfinished(run), n = suns(run), won = done && n >= WIN, pick = !done && run.offer.length > 0, full = run.charms.length >= HOLD, next = run.days[i + 1];
  setSky(won ? 0 : 4);
  const head = gap < 0 ? `${-gap} short of ${d.target}` : gap ? `Target beaten by ${gap}` : 'Target met exactly';
  app.innerHTML = `<section class="results night ${won ? 'isbest' : ''}">
    <div class="sunbox"><i class="sun" aria-hidden="true"></i><p class="r-mode">${d.name}</p><output class="score final">${score}</output><p class="compare">${head}</p></div>
    ${pick ? '' : arc(run)}
    ${dice}${plus(earned)}
    ${pick ? `<div class="pickbox"><h2>${full ? 'Swap a charm tonight?' : 'Choose a charm'}</h2>
      <div class="offer" role="group" aria-label="Charms on offer">${run.offer.map((id) => `<button data-take="${id}" aria-pressed="false">${icon(id)}<span><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</span></button>`).join('')}</div>
      ${full ? `<div class="drop" hidden><p>Give up which one?</p><div class="offer">${run.charms.map((id) => `<button data-drop="${id}" aria-pressed="false">${icon(id)}<span><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</span></button>`).join('')}</div></div>` : ''}</div>`
      : done ? `<p class="summary">${won ? `<b>You won the week</b>, with ${n} of 7 targets` : `You beat ${n} of 7 targets. ${WIN} wins the week`} and ${totalOf(run)} points.${best ? ' That’s your best for this week.' : ''} ${run.key === weekKey() ? 'A new week opens on Monday.' : ''}</p>`
      : `<p class="summary">No charm tonight, but the week goes on. ${next.name} asks for ${next.target}.</p>`}
    <div class="actions">${pick ? `<button class="btn go" data-act="dawn" aria-disabled="true">Pick one to continue</button>${full ? '<button class="btn plain" data-act="keep">Keep what I have</button>' : ''}<button class="link" data-act="share">Share this score</button>`
      : `${done ? `<button class="btn go ready" data-act="again">Replay ${weekName(run.key).toLowerCase()}</button>` : '<button class="btn go ready" data-act="keep">Continue</button>'}<div class="pair"><button class="btn plain" data-act="share">Share Results</button>${done ? '<button class="btn plain" data-act="year">The year</button>' : '<button class="btn plain" data-act="home">Return Home</button>'}</div>${done ? '<button class="link" data-act="home">Return Home</button>' : ''}`}</div>
  </section>`;
  const root = $('.night');
  if (won) { sound.best(); [250, 650, 1050].forEach((ms) => setTimeout(() => root.isConnected && burst(root, $('.final', root), 26), ms)); }
  let take = null, drop = null;
  const press = (kind, id) => $$(`[data-${kind}]`, root).forEach((b) => b.setAttribute('aria-pressed', b.dataset[kind] === id));
  root.addEventListener('click', (e) => {
    const t = e.target.closest('[data-take]'), x = e.target.closest('[data-drop]'), a = e.target.closest('[data-act]')?.dataset.act;
    if (t) { take = t.dataset.take; press('take', take); sound.lift(); if (full) $('.drop', root).hidden = false; }
    if (x) { drop = x.dataset.drop; press('drop', drop); sound.lift(); }
    if (t || x) {
      const btn = $('[data-act=dawn]', root), ready = take && (!full || drop);
      btn.classList.toggle('ready', !!ready);
      btn.setAttribute('aria-disabled', !ready);
      btn.textContent = !ready ? 'Now choose one to give up' : full ? `Swap for ${CHARM_BY_ID[take].name}` : `Take ${CHARM_BY_ID[take].name}`;
      if (t && full && !drop) $('.drop', root).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
      return;
    }
    if (a === 'share') return share(shareDay(run, i), e.target.closest('[data-act]'));
    if (a === 'dawn') { if (take && (!full || drop)) go('dawn', take, drop); return; }
    if (a) go(a);
  });
  say(`${d.name}: ${score} points. ${head}`);
}

/** Every week of a year: gold when won, open up to this week, locked after it. */
export function yearScreen(year, stats, runs, go) {
  const now = weekKey(), total = weeksIn(year), keys = Array.from({ length: total }, (_, i) => keyFor(year, i + 1));
  const won = keys.filter((k) => stats.weeks?.[k]?.wins).length;
  setSky(0);
  app.innerHTML = `<section class="page year">${bar('The Long Year', `${year}, ${won} of ${total} won`)}
    <ol class="weeks">${keys.map((k) => {
      const w = stats.weeks?.[k], shut = k > now, on = unfinished(runs[k]) && runs[k].scores.length, got = Math.max(w?.suns ?? 0, on ? suns(runs[k]) : 0);
      const state = shut ? 'opens later' : w?.wins ? `won, best ${w.best}` : on ? `in progress, ${got} of 7 targets` : w ? `${got} of 7 targets` : 'not played';
      return `<li><button data-week="${k}" class="${w?.wins ? 'won' : on || w ? 'tried' : ''}" ${k === now ? 'aria-current="date"' : ''} ${shut ? 'disabled' : ''} aria-label="${weekName(k)}, ${weekDates(k)}, ${state}"><b>${numberOf(k)}</b><span>${w?.wins ? w.best : shut ? '' : w || on ? `${got}/7` : ''}</span></button></li>`;
    }).join('')}</ol>
    <p class="note">A new week opens every Monday. Beat ${WIN} of 7 targets to turn it gold. Play or replay any week that’s open.</p>
    <div class="actions">${year < yearOf(now) ? `<button class="link" data-year="${year + 1}">See ${year + 1}</button>` : ''}${year > FIRST_YEAR ? `<button class="link" data-year="${year - 1}">See ${year - 1}</button>` : ''}</div>
  </section>`;
  $('.year').addEventListener('click', (e) => {
    const w = e.target.closest('[data-week]'), y = e.target.closest('[data-year]');
    if (w) go('week', w.dataset.week);
    else if (y) go('year', Number(y.dataset.year));
    else if (e.target.closest('[data-act=back]')) go('back');
  });
}

/** Every charm, with how close the locked ones are. */
export function charmScreen(stats, back) {
  const mine = owned(stats);
  setSky(2);
  app.innerHTML = `<section class="page charmbook">${bar('Charms', `${mine.length} of ${CHARMS.length}`)}
    <p class="note">Charms work only in the Long Year. Earn them by playing any mode.</p>
    <ul class="held">${CHARMS.map((c) => {
      const has = mine.includes(c.id), [a, b] = c.goal?.(stats) ?? [1, 1];
      return `<li class="${has ? '' : 'locked'}">${has ? icon(c.id) : ICON.lock}<div><b>${c.name}</b>${c.text}${has ? '' : `<span class="todo"><span>${c.how}</span><span>${Math.min(a, b)} of ${b}</span></span><span class="rail"><i style="width:${Math.min(100, (a / b) * 100)}%"></i></span>`}</div></li>`;
    }).join('')}</ul></section>`;
  listen($('.charmbook'), back);
}
