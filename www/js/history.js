// Version history, newest first. Shown in Settings; CHANGELOG.md is written from it by `npm run changelog`.
export const HISTORY = [
  { v: '4.0', date: '2026-12-30', name: 'Two ways to play', notes: [
    'The Daily and the Long Year are now one: a short game opens every day, and seven make a week.',
    'Missing a target no longer ends the week. Beat five of the seven to win it.',
    'Everyone gets the same dice on their first try, and you can share each day’s score.',
    'Rush is now a clock you can switch on for Classic, and Classic has a Hint button.',
    'Endless and Practice are gone.'] },
  { v: '3.1', date: '2026-12-29', name: 'A real year', notes: [
    'The Long Year follows the calendar: a new week opens every Monday, with its own cards and targets.',
    'A map of the year keeps your best week totals. Replay any open week with new dice.',
    'The how-to-play guide now covers the Long Year and all 12 charms.',
    'Fixed: Second Thoughts’ buttons could cover slots on the bottom card.'] },
  { v: '3.0', date: '2026-12-29', name: 'The Long Year', notes: [
    'Spring, week 1: seven days with a target to beat, and dice that carry over from night to morning.',
    '12 charms that bend the rules. Six are ready, and six are earned in any mode.'] },
  { v: '2.10', date: '2026-12-29', name: 'Restless dice', notes: [
    'The dice on the home screen jiggle and flip by themselves, and the sun glows.'] },
  { v: '2.9', date: '2026-12-29', name: 'A freer tutorial', notes: [
    'Every move from the real game works in the tutorial, including undo and Waste.',
    'Its advice now follows what you do.'] },
  { v: '2.8', date: '2026-12-29', name: 'Longer Rush', notes: [
    'Rush starts with 120 seconds, up from 90. Relaxed starts with four minutes.',
    'Rush has its own button on the home screen.'] },
  { v: '2.7', date: '2026-12-29', name: 'Rush', notes: [
    'A new mode: score all you can before the sun sets. Finished cards buy more time.',
    'A relaxed clock with twice the time, and its own best score.'] },
  { v: '2.6', date: '2026-12-29', name: 'A new name', notes: [
    'Die Tomorrow is now Dicety. The rules, your scores and your dice are unchanged.'] },
  { v: '2.5', date: '2026-12-28', name: 'Illustrated guide', notes: [
    'A full how-to-play guide with screenshots, linked from How to Play.'] },
  { v: '2.4', date: '2026-12-28', name: 'New icon', notes: [
    'A new app icon: a golden die rising like the sun.',
    'This version history, in Settings.'] },
  { v: '2.3', date: '2026-12-28', name: 'Fairer tutorial', notes: [
    'The tutorial accepts any dice that complete Mountain, not only a 6 and a 4.',
    'Every die that fits is highlighted.'] },
  { v: '2.2', date: '2026-12-28', name: '28 new cards', notes: [
    'The deck grew from 48 cards to 76.',
    'Two cards that want the same total never share a board.',
    'Long card names fit on the narrowest phones.'] },
  { v: '2.1', date: '2026-12-28', name: 'Tap for rules', notes: [
    'Tap any card to see its rule, an example that scores and one that misses.',
    'If a die doesn’t fit, the game says which numbers would.',
    'Cards you can’t finish in time say so.'] },
  { v: '2.0', date: '2026-12-28', name: 'Spend or save', notes: [
    'Play as many dice as you like and save up to two. You used to play exactly three and save two.',
    'You get three new dice every round, so saving none leaves you with just three.',
    'Ten cards have new point values.',
    'Records started fresh. Dice you had unlocked stayed unlocked.'] },
  { v: '1.1', date: '2026-12-28', name: 'Sunny new look', notes: [
    'Bright skies, rolling hills, colour-coded cards and golden saved dice.'] },
  { v: '1.0', date: '2026-12-28', name: 'First version', notes: [
    'Classic, Daily Challenge, Endless and Practice.',
    '48 cards, streak multipliers, statistics, dice to unlock and a tutorial.'] },
];

export const VERSION = HISTORY[0].v;
export const longDate = (iso) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export const changelog = () => `# Version history\n\n${HISTORY.map((r) => `## ${r.v} – ${r.name}\n\n${longDate(r.date)}\n\n${r.notes.map((n) => `- ${n}`).join('\n')}\n`).join('\n')}`;
