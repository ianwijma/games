# The money wheel

A big wheel that stands upright, with pegs and a strip of leather that ticks slower and slower. A game of its
own first, and later the money wheels in the casinos of Crime or Die. Both use the same wheel.

- What was decided: [decisions.md](decisions.md). What is still open: [open-questions.md](open-questions.md).
- The wheel itself (movement, leather, drawing, sound): `packages/wheels/src/upright`.

## Where it stands

| Step               | State                                                                                       |
| ------------------ | ------------------------------------------------------------------------------------------- |
| 1. Research        | [Done](https://artifact.wijma.cloud/page/mazfkk16)                                          |
| 2. Grey wheel      | [To play](https://artifact.wijma.cloud/page/w0cmkg0f), with three ways. Waits for the owner |
| 3. Standalone game | After that                                                                                  |
| 4. Crime or Die    | When the owner is happy with the standalone game                                            |

## The idea

Guessing where it stops is thin: you choose, you wait, and nobody comes back for it. So you need something to
do with the wheel itself. Three ways, all in the grey wheel:

| Way        | What you do                                                                                                 | For                 |
| ---------- | ----------------------------------------------------------------------------------------------------------- | ------------------- |
| Stay on    | All are on one wheel. What it stops on is shared, and turns red. Red: you lose what you did not take        | An evening together |
| Your wheel | You put things on it. What goes past the leather pays a little, and where it stops a lot                    | Alone               |
| By hand    | Nothing is drawn. The same swing always ends the same, and you have to hit the gold                         | Who wants to master |
| A toy      | Your own words on the wheel, for who does the dishes                                                        | Everybody           |

How it is not roulette: there you decide where your money goes, and every spin is as good as the last one. Here
the wheel changes with every swing, and all of you are on the same one.

## The last ticks

Measured in three recordings of real wheels, from the time between two pegs:

| Wheel                                                                        | Loses every second | Its last gaps               |
| ---------------------------------------------------------------------------- | ------------------ | --------------------------- |
| [Heavy](https://freesound.org/people/hz37/sounds/829494/) (CC0)              | 1.2 pegs a second  | 0.32, 0.34, 0.41 and 0.53 s |
| [In a shop](https://freesound.org/people/designerschoice/sounds/808132/)     | 1.1                | 0.33, 0.37, 0.44 and 0.56 s |
| [Light](https://freesound.org/people/tony_bear/sounds/274007/) (CC0)         | 5.0                | 0.16, 0.17, 0.21 and 0.28 s |
| Ours                                                                         | 1.05               | 0.33, 0.38, 0.47 and 0.67 s |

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

## Numbers of the grey games

"Stay on" with four bots, 20,000 games. All get about the same, so there is not one best way to play:

|                       | Careful | Exact | Brave | Wild |
| --------------------- | ------- | ----- | ----- | ---- |
| Wins, in three rounds | 34%     | 23%   | 22%   | 21%  |
| Wins, in five rounds  | 29%     | 23%   | 24%   | 24%  |

A round is some 5 swings, and 87% of the rounds end in red.
