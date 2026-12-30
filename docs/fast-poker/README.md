# Fast poker

You against your friends: the cards and hands of Hold'em, but everybody chooses at the same moment,
under a brass cup, and all cups go up at once. A game of its own, and the poker table in the
[casinos of Crime or Die](../crime-or-die/casino.md#fast-poker). Both use the same rules, movement,
drawing and sound.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part: `packages/cards/src/poker`. The game: `games/fast-poker`.

## Where it stands

| Step               | State                                                 |
| ------------------ | ----------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/1zike80e)    |
| 2. Rules, shared   | Built: `packages/cards/src/poker`                     |
| 3. Grey table      | [To play](https://artifact.wijma.cloud/page/d6j7ungt) |
| 4. Standalone game | Done, a beta on the site                              |
| 5. Crime or Die    | Done, the poker table in every casino                 |

The pages and the scripts for the numbers are not in the repo: `/home/ian/.t3/userdata/fast-poker/`.

## A hand

1. Everybody puts in one step. Two cards each, face down. You lift yours with a finger.
2. Choose. Three cards on the table. Choose. The last two. Choose. Show.
3. A choice costs 1, 2 and 4 steps. **Stay** is that much, **double** twice that, **out** nothing.
4. Somebody doubled? Whoever stayed follows or goes. Once in every choice.

- A hand costs at most 15 steps. **With less you are all in:** you stay to the end, and win from each of
  the others at most what you put in yourself. When nobody can choose any more, all hands open first, and
  then the rest of the cards comes.
- When all of them go at the same moment, the pot stays for the next hand.

## An evening

The host picks how it is won (`config.ts`):

| Way       | It ends                                   | A step costs, times 5                                |
| --------- | ----------------------------------------- | ---------------------------------------------------- |
| Hands     | After 6, 12 or 20. Most chips wins        | 1, 2 and 3 by thirds, and the last hand 5            |
| Knock-out | When one has everything                   | 1, 2, 3, 5, 8, 12, 20 and so on, up every four hands |
| First to  | When somebody has 2, 3 or 5 times as much | The same, up every six hands                         |
| No end    | When the host stops it                    | Always 1                                             |

- **Without chips** the bank lends, a friend can slide you some, or you are out. The host picks. In a
  knock-out you are always out.
- **Computer players** (`crews.ts`) sit down between the friends, up to as many as the host wants. They
  have chosen as soon as they are asked, so nobody waits for them. A page lets them "think" for a moment.
- **Five tables of them,** each harder. Win an evening at the hardest one that is open, and the next one
  opens, on your own device. Whoever has beaten a table can read what gives its regulars away.
- **Two things everybody decides for themselves,** on their own device (`Switches.tsx`). You lift your cards, or
  they open by themselves. And how often you win, in percent, is off by default (`Chances.tsx`): it counts what you
  can know (`openOdds` in `packages/cards`), so the others may have any two cards. When all cards lie open and more
  have to come, you see it of everybody.
- **The clock only runs when somebody waits** for somebody else, as in blackjack.
- **What is written down** (`notes.ts`) is for the stats. Who lied only comes out when the evening is over.
  Your book of all evenings (`book.ts`) stays on your own device.

## Poker in three hands

In the lobby, for who has never played (`school.ts`). All cards lie open in the first two hands: what wins,
and when to go. In the third one they are closed, and you lie. It takes about two minutes.

- **The words stand at what they are about** (`Points.tsx`, `Pointer` in `@games/react`): an arrow goes there, those cards come
  up, and the rest gets darker. They never lie over it, and they wait until everything lies still.
- **Why, and not only what.** With open cards everybody's name says how often they win. So you see that you are
  far ahead, or have no chance.
- **Every button works.** One that is worth less says why, and only then the best one lights up. Twice nothing
  is lit at all, and you find out by yourself.
- **Short.** One line, at most three short ones under it, and seven of the fifteen steps are something to do.

It follows two people who teach beginners. Ashley Adams begins with
[the betting, and not with the list of hands](https://www.pokernews.com/strategy/teaching-poker-to-the-compete-newbie-29186.htm).
Chris Moneymaker plays
[open hands first, and then turns the cards face down](https://www.pokernews.com/strategy/teaching-poker-to-beginners-with-chris-moneymaker-29704.htm).
`school.test.ts` plays every hand to the end, and counts that every number in the words is true.

## Nothing gives you away

Hidden cards are the game, so this is the most important rule for every change:

- **`pokerView` leaves out** the deck, the cards of others, and what they chose. Of a choice you only
  see that it was made (`chose`). The pot only counts what was under a cup when the cups have gone up.
- **So does `view` of the game.** The chips of somebody look the same until then, or they would tell it.
- **The movement is a leak too.** A cup goes down the same way over nothing, one stack or two. There
  are no chips to see or hear before all cups go up, not even on your own phone: the friend beside you
  hears it. Your own buttons only say "Your cup is down".
- **How often you win says what you have.** So it only stands there while you can see your own cards, and it
  never knows more than you: not what the others hide, and not who is out before the cups go up.
- **Time is a leak too.** How long a card takes only depends on what everybody can see. The last card
  on the table always takes as long, also when it makes your hand.
- **The tests compare two worlds** that differ in one secret, moment by moment: `show.test.ts` what is
  seen, heard and how long it takes, `game.test.ts` what leaves the host, `board.test.tsx` your own
  screen. Keep it that way, and add every new movement, sound or number to it.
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
- **With 2 to 6 players** it holds up: the cards are shown in 20% to 56% of the hands. Seven and eight were
  not measured.

| An evening of 12 hands                | The last hand changes who wins | Who leads after 8 hands wins |
| ------------------------------------- | ------------------------------ | ---------------------------- |
| Always the same stakes                | 15%                            | 68%                          |
| Times 1, 2 and 3, and the last hand 5 | 33%                            | 48%                          |

Until one has everything takes 14 to 19 hands, and the first one who is out watches half of them.

**The five tables:** what somebody without habits wins in a hand against that program, in steps, give or take
0.3. Crime or Die today: -0.74.

| Table             | Judges badly (`dull`) | Wins  |
| ----------------- | --------------------- | ----- |
| The Kitchen Table | 0.7                   | -1.07 |
| The Corner Bar    | 0.5                   | -0.57 |
| The Back Room     | 0.3                   | -0.37 |
| The Riverboat     | 0.15                  | -0.15 |
| The Top Floor     | 0                     | -0.21 |

So the last two are as good as each other, as far as this can tell. **What gives a regular away has to be true.**
`numbers/regulars.sh` measures it, in 20 seconds:

| Who   | What the game says                     | Measured                               |
| ----- | -------------------------------------- | -------------------------------------- |
| Nana  | Stays with anything, and never lies    | Follows 99% of the doubles, lies 1%    |
| Joe   | Doubles with nothing, half of the time | 53% of his bad hands                   |
| Pip   | Goes as soon as somebody doubles       | Follows 8%                             |
| Marge | When she doubles, she has it           | Lies 1%                                |
| Duke  | Goes when you double twice             | Goes 78% of the time at the second one |
