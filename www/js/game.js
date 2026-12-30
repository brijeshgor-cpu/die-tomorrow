// The gameplay screen. Draws engine state and turns gestures into engine moves.
// The five live dice sit in one overlay layer and glide between anchors, so a die
// is always a single element wherever it is placed.

import * as E from './engine.js';
import { BY_ID } from './objectives.js';
import { face, WORDS } from './dice.js';
import { sound } from './sound.js';
import { prefs, keepGame } from './store.js';
import { chip, charmInfo } from './weekui.js';
import { DAYS } from './week.js';
import { sheet, burst, setSky, $, $$, el, say, wait, still, animate, ICON, wordmark, times, plural, clock } from './ui.js';

const ARROW = {
  '‹': '<svg class="arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 8L8 2M3.6 2H8v4.4"/></svg>',
  '›': '<svg class="arrow" viewBox="0 0 10 10" aria-hidden="true"><path d="M2 2l6 6M3.6 8H8V3.6"/></svg>',
};
const STEP = { '‹': 1, '≤': 1, '+n': 1, '›': -1, '≥': -1, '−n': -1 };

const listed = (a) => (a.length < 2 ? `${a[0]}` : `${a.slice(0, -1).join(', ')} or ${a.at(-1)}`);

/** Slots climb and fall with the rule, so the card draws its own shape. */
function lifts(o) {
  let y = 0;
  const ys = [0, ...o.join.map((j) => (y += STEP[j] ?? 0))];
  const lo = Math.min(...ys), span = Math.max(...ys) - lo;
  return ys.length === o.n && span ? ys.map((v) => (v - lo) / span) : Array(o.n).fill(0.5);
}

/** Card colour says what kind of rule it is. */
const HUES = {
  sum2: 'sun', sum3: 'sun', sum4: 'sun', sum5: 'sun', climb: 'sky', wave: 'sky', pattern: 'plum',
  parity: 'coral', range: 'coral', gap: 'leaf', ratio: 'leaf', equation: 'leaf', set: 'rose',
};

const COUNT = ['no', 'one', 'two', 'three'];

const MESSAGES = {
  locked: 'That die is locked in.',
};

export class GameView {
  /** @param hooks {onPause, onSettings, onOver(events), best, coach} */
  constructor(root, g, hooks) {
    Object.assign(this, { root, g, hooks, coach: null, sel: null, busy: false, drag: null, shown: g.score, rush: g.mode === 'rush' });
    root.innerHTML = `
      <section class="game" aria-label="Game" data-gmode="${g.mode}">
        <header class="bar">
          <button class="icon" data-act="pause" aria-label="Pause">${ICON.pause}</button>
          <div class="where">${this.rush ? '<h1 class="clock" role="timer" aria-label="Time left"></h1>' : wordmark('h1', 'small')}<span class="round"></span></div>
          <button class="icon" data-act="settings" aria-label="Settings">${ICON.settings}</button>
          <div class="progress" aria-hidden="true"><i></i></div>
        </header>
        <div class="scorebox">
          <output class="score" aria-label="Score"></output>
          <p class="under"><span class="best"></span><span class="mult"></span></p>
        </div>
        ${g.charms?.length ? `<div class="charms" role="group" aria-label="Your charms">${g.charms.map(chip).join('')}<div class="turn" hidden role="group" aria-label="Turn this die"><button class="charm" data-turn="-1"></button><button class="charm" data-turn="1"></button></div></div>` : ''}
        <div class="coach" hidden></div>
        <div class="board" role="group" aria-label="Objectives"></div>
        <div class="tray" data-loc="hand" aria-hidden="true">${'<span class="spot"></span>'.repeat(this.spots(g))}</div>
        <div class="lower">
          <div class="tomorrow" role="group" aria-label="Tomorrow. Save up to ${COUNT[E.saveMax(g)]} dice for your next round.">
            <i class="t-stars" aria-hidden="true"></i><i class="t-sun" aria-hidden="true"></i><i class="t-hill" aria-hidden="true"></i><div class="t-text"><strong>TOMORROW</strong><span class="t-sub"></span></div>
            ${Array.from({ length: E.saveMax(g) }, (_, i) => `<button class="keep" data-keep="${i}"></button>`).join('')}
          </div>
          <button class="waste"><span>Waste</span></button>
        </div>
        <div class="layer"></div>
        <footer class="foot">
          <button class="icon ring" data-act="undo" aria-label="Undo">${ICON.undo}</button>
          ${g.mode === 'practice' || g.mode === 'classic' ? `<button class="btn quiet" data-act="hint">Hint</button>` : ''}
          <button class="btn go" data-act="go"></button>
        </footer>
        <p class="toast" role="status"></p>
      </section>`;
    this.el = $('.game', root);
    this.layer = $('.layer', root);
    this.dice = new Map();
    this.cards = new Map();
    this.bind();
    this.render({ snap: true });
    if (this.rush) this.startClock();
    if (hooks.coach) (this.coach = hooks.coach).start(this);
  }

  /** Places in the tray: five, or more when charms bring extra dice. */
  spots(g) { return Math.max(5, E.saveMax(g) + E.NEW, ...g.dice.map((d) => d.spot + 1)); }

  destroy() {
    this.dead = true;
    removeEventListener('keydown', this.onKey);
    document.removeEventListener('visibilitychange', this.onHide);
    this.sizes.disconnect();
    this.root.innerHTML = '';
  }

