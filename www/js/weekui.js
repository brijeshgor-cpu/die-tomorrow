// Screens for the Long Year: the week ahead, each night's choice, and the charms.
import { face } from './dice.js';
import { sound } from './sound.js';
import { DAYS, CHARMS, CHARM_BY_ID, HOLD, GROW, today, owned } from './week.js';
import { burst, setSky, $, $$, app, el, sheet, animate, say, ICON, plural } from './ui.js';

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

/** The week as an arc of suns: beaten days are gold, today is up next. */
const arc = (run) => `<ol class="arc">${DAYS.map((d, i) => {
  const score = run.scores[i], won = score >= d.target, now = i === run.day - 1 && run.phase === 'day';
  return `<li class="${won ? 'won' : score != null ? 'missed' : now ? 'now' : ''}" style="--up:${1 - ((i - 3) / 3) ** 2}" aria-label="${d.name}: ${score != null ? `${score} points, target ${d.target}` : `target ${d.target}`}"><b>${score ?? d.target}</b><span>${d.name.slice(0, 3)}</span></li>`;
}).join('')}</ol>`;

const listen = (root, go) => root.addEventListener('click', (e) => {
  const c = e.target.closest('[data-charm]'), a = e.target.closest('[data-act]');
  if (c) return charmInfo(c.dataset.charm);
  if (a) go(a.dataset.act);
});

/** The morning: where the week stands and what today asks. */
export function weekScreen(run, stats, playing, go) {
  const d = today(run), n = owned(stats).length;
  setSky(1);
  app.innerHTML = `<section class="page week">${bar('The Long Year', 'Spring, week 1')}
    ${arc(run)}
    <div class="ask"><h2>${d.name}</h2><p>Score <b>${d.target}</b> in ${d.rounds === 5 ? 'five' : 'seven'} rounds.${d.note ? ` ${d.note}` : ''}</p>
      ${run.carry.length && run.day > 1 ? `<p class="carried"><span>Saved last night</span>${run.carry.map((v) => `<i data-set="gold">${face(v)}</i>`).join('')}</p>` : run.day > 1 ? '<p>You saved nothing last night, so you start with three dice.</p>' : ''}</div>
    ${run.day === 1 ? `<ul class="ways"><li>Beat each day’s target to reach the next.</li><li>Choose a charm every night. It bends the rules until the week ends.</li><li>Dice you save on the last round are yours in the morning.</li><li>It’s spring, so cards grow by ${GROW} points for every round they wait.</li></ul>`
      : `<h2>Your charms</h2>${run.charms.length ? `<ul class="held">${run.charms.map((id) => `<li>${icon(id)}<div><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</div></li>`).join('')}</ul>` : '<p class="note">None this week.</p>'}`}
    <div class="actions"><button class="btn go ready" data-act="play">${playing ? 'Continue' : 'Play'} ${d.name}</button>
      <button class="btn plain" data-act="charms"><span>All charms</span><small>${n} of ${CHARMS.length}</small></button>
      ${run.day > 1 || playing ? '<button class="link" data-act="restart">Start the week again</button>' : ''}</div>
  </section>`;
  listen($('.week'), go);
}

const plus = (names) => (names.length ? `<p class="unlock">${names.map((id) => icon(id)).join('')}<span>${names.map((id) => CHARM_BY_ID[id].name).join(' and ')} earned. ${names.length > 1 ? 'They can' : 'It can'} turn up at night in the Long Year.</span></p>` : '');
export const charmsEarned = plus;

/** After a day: the result, then tonight's choice or the end of the week. */
export function dayEnd(run, earned, go) {
  const i = run.scores.length - 1, d = DAYS[i], score = run.scores[i], gap = score - d.target, next = DAYS[i + 1];
  const { phase } = run, full = run.charms.length >= HOLD, total = run.scores.reduce((a, b) => a + b, 0);
  setSky(phase === 'won' ? 0 : 4);
  const head = phase === 'won' ? 'You made it through the week!' : phase === 'lost' ? `${-gap} short of ${d.target}. The week ends here.` : gap ? `Target beaten by ${gap}` : 'Target met exactly';
  app.innerHTML = `<section class="results night ${phase === 'won' ? 'isbest' : ''}">
    <div class="sunbox"><i class="sun" aria-hidden="true"></i><p class="r-mode">${d.name}</p><output class="score final">${score}</output><p class="compare">${head}</p></div>
    ${phase === 'night' ? '' : arc(run)}
    ${plus(earned)}
    ${phase === 'night' ? `<div class="pickbox"><h2>${full ? 'Swap a charm tonight?' : 'Choose a charm'}</h2>
      <div class="offer" role="group" aria-label="Charms on offer">${run.offer.map((id) => `<button data-take="${id}" aria-pressed="false">${icon(id)}<span><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</span></button>`).join('')}</div>
      ${full ? `<div class="drop" hidden><p>Give up which one?</p><div class="offer">${run.charms.map((id) => `<button data-drop="${id}" aria-pressed="false">${icon(id)}<span><b>${CHARM_BY_ID[id].name}</b>${CHARM_BY_ID[id].text}</span></button>`).join('')}</div></div>` : ''}</div>`
      : phase === 'won' ? `<p class="summary">${total} points in seven days. Every week rolls differently, so try it with other charms.</p>`
      : `<p class="summary">${i ? `You got through ${plural(i, 'day')}.` : 'Mondays are hard.'} Next week brings new dice and new charms.</p>`}
    <div class="actions">${phase === 'night' ? `<button class="btn go" data-act="dawn" aria-disabled="true">Pick one to continue</button>${full ? '<button class="btn plain" data-act="keep">Keep what I have</button>' : ''}`
      : `<button class="btn go ready" data-act="again">${phase === 'won' ? 'Play another week' : 'Start a new week'}</button><div class="pair"><button class="btn plain" data-act="charms">All charms</button><button class="btn plain" data-act="home">Return Home</button></div>`}</div>
  </section>`;
  const root = $('.night');
  if (phase === 'won') { sound.best(); [250, 650, 1050].forEach((ms) => setTimeout(() => root.isConnected && burst(root, $('.final', root), 26), ms)); }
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
    if (a === 'dawn') { if (take && (!full || drop)) go('dawn', take, drop); return; }
    if (a) go(a);
  });
  say(`${d.name}: ${score} points. ${head}`);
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
