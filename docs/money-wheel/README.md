# The money wheel

A big wheel that stands upright, with pegs and a strip of leather that ticks slower and slower. A game of its
own, and the money wheels in the casinos of Crime or Die. Both use the same wheel.

- What was decided: [decisions.md](decisions.md). What is still open: [open-questions.md](open-questions.md).
- The wheel itself (movement, leather, drawing, sound, and your hand on it): `packages/wheels/src/upright`. The
  game: `games/money-wheel`. The wheels in a casino: `casino/wheel*.ts` and `designer/wheel/` in
  `games/crime-or-die/src`.

## Where it stands

| Step               | State                                                                                |
| ------------------ | ------------------------------------------------------------------------------------ |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/mazfkk16)                                   |
| 2. Grey wheel      | [Played](https://artifact.wijma.cloud/page/w0cmkg0f). The owner chose all three ways |
| 3. Standalone game | In develop since 2026-12-30. The owner has not played it yet                         |
| 4. Crime or Die    | [Built](../crime-or-die/casino.md#the-money-wheel): each kind of house its own way   |

## The idea

Guessing where it stops is thin: you choose, you wait, and nobody comes back for it. So you need something to
do with the wheel itself. The owner of the room chooses one of these in the lobby:

| Way            | What you do                                                                                          | For                 |
| -------------- | ---------------------------------------------------------------------------------------------------- | ------------------- |
| Stay on        | All are on one wheel. What it stops on is shared, and turns red. Red: you lose what you did not take | An evening together |
| Your wheel     | You put things on it. What goes past the leather pays a little, and where it stops a lot             | Alone               |
| By hand        | Nothing is drawn. The same swing always ends the same, and you have to hit the gold                  | Who wants to master |
| Your own words | They are on the wheel, for who does the dishes. No money, no end                                     | Everybody           |

How it is not roulette: there you decide where your money goes, and every spin is as good as the last one. Here
the wheel changes with every swing, and all of you are on the same one.

## The ways to play

**Stay on** (`stay.ts`). 24 wedges: $120 to $360, one gold one of $960, and two red ones. You take turns to
swing. Who is on shares what comes, so with fewer of you there is more for each. Then all of you choose at the
same moment, and nobody sees what the others chose: stay on, or take it. Five rounds, worth 1, 1, 2, 2 and 3
times as much. Red at the first swing of a round does not count. With more than four of you there is more on it.

**Your wheel** (`build.ts`). Twelve wedges and 14 things to put on them, of which six are there from the
beginning. Four swings in an evening, and every evening asks for more: 30, 80, 150, 250, 380 and 550 coins, and
then a third more every time. After every swing you choose one of three things, and where it goes. How many
evenings you did at most stays on your device, and unlocks more things. In a room everybody has a wheel of their
own, at their own pace.

**By hand** (`hand.ts`). Everybody swings a wheel of their own at the same moment. The gold brings $100, beside it
$50, one further $25, and the last of eight swings counts three times. It has to go round once. Who has no thumb
free taps for a bar that runs, and taps again.

**Lessons** (`school.ts`, `Lesson.tsx`): one short game for each of the three, with the real rules and the real
buttons. Only the luck is chosen, so the story is the same every time.

## Nobody can know it too early

- **It is drawn when the wheel is let go** (`goes` in `game.ts`). By then nobody can choose anything any more.
- **From then on a view has it,** because every page needs it to show the same swing. Somebody who reads the
  messages of the relay knows it some seconds early, and can do nothing with it.
- **The page keeps it to itself** (`upright/play.ts`): a view that is further than the wheel waits until everybody can see
  where it stops. So there is no money, no colour and no sound before that. A bug report does not have it either.
- **What you chose is secret** until all of you did, and that the computer players chose already is all you see.

## The last ticks

Measured in three recordings of real wheels, from the time between two pegs:

| Wheel                                                                    | Loses every second | Its last gaps               |
| ------------------------------------------------------------------------ | ------------------ | --------------------------- |
| [Heavy](https://freesound.org/people/hz37/sounds/829494/) (CC0)          | 1.2 pegs a second  | 0.32, 0.34, 0.41 and 0.53 s |
| [In a shop](https://freesound.org/people/designerschoice/sounds/808132/) | 1.1                | 0.33, 0.37, 0.44 and 0.56 s |
| [Light](https://freesound.org/people/tony_bear/sounds/274007/) (CC0)     | 5.0                | 0.16, 0.17, 0.21 and 0.28 s |
| Ours                                                                     | 1.05               | 0.33, 0.38, 0.47 and 0.67 s |

- **It slows down evenly, right to the end.** So one number decides how long the last ticks take.
- **Every peg is heard twice:** a bright tap when it hits the leather, softer when the wheel is slower, and a
  dull thump when it lets go, always as loud. At the end only thumps are left.
- **The leather is in the way for 41% of the time** between two pegs, at both wheels where you can hear it.
- **No physics engine.** One number moves, and a peg either gets over the leather or is pushed back.
- **Not measured:** how far a real wheel rolls back. A recording does not say it. Ours is pushed back 8 out of
  10 times, and 1 out of 10 times it rolls to the other peg.

## Fair

- **A wedge is drawn first,** when nobody can choose any more. Then real swings are tried, each with an axle that
  turns a bit more or less easily, until one stops there by itself. That takes about 30 tries, some 10 ms on a
  desktop.
- **Your swing counts for how hard and how long it goes,** never for where it ends.
- **No near miss is made.** Of 6,000 drawn swings all ended in their wedge, and 6.0% just got over the last peg.
  Of 6,000 swings where nothing was drawn, 5.7% did.
- **Nothing tells it early.** `Swing.sure` is the moment at which everybody can see it: a peg was pushed back, or it
  stands. After it no peg lets go any more, because leather gives back less than the next peg asks.

## Can a hand aim it?

Hardly. A thumb that is 12% off comes within one wedge of the gold 22% of the time, and luck does that 13%. One
that is 3% off: 41%. Real dealers are not quite random either, in
[7,278 rounds](https://www.nccgroup.com/research/wheel-of-fortune-outcome-prediction-taking-the-luck-out-of-gambling/).
So aiming is only in "By hand", where it is the whole game.

## Is it in balance?

"Stay on" with the real rules, 6,000 evenings of five rounds. There is not one best way to play:

|                         | Careful | Less careful | Brave | Wild |
| ----------------------- | ------- | ------------ | ----- | ---- |
| Wins, with four of them | 23%     | 24%          | 27%   | 26%  |

- A round is 5 swings, and 85% of the rounds end in red. With ten of them it is about the same.
- In 88% of the evenings the second has more than half of the first, and in 31% the last round changes who wins.

"Your wheel", evenings that a bot does:

|                                        | Half of them do | The best | The first one goes wrong |
| -------------------------------------- | --------------- | -------- | ------------------------ |
| Takes anything                         | 3               | 5        | 11%                      |
| Has a plan                             | 3               | 6        | 7%                       |
| Has a plan, and everything is unlocked | 6               | 9        | 8%                       |