  // ── Drawing ──────────────────────────────────────────────────────────────

  render({ snap = false, fresh = [] } = {}) {
    const { g } = this;
    this.drawHeader();
    this.drawBoard(fresh);
    this.drawDice(snap);
    this.drawTargets();
    this.drawFoot();
  }

  // ── The clock, in Rush ───────────────────────────────────────────────────

  /** Time passes only while the player can see the board and act on it. */
  startClock() {
    let last = performance.now(), saved = last;
    const step = (now) => {
      if (this.dead) return;
      const open = !!document.querySelector('dialog[open]');
      this.el.classList.toggle('hush', open);
      const ms = Math.min(now - last, 1000);
      last = now;
      if (!open && !this.busy && !document.hidden && now > (this.settled ?? 0)) {
        if (E.tick(this.g, ms)) { this.drawClock(); this.cancelDrag(); this.finish(true); return; }
        this.drawClock();
        if (now - saved > 1000) { saved = now; this.keep(); }
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    // Leaving the app pauses, so nobody comes back to a lost game.
    this.onHide = () => { if (document.hidden) { this.keep(); if (!this.busy && !document.querySelector('dialog[open]')) this.hooks.onPause(); } };
    document.addEventListener('visibilitychange', this.onHide);
  }

  drawClock() {
    const { g } = this, full = E.RUSH.start * 1000 * (g.relaxed ? 2 : 1), left = Math.min(1, g.clock / full), text = clock(g.clock);
    const at = Math.round(left * 400);
    if (at !== this.sunAt) { this.sunAt = at; $('.progress i', this.el).style.width = `${at / 4}%`; }
    const sky = left > 0.75 ? 1 : left > 0.45 ? 2 : left > 0.2 ? 3 : 4;
    if (sky !== this.skyAt) setSky(this.skyAt = sky);
    const node = $('.clock', this.el);
    if (node.textContent === text) return;
    node.textContent = text;
    const s = Math.ceil(g.clock / 1000);
    node.classList.toggle('low', s <= 10);
    if (s <= 10 && s && !this.busy) sound.tick();
    if (s === 30 || s === 10) say(`${s} seconds left.`);
  }

  /** Time won, beside the clock. */
  gain(seconds) {
    const chip = el(`<span class="gain">+${seconds}s</span>`);
    $('.where', this.el).append(chip);
    animate(chip, [{ transform: 'scale(.4)', opacity: 0 }, { transform: 'scale(1.15)', opacity: 1, offset: 0.3 }, { transform: 'none' }], { duration: 380 });
    setTimeout(() => chip.remove(), 1300);
  }

  drawHeader() {
    const { g } = this, left = E.roundsLeft(g), endless = g.mode === 'endless';
    $('.round', this.el).textContent = this.rush ? `Round ${g.round}${g.relaxed ? ', relaxed' : ''}` : g.mode === 'tutorial' ? 'Tutorial'
      : g.week ? `${DAYS[g.week.day - 1].name}, round ${g.round} of ${g.total}` : endless ? `Round ${g.round}, ${left} left` : `Round ${g.round} of ${g.total}`;
    if (this.rush) this.drawClock();
    const done = endless ? g.meter / g.goal : (g.round - 1) / g.total;
    if (!this.rush) $('.progress i', this.el).style.width = `${done * 100}%`;
    // The day passes as the game does. Endless loops through it.
    if (!this.rush) setSky(endless ? Math.floor((g.round - 1) / 2) % 5 : Math.floor(((g.round - 1) / g.total) * 5));
    $('.score', this.el).textContent = this.shown;
    $('.best', this.el).classList.toggle('met', !!g.week && g.score >= g.week.target);
    $('.best', this.el).textContent = g.week ? (g.score >= g.week.target ? `Target ${g.week.target} met` : `Target ${g.week.target}`) : endless ? `${g.goal - g.meter} pts to an extra round`
      : g.hinted ? 'Not recorded' : g.mode === 'practice' ? 'Practice' : this.hooks.best ? `Best ${this.hooks.best}` : 'No best yet';
    const m = E.multiplierFor(g.streak + 1);
    $('.mult', this.el).innerHTML = `<span class="pips" aria-hidden="true">${[1, 2, 3, 4].map((n) => `<i class="${n <= g.streak ? 'on' : ''}"></i>`).join('')}</span><b class="badge">${times(m)}</b> this round`;
    $('.mult', this.el).dataset.heat = Math.min(g.streak, 3);
    $('.t-sub', this.el).textContent = this.final() ? 'No tomorrow left. Play them all!' : `Save up to ${COUNT[E.saveMax(g)]} for ${g.week && left === 1 ? DAYS[g.week.day].name : 'next round'}.`;
  }

  /** True when nothing saved now could ever be used. */
  final() { const { g } = this; return E.roundsLeft(g) === 1 && g.mode !== 'endless' && !(g.week && g.week.day < DAYS.length); }

  drawBoard(fresh) {
    const { g } = this, board = $('.board', this.el);
    const live = new Set(g.board.filter(Boolean).map((c) => c.uid));
    for (const [uid, node] of this.cards) if (!live.has(uid)) { node.remove(); this.cards.delete(uid); }
    g.board.forEach((c, pos) => {
      if (!c) return;
      let node = this.cards.get(c.uid);
      if (!node) {
        node = this.makeCard(c);
        this.cards.set(c.uid, node);
        if (fresh.includes(c.uid)) node.classList.add('enter');
      }
      node.style.order = pos;
      node.classList.toggle('wide', pos === 4);
      if (board.children[pos] !== node) board.insertBefore(node, board.children[pos] ?? null);
      const fog = !!g.week?.fog, now = E.worth(g, fog ? { ...c, left: 9 } : c), pts = $('.pts', node);
      pts.textContent = now;
      pts.classList.toggle('up', now > BY_ID[c.id].pts);
      node.classList.toggle('fog', fog);
      const lost = !fog && (E.outOfReach(g, c) || (c.left === 1 && !E.finishableNow(g, c))), last = !fog && !lost && c.left === 1 && (E.roundsLeft(g) > 1 || g.mode === 'endless');
      node.classList.toggle('urgent', last);
      node.classList.toggle('lost', lost);
      node.classList.toggle('filled', E.isFilled(g, c));
      $('.left', node).textContent = fog ? '? rounds' : lost ? 'Can’t finish' : c.left === 1 ? 'Last round' : `${c.left} rounds`;
      $$('.life i', node).forEach((i, k) => i.classList.toggle('on', k < c.left));
      c.slots.forEach((v, i) => {
        const s = node.slots[i];
        if (v && !s.dataset.locked) { s.dataset.locked = v; s.innerHTML = face(v); s.disabled = true; }
        const now = v || E.dieAt(g, { at: 'slot', uid: c.uid, i })?.v;
        const hint = BY_ID[c.id].hint[i];
        s.setAttribute('aria-label', `${BY_ID[c.id].name}, slot ${i + 1}${hint ? ` (${hint})` : ''}: ${now ? WORDS[now] : 'empty'}`);
      });
    });
  }

  makeCard(c) {
    const o = BY_ID[c.id], lift = lifts(o);
    const slots = o.hint.map((h, i) =>
      `${i && o.join[i - 1] ? `<span class="join" style="--lift:${(lift[i] + lift[i - 1]) / 2}">${ARROW[o.join[i - 1]] ?? o.join[i - 1]}</span>` : ''}<button class="slot" data-i="${i}" style="--lift:${lift[i]}" tabindex="-1"><span class="hint l${h.length}">${h}</span></button>`).join('');
    const node = el(`<article class="card n${o.n}" data-hue="${HUES[o.fam]}" data-uid="${c.uid}" aria-label="${o.name}. ${o.rule}. ${o.pts} points.">
      <div class="c-top"><h2><button class="name" aria-label="${o.name}: show rules">${o.name}</button></h2><span class="pts">${o.pts}</span></div>
      <p class="rule">${o.rule}</p>
      <div class="slots">${slots}${o.end ? `<span class="join end" style="--lift:.5">${o.end}</span>` : ''}</div>
      <div class="life"><span class="track" aria-hidden="true">${'<i></i>'.repeat(c.life)}</span><span class="left"></span></div>
    </article>`);
    node.slots = $$('.slot', node);
    return node;
  }

  /** Where a die rests: centre and size, relative to the game element. */
  anchor(die, loc = die.loc) {
    let node, dx = 0, dy = 0, size = null;
    if (loc.at === 'hand') node = $$('.spot', this.el)[die.spot];
    else if (loc.at === 'save') node = $(`[data-keep="${loc.i}"]`, this.el);
    else if (loc.at === 'slot') node = this.cards.get(loc.uid).slots[loc.i];
    else {
      node = $('.waste', this.el);
      const mates = this.g.dice.filter((d) => d.loc.at === 'waste' && d !== die);
      const k = die.loc.at === 'waste' ? this.g.dice.filter((d) => d.loc.at === 'waste').indexOf(die) : mates.length;
      const two = mates.length >= 3;                    // four or five discards sit in two rows
      size = Math.min(two ? 19 : 26, node.clientWidth / 3.3);
      dx = ((k % 3) - 1) * (size + 2);
      dy = 9 + (two ? (k < 3 ? -0.5 : 0.5) * (size + 2) : 0);
    }
    // Layout offsets, not screen boxes: cards may be mid-animation when this runs.
    let x = node.offsetWidth / 2 + dx, y = node.offsetHeight / 2 + dy;
    if (loc.at === 'slot') {
      const amp = parseFloat(getComputedStyle(this.el).getPropertyValue('--amp'));
      y += (0.5 - parseFloat(node.style.getPropertyValue('--lift'))) * amp;
    }
    for (let n = node; n && n !== this.el; n = n.offsetParent) { x += n.offsetLeft; y += n.offsetTop; }
    return { x, y, size: size ?? node.offsetWidth };
  }

  setPos(node, { x, y, size }, extra = 1) {
    const base = this.base;
    node.style.transform = `translate(${x - base / 2}px, ${y - base / 2}px) scale(${(size / base) * extra})`;
  }

  drawDice(snap) {
    const { g } = this;
    const tray = $('.tray', this.el), want = this.spots(g);
    if (tray.children.length !== want) { tray.innerHTML = '<span class="spot"></span>'.repeat(want); this.base = 0; }
    tray.dataset.n = want;
    this.base = $('.spot', this.el).getBoundingClientRect().width;
    this.layer.style.setProperty('--base', `${this.base}px`);
    // Spaces left empty because fewer than two dice were saved.
    $$('.spot', this.el).forEach((n, i) => n.classList.toggle('gap', !g.dice.some((d) => d.spot === i)));
    const live = new Set(g.dice.map((d) => d.id));
    for (const [id, node] of this.dice) if (!live.has(id)) { node.remove(); this.dice.delete(id); }
    g.dice.forEach((d) => {
      let node = this.dice.get(d.id);
      const isNew = !node;
      if (isNew) {
        node = el(`<button class="die" data-die="${d.id}"><span class="body">${face(d.v)}</span></button>`);
        this.dice.set(d.id, node);
        node.v = d.v;
        this.layer.append(node);
      }
      if (node.v !== d.v) { node.v = d.v; $('.body', node).innerHTML = face(d.v); }
      if (this.drag?.id === d.id && this.drag.on) return;
      if (isNew || snap) node.classList.add('snap');
      this.setPos(node, this.anchor(d));
      if (isNew || snap) { node.offsetWidth; node.classList.remove('snap'); }
      node.dataset.at = d.loc.at;
      node.classList.toggle('sel', this.sel === d.id);
      const where = d.loc.at === 'slot' ? `in ${BY_ID[E.cardByUid(g, d.loc.uid).id].name}` : { hand: d.kept ? 'saved from last round' : 'ready to use', save: 'saved for tomorrow', waste: 'in waste' }[d.loc.at];
      node.setAttribute('aria-label', `Die showing ${WORDS[d.v]}, ${where}`);
      node.setAttribute('aria-pressed', this.sel === d.id);
      node.classList.toggle('kept', d.kept);
      node.style.setProperty('--n', g.dice.indexOf(d));
    });
  }

  allowed(dieId, loc) {
    return !E.refusal(this.g, dieId, loc) && (!this.coach || this.coach.allow(E.dieById(this.g, dieId), loc));
  }

  drawTargets() {
    const on = this.sel != null && !this.busy;
    for (const [uid, node] of this.cards) {
      let any = false;
      node.slots.forEach((s, i) => {
        const here = on && E.dieById(this.g, this.sel)?.loc;
        const can = on && !(here.uid === uid && here.i === i) && this.allowed(this.sel, { at: 'slot', uid, i });
        s.classList.toggle('can', can);
        s.tabIndex = can ? 0 : -1;
        any ||= can;
      });
      node.classList.toggle('dim', on && !any);
    }
    $$('.keep', this.el).forEach((k, i) => {
      const d = E.dieAt(this.g, { at: 'save', i });
      k.classList.toggle('can', on && !d && this.allowed(this.sel, { at: 'save', i }));
      k.setAttribute('aria-label', `Tomorrow space ${i + 1}: ${d ? WORDS[d.v] : 'empty'}`);
    });
    $('.tomorrow', this.el).dataset.n = Math.min(2, E.savedCount(this.g));
    this.drawTurn();
    const w = $('.waste', this.el);
    w.classList.toggle('can', on && this.allowed(this.sel, { at: 'waste' }));
    const n = this.g.dice.filter((d) => d.loc.at === 'waste').length;
    w.classList.toggle('has', n > 0);
    w.setAttribute('aria-label', `Waste. Discards a die for no points. ${plural(n, 'die', 'dice')} here.`);
    this.coach?.mark();
  }

  /** Second Thoughts: while a saved die is picked up, the charm row offers to turn it. */
  drawTurn() {
    const box = $('.turn', this.el);
    if (!box) return;
    const id = this.sel, d = id != null && !this.busy ? E.dieById(this.g, id) : null;
    const can = d ? [-1, 1].map((by) => E.canTurn(this.g, id, by)) : [];
    box.hidden = !can.some(Boolean);
    if (box.hidden) return;
    $$('button', box).forEach((b, i) => {
      const v = d.v + (i ? 1 : -1);
      b.hidden = !can[i];
      if (can[i]) b.innerHTML = `Turn to <i data-set="gold">${face(v)}</i>`;
      b.setAttribute('aria-label', `Turn to ${WORDS[v]}`);
    });
  }

  turn(by) {
    if (this.sel == null || !E.turn(this.g, this.sel, by)) return;
    sound.place();
    this.keep();
    this.render();
    say(`Turned to ${WORDS[E.dieById(this.g, this.sel).v]}.`);
  }

  drawFoot() {
    const { g } = this, go = $('.go', this.el), ready = this.ready();
    const need = E.mustUse(g), hand = E.handCount(g), last = this.final(), p = E.pending(g);
    const label = this.coach?.button?.() ?? (ready
      ? `<span>${hand && !last ? `Finish, save ${hand}` : 'Finish round'}</span>${p.points ? `<span class="plus">+${p.points}</span>` : ''}`
      : need ? `Use ${need} more` : `Save or use ${hand} more`);
    if (go.innerHTML !== label) go.innerHTML = label;
    const on = this.coach?.button?.() ? true : ready;
    go.classList.toggle('ready', on);
    go.setAttribute('aria-disabled', !on);
    $('[data-act=undo]', this.el).disabled = !g.undo.length || this.busy;
  }

  /** Dice still in hand save themselves on finishing, unless the player turned that off. */
  ready() {
    if (this.coach) return this.coach.mayFinish();
    return E.canConfirm(this.g) || (prefs.autosave && !this.g.over && !E.mustUse(this.g));
  }

  toast(text) {
    const t = $('.toast', this.el);
    t.textContent = text;
    t.classList.add('show');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => t.classList.remove('show'), 1800 + text.length * 35);
  }

  // ── Input ────────────────────────────────────────────────────────────────

  bind() {
    const root = this.el;
    root.addEventListener('click', (e) => this.click(e));
    this.layer.addEventListener('pointerdown', (e) => this.down(e));
    this.layer.addEventListener('pointermove', (e) => this.moveDrag(e));
    this.layer.addEventListener('pointerup', (e) => this.up(e));
    this.layer.addEventListener('pointercancel', () => this.cancelDrag());
    this.layer.addEventListener('contextmenu', (e) => e.preventDefault());
    this.onKey = (e) => this.key(e);
    addEventListener('keydown', this.onKey);
    this.sizes = new ResizeObserver(() => { if (!this.busy) this.drawDice(true); });
    this.sizes.observe(root);
    for (const part of ['.board', '.scorebox', '.coach', '.lower']) this.sizes.observe($(part, root));
    document.fonts?.ready.then(() => !this.dead && !this.busy && this.drawDice(true));
  }

  click(e) {
    const act = e.target.closest('[data-act]')?.dataset.act;
    if (act === 'pause') return this.hooks.onPause();
    if (act === 'settings') return this.hooks.onSettings();
    if (this.busy) return;
    if (act === 'undo') return this.undo();
    if (act === 'hint') return this.hint();
    if (act === 'go') return this.go();
    const turn = e.target.closest('[data-turn]'), charm = e.target.closest('[data-charm]');
    if (turn) return this.turn(Number(turn.dataset.turn));
    if (charm) return charmInfo(charm.dataset.charm);
    const die = e.target.closest('.die');
    if (die) { if (e.detail === 0) this.tapDie(Number(die.dataset.die), true); return; }  // keyboard; pointers use up()

    const about = e.target.closest('.card');
    if (about && (this.sel == null || (e.detail === 0 && e.target.closest('.name')))) return this.explain(Number(about.dataset.uid));
    if (this.sel == null) return;
    const viaKey = e.detail === 0;
    const slot = e.target.closest('.slot'), card = e.target.closest('.card');
    if (card) return this.dropOnCard(Number(card.dataset.uid), slot ? Number(slot.dataset.i) : null, viaKey);
    const keep = e.target.closest('.keep');
    if (keep || e.target.closest('.tomorrow')) return this.dropOnSave(keep ? Number(keep.dataset.keep) : null, viaKey);
    if (e.target.closest('.waste')) return this.place(this.sel, { at: 'waste' }, viaKey);
    if (e.target.closest('.tray')) return this.place(this.sel, { at: 'hand' }, viaKey);
    this.select(null);
  }

  /** Opens the rules for a card, with what they mean for the dice on the table. */
  explain(uid) {
    const { g } = this, c = E.cardByUid(g, uid), hand = g.dice.filter((d) => d.loc.at === 'hand' || d.loc.at === 'save');
    const slots = (d) => c.slots.some((_, i) => !E.refusal(g, d.id, { at: 'slot', uid, i }));
    const fit = [...new Set(hand.filter(slots).map((d) => d.v))].sort();
    const lost = this.cards.get(uid).classList.contains('lost');
    const grown = E.worth(g, c) !== BY_ID[c.id].pts ? ` Worth ${E.worth(g, c)} right now.` : '';
    const status = E.isFilled(g, c) ? 'All filled. It scores when you finish the round.'
      : g.week?.fog ? 'Fog hides how long it will stay.'
      : lost ? 'There aren’t enough suitable dice left to finish this one in time.'
      : c.left === 1 ? 'This is its last round.' : `It stays for ${c.left} more rounds, including this one.`;
    // The clock is stopped while this is open, so Rush does not work out the move for you.
    const fits = this.rush || E.isFilled(g, c) || !hand.length ? '' : fit.length ? `From your dice, ${listed(fit).replace(' or ', ' and ')} would fit.` : 'None of your dice fit right now.';
    this.hooks.onInfo?.(c.id, { hue: HUES[BY_ID[c.id].fam], status: status + grown, fits });
  }

  /** Says which faces a slot wants, so a refusal teaches the rule. */
  whyNot(id, loc) {
    const c = E.cardByUid(this.g, loc.uid), name = BY_ID[c.id].name;
    const i = loc.i >= 0 && !c.slots[loc.i] && !E.dieAt(this.g, loc) ? loc.i : c.slots.findIndex((v, k) => !v && !E.dieAt(this.g, { at: 'slot', uid: c.uid, i: k }));
    if (i < 0) return `${name} is already full.`;
    return `${name} needs a ${listed(E.accepts(this.g, c, i, [id]))} there.`;
  }

  dropOnCard(uid, i, viaKey) {
    const slots = E.legalSlots(this.g, this.sel).filter((l) => l.uid === uid && this.allowed(this.sel, l));
    const exact = i != null && slots.find((l) => l.i === i);
    const free = slots.find((l) => !E.dieAt(this.g, l));
    this.place(this.sel, exact || free || slots[0] || { at: 'slot', uid, i: i ?? E.cardByUid(this.g, uid).slots.indexOf(0) }, viaKey);
  }

  dropOnSave(i, viaKey) {
    const free = [0, 1, 2].slice(0, E.saveMax(this.g)).find((n) => !E.dieAt(this.g, { at: 'save', i: n }));
    const to = i != null ? i : free;
    if (to == null) return this.toast('Tomorrow is full. Tap a saved die to swap it.');
    this.place(this.sel, { at: 'save', i: to }, viaKey);
  }

  tapDie(id, viaKey = false) {
    const d = E.dieById(this.g, id);
    if (!d || this.busy) return;
    if (this.sel === id) {
      if (d.loc.at !== 'hand') return this.place(id, { at: 'hand' }, viaKey);
      return this.select(null);
    }
    // With a die in hand, tapping a placed die swaps them where that is legal.
    if (this.sel != null && (d.loc.at === 'slot' || d.loc.at === 'save') && this.allowed(this.sel, d.loc)) return this.place(this.sel, { ...d.loc }, viaKey);
    // Dice already in Waste should not block the space they sit on.
    if (this.sel != null && d.loc.at === 'waste' && E.dieById(this.g, this.sel).loc.at !== 'waste') return this.place(this.sel, { at: 'waste' }, viaKey);
    this.select(id);
    sound.lift();
    if (viaKey) $('.slot.can, .keep.can', this.el)?.focus();
  }

  select(id) {
    this.sel = id;
    this.drawDice();
    this.drawTargets();
    if (id != null) {
      const n = E.legalSlots(this.g, id).length;
      say(`${WORDS[E.dieById(this.g, id).v]} selected. ${plural(n, 'slot')} available.`);
    }
  }

  /** The only path from a gesture to the engine. */
  place(id, loc, viaKey = false) {
    const why = E.refusal(this.g, id, loc);
    if (why || (this.coach && !this.coach.allow(E.dieById(this.g, id), loc))) {
      sound.no();
      if (loc.at === 'slot') this.shake(this.cards.get(loc.uid));
      this.toast(why ? (loc.at === 'slot' && why === 'no-fit' ? this.whyNot(id, loc) : MESSAGES[why]) ?? 'That die can’t go there.' : 'Roll the dice first.');
      this.sel = null;
      this.render();
      return false;
    }
    E.move(this.g, id, loc);
    this.sel = null;
    sound.place();
    this.keep();
    this.render();
    const card = loc.at === 'slot' && E.cardByUid(this.g, loc.uid);
    if (card && E.isFilled(this.g, card)) say(`${BY_ID[card.id].name} complete when you finish the round.`);
    if (viaKey) (this.g.dice.map((d) => d.loc.at === 'hand' && this.dice.get(d.id)).find(Boolean) || $('.go', this.el)).focus();
    this.coach?.advance();
    return true;
  }

  shake(node) {
    animate(node, [{ translate: '0' }, { translate: '-4px' }, { translate: '4px' }, { translate: '-2px' }, { translate: '0' }], { duration: 240 });
  }

  undo() {
    if (!E.undo(this.g)) return;
    this.sel = null;
    sound.lift();
    this.keep();
    this.render();
    this.coach?.advance();
  }

  keep() { if (this.g.mode !== 'tutorial') keepGame(this.g); }

  async hint() {
    const { choose } = await import('./planner.js');
    if (this.busy || this.dead) return;
    if (this.g.mode === 'classic' && !this.g.hinted) {
      const yes = await sheet({ title: 'Use hints this game?', body: '<p>You can ask as often as you like, but this game won’t count towards your best or your statistics.</p>', actions: [{ label: 'Play without', value: '', kind: 'go ready' }, { label: 'Use hints', value: 'yes', kind: 'plain' }] });
      if (!yes || this.busy || this.dead) return;
      this.g.hinted = true;
      this.keep();
      this.drawHeader();
    }
    const p = choose(this.g, 'planner'), by = new Map();
    for (const m of p.moves) by.set(m.uid, [...(by.get(m.uid) ?? []), m]);
    const parts = [...by].map(([uid, ms]) => `${ms.sort((a, b) => a.i - b.i).map((m) => m.die.v).join(', ')} in ${BY_ID[E.cardByUid(this.g, uid).id].name}`);
    if (p.waste.length) parts.push(`${p.waste.map((d) => d.v).join(', ')} in Waste`);
    this.toast(`${parts.length ? `Try ${parts.join('; ')}. ` : ''}${p.save.length && E.roundsLeft(this.g) > 1 ? `Save ${p.save.map((d) => d.v).join(' and ')}` : 'Save nothing'}.`);
  }

  // Drag: the die follows the pointer and is pulled into the nearest legal place.
  down(e) {
    const node = e.target.closest('.die');
    if (!node || this.busy || this.drag || (e.pointerType === 'mouse' && e.button)) return;
    this.drag = { id: Number(node.dataset.die), node, x: e.clientX, y: e.clientY, on: false, pointer: e.pointerId, touch: e.pointerType === 'touch' };
    try { node.setPointerCapture(e.pointerId); } catch { /* synthetic events */ }
  }

  moveDrag(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    if (!d.on) {
      if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 7) return;
      d.on = true;
      this.sel = d.id;
      d.node.classList.add('drag');
      this.drawTargets();
      sound.lift();
      d.spots = this.dropSpots(d.id);
    }
    const o = this.el.getBoundingClientRect();
    const x = e.clientX - o.left, y = e.clientY - o.top - (d.touch ? 26 : 0);
    let best = null, reach = 46;
    for (const s of d.spots) {
      const dist = Math.hypot(s.x - x, s.y - y);
      if (dist < reach) { reach = dist; best = s; }
    }
    // Anywhere over a card counts as its nearest open slot.
    if (!best) {
      const card = d.spots.filter((s) => s.box && x > s.box.l && x < s.box.r && y > s.box.t && y < s.box.b);
      card.sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
      best = card[0] ?? null;
    }
    if (d.target !== best) {
      d.target?.node?.classList.remove('hover');
      best?.node?.classList.add('hover');
      d.target = best;
    }
    d.node.classList.toggle('magnet', !!best);
    this.setPos(d.node, best ?? { x, y, size: this.base }, best ? 1.06 : 1.1);
  }

