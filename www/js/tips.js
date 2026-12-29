// What the tutorial says next. Pure: it reads the game as it stands and gives
// advice, never orders, so every legal move is open from the first roll.
import { handCount, savedCount, mustUse, legalSlots, isFilled, slotsNow, finishableNow, pending } from './engine.js';
import { BY_ID } from './objectives.js';

export const LESSONS = 4;
const COUNT = ['no', 'one', 'two', 'three', 'four', 'five'];
const more = (n) => `${COUNT[n]} more ${n === 1 ? 'die' : 'dice'}`;

/** @returns {{n: number, text: string, die?: (d) => boolean, finish?: boolean}} */
export function tip(g) {
  const hand = g.dice.filter((d) => d.loc.at === 'hand'), need = mustUse(g);
  const has = (v) => hand.some((d) => d.v === v);
  const goes = (d, c) => d.loc.at === 'hand' && legalSlots(g, d.id).some((l) => l.uid === c.uid);
  const anywhere = (d) => d.loc.at === 'hand' && legalSlots(g, d.id).length > 0;

  if (g.round === 1) {
    const lucky = g.board.find((c) => c.id === 'lucky'), mountain = g.board.find((c) => c.id === 'mountain');
    const placed = slotsNow(g, lucky).filter(Boolean);
    if (need && !placed.length && has(5) && has(2)) return { n: 1, text: 'Tap a die, then tap a card it fits. The 5 and the 2 would finish Lucky Seven.', die: (d) => d.v === 5 || d.v === 2 };
    if (need && placed.length === 1 && has(7 - placed[0])) return { n: 1, text: `Lucky Seven needs a total of 7. Add the ${7 - placed[0]} to finish it.`, die: (d) => d.v === 7 - placed[0] };
    const three = hand.find((d) => d.v === 3);
    if (need && three && goes(three, mountain)) return { n: 2, text: 'Bigger cards can take a few rounds. The 3 would make a good start on Mountain.', die: (d) => d === three };
    if (need) return { n: 2, text: `Play or discard ${more(need)}. Tap a card to see its rules.`, die: anywhere };
    if (hand.length) {
      const card = g.board.find((c) => hand.some((d) => goes(d, c)));
      return { n: 3, finish: true, text: `Save what’s left for tomorrow, or play it now${card ? ` on a card like ${BY_ID[card.id].name}` : ''}. You choose.` };
    }
    return { n: 3, finish: true, text: savedCount(g) ? 'Saved dice come back next round, with three new ones. Finish the round.' : 'Nothing saved, so you’ll start tomorrow with just three dice. Finish the round.' };
  }

  const p = pending(g);
  if (p.cards.length) {
    const why = p.mult > 1 ? `Scoring twice in a row pays ×${p.mult}.` : `${BY_ID[p.cards[0].id].name} is full.`;
    return { n: 4, finish: !need, text: need ? `${why} Play or discard ${more(need)}, then finish.` : `${why} ${handCount(g) ? 'Play more, or save the rest and finish.' : 'Finish the round to score.'}`, die: need ? anywhere : undefined };
  }
  // The card about to leave comes first, then the richest.
  const card = g.board.filter((c) => !isFilled(g, c) && finishableNow({ dice: hand }, { id: c.id, slots: slotsNow(g, c) }))
    .sort((a, b) => a.left - b.left || BY_ID[b.id].pts - BY_ID[a.id].pts)[0];
  const untouched = hand.length === g.dice.length, kept = g.dice.filter((d) => d.kept).length;
  const open = !untouched ? '' : kept ? `Your saved ${kept === 1 ? 'die' : 'dice'}, plus three new ones. ` : 'You saved none, so it’s three dice today. ';
  if (card) return { n: 4, finish: false, text: `${open}You have the dice to finish ${BY_ID[card.id].name}.`, die: (d) => goes(d, card) };
  if (need) return { n: 4, text: `${open}Play or discard ${more(need)}.`, die: anywhere };
  return { n: 4, finish: true, text: `${open}${hand.length ? 'Play or save what’s left, then finish.' : 'Finish the round.'}` };
}
