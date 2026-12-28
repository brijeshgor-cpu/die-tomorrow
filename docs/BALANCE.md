# Balance report

Rules: five dice in round one; play or discard any number and save up to two; three new dice every round.

10,000 Classic games per strategy, every strategy on the same seeds. Full output: `classic.txt`. Endless (`endless.txt`) uses 1,500 games per strategy.

| Strategy | Mean | SD | Median | Max | Objectives done | Completion | Discards | Planner beats it |
|---|---|---|---|---|---|---|---|---|
| Random placement | 56 | 41 | 50 | 268 | 1.7 | 10.4% | 1.8% | 100.0% |
| Deadline first | 189 | 56 | 183 | 501 | 5.6 | 31.7% | 0.1% | 99.8% |
| Immediate scoring | 258 | 68 | 253 | 598 | 6.8 | 35.9% | 0.1% | 99.1% |
| High-value first | 299 | 72 | 300 | 595 | 5.7 | 31.2% | 0.2% | 97.3% |
| Streak first | 331 | 77 | 328 | 615 | 7.9 | 41.5% | 0.3% | 93.8% |
| Planner, blind to tomorrow | 356 | 70 | 355 | 650 | 7.6 | 41.0% | 0.2% | 92.1% |
| Planner, never saves | 357 | 74 | 355 | 642 | 7.7 | 41.3% | 3.6% | 92.0% |
| Planner, always saves two | 462 | 67 | 464 | 692 | 8.9 | 46.5% | 0.7% | 58.7% |
| **Forward planning** | **481** | 76 | 482 | 758 | 8.8 | 45.9% | 0.3% | - |

- **How many to save is a real decision.** The planner saves none in 18% of rounds, one in 53% and two in 28%.
- **Saving is strong but not automatic.** Never saving costs 124 points; always saving two costs 19.
- **The simple strategies almost never save**, because nothing in their priorities values tomorrow. That is part of why they trail so far.
- **Luck is present but bounded.** The planner's scores vary by 16% of the mean.
- **Harder cards pay more per die**, allowing for failure: 3.6, 4.1, 5.4 and 7.4 points for two to five dice.

These are simulated players. Whether it feels fair and fun needs human playtesting.

## 28 variations added

The deck grew from 48 to 76 cards. New cards were first priced from the originals with the closest measured odds, then five were raised after simulation: Odds On 45, Even Stevens 45, Heavenly 7 35, Odd One Out 25, Cliff Edge 25. The planner's average barely moved (480 to 481).

Two cards wanting the same total never share a board. No card appears twice in a Classic or Daily game. In Endless a card can only return once the deck has been used up.

Hardest for their price: Fifteen Love (31% completed), Tall Order (31%) and Even Stevens (28%).

## Rule change: from "use three, save two" to flexible saving

A version that refilled to five dice every round was tested and rejected: never saving scored as well as the planner (921 against 915 over 1,000 games), so tomorrow stopped mattering. Always rolling three new dice keeps the trade-off.

After the change, ten cards were repriced: Prime Time 45, Horizon 35, Low Tide 35, Huddle 30, Low Road 30, Perfect 10 30, Tiptoe 55, Featherweight 60, High Five 90; Long Climb fell to 55.

## Earlier changes, under the first rules

Figures here describe the original three-and-two rules.

1. **Suggested points made planning pointless.** Greedy play averaged 394 and planning 388, because three-dice cards can usually be finished in one round. Points now rise steeply with size and with measured difficulty (`sim/price.js`), then a few were set by hand. Examples: Mirror 30 → 25, Staircase 45, Tightrope 40 → 55, High Five 50 → 80, Bookends 60 → 85, Double Up 15.
2. **Five-dice cards became automatic picks** (up to 99% completed). Their lifetimes dropped from 5 rounds to 3 or 4.
3. **Dealing.** At least two cards of three dice or fewer, at most one five-dice card and two two-dice cards, and no two cards of the same family. These are relaxed only if no card in the deck qualifies.
4. **Final rounds.** Cards that cannot be finished in the rounds left are not dealt, and countdowns never exceed the rounds remaining.
5. **The planner itself was wrong at first.** Its original saved-dice estimate lowered its score, so it was replaced by playing out sampled next rounds.
6. **Endless.** Base points fill a meter worth one round. It starts at 30 and rises by 3 each time, so every game ends. 

Dice are uniform and seeded. Nothing reads the player's position or score when rolling.
