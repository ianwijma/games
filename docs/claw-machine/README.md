# Claw machine

Solo, on your own phone. No room, no relay, no money.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- How the engine was chosen: [grey-test.md](grey-test.md).
- The shared part (physics, toys, drawing, sound): `packages/claw/README.md`.
- The game: `games/claw-machine`. What Crime or Die needs: [crime-or-die.md](crime-or-die.md).

## The game

| Part       | What it does                                                                                                                        |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Stick      | Moves the claw. A small push goes slowly. The arrow keys do the same                                                                |
| Drop       | Lets it down on what lies below it. It grabs, lifts, goes to the hole and opens by itself. The space bar does the same              |
| Slide      | Over the machine: you lean over and look from the side, because from the front nobody sees how far away a toy lies. A tap goes back |
| The claw   | As strong at every play: it never lets go on purpose                                                                                |
| Toys       | 24: eight animals in a common and a rare set of colours, and in gold. Rare is only rare: the claw holds them all as well            |
| Your shelf | Every toy that you ever won, how often, and the shadow of those that you do not have yet                                            |
| The box    | At most three of the same, and always one that you miss, until only gold is left                                                    |
| Menu       | To the lobby, another box of toys (your shelf stays), feedback, and emptying your shelf: that asks first                            |
| Your game  | Stays in the browser: your shelf and how every toy lies. Saved every ten seconds and when you leave                                 |

## The lobby

What you see first, also after a reload. It looks like the lobby of every other game, but it is on
this device only: no code, no seats, no relay (`src/Lobby.tsx`).

A level sets everything (`src/setup.ts`). All settings are folded in below it. Whoever changes one of
them is on Custom from then on, and those settings stay when you look at a level in between.

| Setting               | Easy          | Medium        | Hard          | What else there is |
| --------------------- | ------------- | ------------- | ------------- | ------------------ |
| Toys in the box       | 40            | 30            | 20            | 10                 |
| When you win toys     | New ones fall | New ones fall | New ones fall | You play it empty  |
| How strong the claw   | Strong        | Normal        | Weak          |                    |
| How fast it goes      | Slow          | Normal        | Fast          |                    |
| Time limit to aim     | Off           | Off           | 20 seconds    | 30 or 10 seconds   |
| **A play wins about** | 5 in 10       | 4 in 10       | 3 in 10       |                    |

The last line is from games of a computer that aims within a centimetre, and for which slow and fast are
as easy. **Medium is exactly the machine that the owner played.**

Is there a game going? Then the lobby says what you have in it, and Keep playing goes on. **A game keeps
the settings it was started with:** they are in its save, and what you change is for a new game.

## Two ways to play

Both have a box and a save of their own, so going from one to the other in the lobby loses nothing. There
is one shelf: what you win goes on it, whatever you play.

| Way      | What it is                                                                                     |
| -------- | ---------------------------------------------------------------------------------------------- |
| Endless  | As long as you like                                                                            |
| 20 plays | How many toys can you win? Your best on every level stays in the browser. An empty box ends it |

`games/claw-machine/src/play.test.ts` plays both on the real physics.
