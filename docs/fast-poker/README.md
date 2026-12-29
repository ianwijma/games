# Fast poker

You against your friends: the cards and hands of Hold'em, but everybody chooses at the same moment,
under a brass cup, and all cups go up at once. A game of its own first, and later the poker table in
the casinos of Crime or Die. Both use the same rules, movement, drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/cards/src/poker`.

## Where it stands

| Step               | State                                                 |
| ------------------ | ----------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/1zike80e)    |
| 2. Rules, shared   | Built: `packages/cards/src/poker`                     |
| 3. Grey table      | [To play](https://artifact.wijma.cloud/page/d6j7ungt) |
| 4. Standalone game | Next                                                  |
| 5. Crime or Die    | When the owner is happy with the standalone game      |

The pages and the scripts for the numbers are not in the repo: `/home/ian/.t3/userdata/fast-poker/`.

## A hand

1. Everybody puts in one step. Two cards each.
2. Choose. Three cards on the table. Choose. The last two. Choose. Show.
3. A choice costs 1, 2 and 4 steps. **Stay** is that much, **double** twice that, **out** nothing.
4. Somebody doubled? Whoever stayed follows or goes. Once in every choice.

So a hand costs at most 15 steps, nobody is ever all in, and there is one pot. When all of them go at
the same moment, the pot stays for the next hand.

## Nothing gives you away

Hidden cards are the game, so this is the most important rule for every change:

- **`pokerView` leaves out** the deck, the cards of others, and what they chose. Of a choice you only
  see that it was made (`chose`). The pot only counts what was under a cup when the cups have gone up.
- **The movement is a leak too.** A cup goes down the same way over nothing, one stack or two. There
  are no chips to see or hear before all cups go up, not even on your own phone: the friend beside you
  hears it.
- **Time is a leak too.** How long a card takes only depends on what everybody can see. The last card
  on the table always takes as long, also when it makes your hand.
- **`show.test.ts` compares two worlds** that differ in one secret, moment by moment: what is seen,
  what is heard and how long it takes. Keep it that way, and add every new movement or sound to it.
- **The host's device holds everything.** That is a known limit: `docs/limitations.md`, "The host can
  cheat".

## Numbers

Worked out by a program that learned the rules by playing against itself. It puts hands in ten
classes, so it plays well and not perfectly. Four players, 40,000 hands each.

| Before the cards | Nobody plays | Out at the first choice | Cards are shown | Who never lies wins, a hand |
| ---------------- | ------------ | ----------------------- | --------------- | --------------------------- |
| Nothing (before) | 78%          | 94%                     | 0%              | -0.09                       |
| Half a step      | 9%           | 56%                     | 23%             | -0.23                       |
| **One step**     | 2%           | 37%                     | 41%             | -0.56                       |
| Two steps        | 0%           | 8%                      | 60%             | -1.37                       |

- **One step before the cards** is what makes it a game. Without it going out is free, so good players
  wait for aces and nothing happens.
- **With 2 to 6 players** it holds up: the cards are shown in 20% to 56% of the hands.
- **The computer players** (`guests.ts`) win about as much as that program, give or take 0.4 steps a
  hand. Those of Crime or Die today lose 0.74. They only get the view of their own chair.

| An evening of 12 hands                | The last hand changes who wins | Who leads after 8 hands wins |
| ------------------------------------- | ------------------------------ | ---------------------------- |
| Always the same stakes                | 15%                            | 68%                          |
| Times 1, 2 and 3, and the last hand 5 | 33%                            | 48%                          |

Until one has everything takes 14 to 19 hands, and the first one who is out watches half of them.
