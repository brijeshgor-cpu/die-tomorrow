// Two rounds with fixed dice and cards, and a coach who advises but never blocks a legal move.
import { newGame, dieById, mustUse } from './engine.js';
import { tip, LESSONS } from './tips.js';
import { $, el, say } from './ui.js';

export const tutorialGame = () => newGame({
  mode: 'tutorial', seed: 'tutorial',
  script: {
    total: 10,
    rolls: [[5, 2, 3, 6, 6], [2, 4, 5]],
    cards: [['lucky', 3], ['mountain', 2], ['highroad', 3], ['echo', 4], ['tightrope', 4], ['mirror', 3], ['poles', 3], ['waltz', 3]].map(([id, life]) => ({ id, life })),
  },
});

const ROLL = { n: 0, text: 'Every game starts with five dice.', button: 'Roll the dice' };

export class Coach {
  constructor({ onDone, onSkip }) { Object.assign(this, { onDone, onSkip, waiting: true, now: ROLL }); }

  start(view) {
    this.view = view;
    this.box = $('.coach', view.el);
    this.box.hidden = false;
    $('.scorebox', view.el).hidden = true;
    view.layer.classList.add('unrolled');
    this.show();
    view.render();
  }

  button() { return this.now.button; }

  press() {
    if (!this.waiting) return false;
    this.waiting = false;
    this.view.layer.classList.remove('unrolled');
    this.view.roll(this.view.g.dice);
    this.advance();
    this.view.drawFoot();
    return true;
  }

  /** Every real move is open once the dice are rolled. */
  allow() { return !this.waiting; }
  mayFinish() { return !this.waiting && !mustUse(this.view.g); }

  /** Reads the table again after any change to it. */
  advance() {
    const { g } = this.view;
    if (g.round > 2) return this.onDone();
    const before = this.now.text;
    this.now = tip(g);
    if (this.now.text !== before) this.show();
    this.mark();
  }

  show() {
    this.box.innerHTML = `<p>${this.now.text}</p><div class="c-foot"><span class="dots" aria-hidden="true">${Array.from({ length: LESSONS + 1 }, (_, i) => `<i class="${i <= this.now.n ? 'on' : ''}"></i>`).join('')}</span><button class="link">Skip tutorial</button></div>`;
    $('button', this.box).onclick = () => this.onSkip();
    say(this.now.text);
  }

  /** Points at a good next move. */
  mark() {
    const { view } = this;
    for (const [id, node] of view.dice) {
      const d = dieById(view.g, id);
      node.classList.toggle('point', !!d && d.loc.at === 'hand' && view.sel == null && !this.waiting && !!this.now.die?.(d));
    }
    $('.go', view.el).classList.toggle('point', !!this.now.button || (!!this.now.finish && this.mayFinish()));
  }
}