  dropSpots(id) {
    const die = E.dieById(this.g, id), o = this.el.getBoundingClientRect();
    const boxOf = (n) => { const r = n.getBoundingClientRect(); return { l: r.left - o.left, r: r.right - o.left, t: r.top - o.top, b: r.bottom - o.top }; };
    const locs = [
      ...E.legalSlots(this.g, id),
      { at: 'save', i: 0 }, { at: 'save', i: 1 }, { at: 'waste' }, { at: 'hand' },
    ].filter((l) => this.allowed(id, l));
    return locs.map((loc) => {
      const node = loc.at === 'slot' ? this.cards.get(loc.uid).slots[loc.i] : loc.at === 'save' ? $(`[data-keep="${loc.i}"]`, this.el) : loc.at === 'waste' ? $('.waste', this.el) : null;
      const box = loc.at === 'slot' ? boxOf(this.cards.get(loc.uid)) : loc.at === 'save' ? boxOf($('.tomorrow', this.el)) : loc.at === 'waste' ? boxOf(node) : null;
      return { loc, node, box, ...this.anchor(die, loc) };
    });
  }

  up(e) {
    const d = this.drag;
    if (!d || e.pointerId !== d.pointer) return;
    this.drag = null;
    d.node.classList.remove('drag', 'magnet');
    d.target?.node?.classList.remove('hover');
    if (!d.on) return this.tapDie(d.id);
    this.sel = null;
    if (d.target) this.place(d.id, d.target.loc);
    else {
      // Released over something illegal: say why. Over nothing: glide home.
      const card = document.elementsFromPoint(e.clientX, e.clientY).map((n) => n.closest?.('.card')).find(Boolean);
      if (card) {
        const c = E.cardByUid(this.g, Number(card.dataset.uid));
        const i = c.slots.findIndex((v, k) => !v && !E.dieAt(this.g, { at: 'slot', uid: c.uid, i: k }));
        if (i >= 0) return this.place(d.id, { at: 'slot', uid: c.uid, i });
      }
      this.render();
    }
  }

