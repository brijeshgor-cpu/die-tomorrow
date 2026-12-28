// A two-round scripted game. Each step allows only the action it teaches.
import { newGame, dieById, savedCount, handCount, mustUse, legalSlots, isFilled } from './engine.js';
import { $, el, say } from './ui.js';

export const tutorialGame = () => newGame({
  mode: 'tutorial', seed: 'tutorial',
  script: {
    total: 10,
    rolls: [[5, 2, 3, 6, 6], [2, 4, 5]],
    cards: [['lucky', 3], ['mountain', 2], ['highroad', 3], ['echo', 4], ['tightrope', 4], ['mirror', 3], ['poles', 3], ['waltz', 3]].map(([id, life]) => ({ id, life })),
  },
});

export class Coach {
  constructor({ onDone, onSkip }) { Object.assign(this, { onDone, onSkip, n: 0, waiting: true }); }

  start(view) {
    this.view = view;
    this.box = $('.coach', view.el);
    this.box.hidden = false;
    $('.scorebox', view.el).hidden = true;
    view.layer.classList.add('unrolled');
    this.show();
    view.render();
  }

  card(id) { return this.view.g.board.find((c) => c.id === id); }
  at(v, id) { const c = this.card(id); return !!c && this.view.g.dice.some((d) => d.v === v && d.loc.uid === c.uid); }

  get steps() {
    const g = this.view.g;
    const into = (v, id, i) => ({
      die: (d) => d.v === v && d.loc.at === 'hand',
      ok: (d, l) => d.v === v && l.at === 'slot' && l.uid === this.card(id)?.uid && (i == null || l.i === i),
      done: () => this.at(v, id),
    });
    return this._steps ??= [
      { text: 'Every game starts with five dice.', button: 'Roll the dice', done: () => !this.waiting },
      { text: 'Tap the 5, then tap Lucky Seven. You can drag it too.', ...into(5, 'lucky') },
      { text: 'Lucky Seven needs a total of 7. Add the 2.', ...into(2, 'lucky') },
      { text: 'Bigger cards can take more than one round. Put the 3 in Mountain’s first slot.', ...into(3, 'mountain', 0) },
      { text: 'A 6 will be a perfect peak, once you have something lower to follow it. Save both sixes for tomorrow.', die: (d) => d.loc.at === 'hand', ok: (d, l) => l.at === 'save' && !g.dice.some((x) => x.loc.at === 'save' && x.loc.i === l.i), done: () => savedCount(g) === 2 },
      { text: 'Finish the round to score.', finish: true, done: () => g.round === 2 },
      // Any dice that finish Mountain are right here, not only the saved 6.
      { text: 'Your saved dice, plus three new ones. Finish Mountain: go higher, then lower.',
        die: (d) => d.loc.at === 'hand' && legalSlots(g, d.id).some((l) => l.uid === this.card('mountain')?.uid),
        ok: (d, l) => l.at === 'slot' && l.uid === this.card('mountain')?.uid,
        done: () => isFilled(g, this.card('mountain')) },
      { text: 'Play as many more as you like. Each one you don’t save is one fewer die tomorrow.', free: true, finish: true, die: (d) => d.loc.at === 'hand', done: () => g.round === 3 },
    ];
  }

  get step() { return this.steps[this.n]; }
  button() { return this.step?.button; }

  press() {
    if (!this.step?.button) return false;
    this.waiting = false;
    this.view.layer.classList.remove('unrolled');
    this.view.roll(this.view.g.dice);
    this.advance();
    return true;
  }

  allow(die, loc) {
    const s = this.step;
    if (!s || this.waiting) return false;
    if (s.free) {
      const m = this.card('mountain');
      return !(die.loc.at === 'slot' && die.loc.uid === m?.uid) && !(loc.at === 'slot' && loc.uid === m?.uid);
    }
    return s.ok?.(die, loc) ?? false;
  }

  mayFinish() { return !!this.step?.finish && !mustUse(this.view.g); }

  advance() {
    const before = this.n;
    while (this.step?.done()) this.n++;
    if (this.n === before) return this.mark();
    if (!this.step) return this.onDone();
    this.show();
    this.view.drawFoot();
    this.view.drawTargets();
  }

  show() {
    this.box.innerHTML = `<p>${this.step.text}</p><div class="c-foot"><span class="dots" aria-hidden="true">${this.steps.map((_, i) => `<i class="${i <= this.n ? 'on' : ''}"></i>`).join('')}</span><button class="link">Skip tutorial</button></div>`;
    $('button', this.box).onclick = () => this.onSkip();
    say(this.step.text);
  }

  /** Points at what to touch next. */
  mark() {
    const { view } = this, s = this.step;
    for (const [id, node] of view.dice) {
      const d = dieById(view.g, id);
      node.classList.toggle('point', !!d && view.sel == null && !this.waiting && !!s?.die?.(d) && handCount(view.g) > 0);
    }
    $('.go', view.el).classList.toggle('point', !!s?.button || !!(s?.finish && !mustUse(view.g)));
  }
}