  cancelDrag() {
    const d = this.drag;
    if (!d) return;
    this.drag = null;
    d.node.classList.remove('drag', 'magnet');
    d.target?.node?.classList.remove('hover');
    this.sel = null;
    this.render();
  }

  key(e) {
    if (document.querySelector('dialog[open]') || e.altKey || this.busy) return;
    const k = e.key.toLowerCase();
    if ((e.ctrlKey || e.metaKey) && k === 'z') { e.preventDefault(); this.undo(); return; }
    if (e.ctrlKey || e.metaKey) return;
    if (k >= '1' && k <= '7') { const d = this.g.dice.find((x) => x.spot === k - 1); if (d) { this.tapDie(d.id, true); } }
    else if (k === 'escape') { e.preventDefault(); if (this.sel != null) this.select(null); else this.hooks.onPause(); }
    else if (k === 't' && this.sel != null) this.dropOnSave(null, true);
    else if (k === 'w' && this.sel != null) this.place(this.sel, { at: 'waste' }, true);
    else if (k === 'u') this.undo();
    else if (k === 'f') this.go();
    else if (k === '-' || k === '+' || k === '=') this.turn(k === '-' ? -1 : 1);
    else if (k.startsWith('arrow')) {
      const list = this.sel != null ? $$('.slot.can, .keep.can, .waste.can', this.el) : $$('.die', this.el);
      if (!list.length) return;
      e.preventDefault();
      const at = list.indexOf(document.activeElement), by = k === 'arrowright' || k === 'arrowdown' ? 1 : -1;
      list[(at + by + list.length) % list.length].focus();
    }
  }

  // ── Finishing a round ────────────────────────────────────────────────────

  go() {
    if (this.busy) return;
    if (this.coach?.press?.()) return;
    if (!this.ready()) {
      const need = E.mustUse(this.g), hand = E.handCount(this.g);
      this.toast(need ? `Tomorrow holds ${COUNT[E.saveMax(this.g)]}. Play or discard ${plural(need, 'more die', 'more dice')}.` : `Save, play or discard ${plural(hand, 'more die', 'more dice')}.`);
      return;
    }
    if (this.coach && !this.coach.mayFinish()) return;
    this.finish();
  }

  /** @param sunset true when Rush ran out of time mid-round */
  async finish(sunset = false) {
    const { g } = this;
    this.busy = true;
    this.sel = null;
    this.drawTargets();
    if (!sunset && E.saveRest(g)) this.drawDice();
    const used = g.dice.filter(E.isUsed).map((d) => ({ id: d.id, v: d.v, loc: { ...d.loc } }));
    const ev = sunset ? E.timeUp(g) : E.confirm(g);
    // State is saved before anything moves: closing the app now loses nothing.
    this.keep();
    this.hooks.onRound?.(ev);

    if (sunset) { sound.sunset(); this.toast('Sunset! Time’s up.'); say('Time’s up.'); }

    // Used dice settle into the cards as printed faces.
    for (const d of used) {
      const node = this.dice.get(d.id);
      if (d.loc.at === 'slot') {
        const s = this.cards.get(d.loc.uid).slots[d.loc.i];
        s.dataset.locked = d.v; s.innerHTML = face(d.v); s.disabled = true;
        node.remove();
      } else {
        const a = animate(node, [{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: 'forwards' });
        a ? (a.onfinish = () => node.remove()) : node.remove();
      }
      this.dice.delete(d.id);
    }
    $('.waste', this.el).classList.remove('has');

    for (const s of ev.scored) {
      const node = this.cards.get(s.uid);
      node.classList.remove('filled', 'urgent');
      node.classList.add('done');
      burst(this.el, node, 12 + s.pts / 5);
      this.fly(node, `+${Math.round(s.pts * ev.mult)}`);
    }
    for (const x of ev.expired) this.cards.get(x.uid)?.classList.add('gone');

    if (ev.scored.length) {
      sound.score(g.streak);
      if (ev.time) { this.gain(ev.time); this.drawClock(); }
      say(`Scored ${ev.points}. ${ev.scored.map((s) => BY_ID[s.id].name).join(' and ')} complete.`);
      await wait(320);
      this.countTo(g.score);
      this.bump(ev);
      if (ev.scored.length > 1 && !sunset) this.toast(ev.scored.length === 2 ? 'Two at once!' : 'Three at once!');
      await wait(380);
    } else {
      this.shown = g.score;
      await wait(ev.expired.length ? 340 : 160);
    }
    if (this.dead) return;
    if (ev.net) this.toast('Safety Net caught your multiplier.');
    if (ev.extra) this.toast(`${plural(ev.extra, 'extra round')} earned.`);
    if (ev.over) {
      await wait(sunset ? 1100 : 450);
      if (!this.dead) this.hooks.onOver(ev);
      return;
    }
    const rolled = g.dice.filter((d) => !d.kept);
    this.busy = false;
    this.render({ fresh: ev.added });
    this.roll(rolled);
    if (this.rush && E.pace(g) > 1 && (g.round - 1) % E.RUSH.every === 0) this.toast('The sun is sinking faster!');
    say(`Round ${g.round}. New dice: ${rolled.map((d) => WORDS[d.v]).join(', ')}. Saved: ${g.dice.filter((d) => d.kept).map((d) => WORDS[d.v]).join(', ') || 'none'}.`);
    this.coach?.advance();
  }

  roll(dice) {
    sound.roll(dice.length);
    if (!still()) this.settled = performance.now() + 550 + dice.length * 55;     // Rush waits for the dice to land
    if (still()) return;
    dice.forEach((d, n) => {
      const node = this.dice.get(d.id), body = $('.body', node), delay = n * 55, turn = n % 2 ? 1 : -1;
      body.animate([
        { transform: `translate(${turn * 30}px, 130px) rotate(${turn * 260}deg) scale(.7)`, opacity: 0 },
        { opacity: 1, offset: 0.25 },
        { transform: `translate(0, -14px) rotate(${turn * -14}deg) scale(1.05)`, offset: 0.72 },
        { transform: 'none' },
      ], { duration: 520, delay, easing: 'cubic-bezier(.2,.7,.3,1)', fill: 'backwards' });
      // Faces tumble for show only; the value was decided by the engine.
      let v = d.v;
      const spin = setInterval(() => { v = (v % 6) + 1; body.innerHTML = face(v); }, 70);
      setTimeout(() => { clearInterval(spin); body.innerHTML = face(d.v); }, 330 + delay);
    });
  }

  fly(card, text) {
    if (still()) return;
    const o = this.el.getBoundingClientRect(), a = card.getBoundingClientRect(), b = $('.score', this.el).getBoundingClientRect();
    const chip = el(`<span class="fly" aria-hidden="true">${text}</span>`);
    this.el.append(chip);
    const x = a.left - o.left + a.width / 2, y = a.top - o.top + a.height / 2;
    const tx = b.left - o.left + b.width / 2, ty = b.top - o.top + b.height / 2;
    chip.animate([
      { transform: `translate(${x}px,${y}px) translate(-50%,-50%) scale(.6)`, opacity: 0 },
      { transform: `translate(${x}px,${y - 12}px) translate(-50%,-50%) scale(1.15)`, opacity: 1, offset: 0.35 },
      { transform: `translate(${tx}px,${ty}px) translate(-50%,-50%) scale(.7)`, opacity: 0 },
    ], { duration: 620, easing: 'cubic-bezier(.4,0,.2,1)' }).onfinish = () => chip.remove();
  }

  countTo(to) {
    const from = this.shown, t0 = performance.now(), out = $('.score', this.el), ms = still() ? 1 : 480;
    this.shown = to;
    const tick = (t) => {
      const p = Math.min(1, Math.max(0, (t - t0) / ms));
      out.textContent = Math.round(from + (to - from) * (1 - (1 - p) ** 3));
      if (p < 1 && !this.dead) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  bump() {
    animate($('.score', this.el), [{ transform: 'scale(1)' }, { transform: 'scale(1.18) rotate(-2deg)' }, { transform: 'scale(.97) rotate(1deg)' }, { transform: 'scale(1)' }], { duration: 460 });
    const pips = $$('.mult .pips i', this.el), i = Math.min(this.g.streak, 4) - 1;
    pips[i]?.classList.add('on');
    if (pips[i]) animate(pips[i], [{ transform: 'scale(1)' }, { transform: 'scale(2)' }, { transform: 'scale(1)' }], { duration: 420 });
  }
}
