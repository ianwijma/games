# Claw machine

Solo, on your own phone. No room, no relay, no money.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- How the engine was chosen: [grey-test.md](grey-test.md).
- The shared part (physics, toys, drawing, sound): `packages/claw/README.md`.
- The game: `games/claw-machine`. What Crime or Die needs: [crime-or-die.md](crime-or-die.md).

## The game

| Part       | What it does                                                                                                                         |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Stick      | Moves the claw. A small push goes slowly. The arrow keys do the same                                                                 |
| Drop       | Lets it down on what lies below it. It grabs, lifts, goes to the hole and opens by itself. The space bar does the same               |
| Slide      | Over the machine: you lean over and look from the side, because from the front nobody sees how far away a toy lies. A tap goes back  |
| The claw   | Always grabs as hard as it can. Four to five plays in ten win when you aim well at a toy that lies free                              |
| Toys       | 24: eight animals in a common and a rare set of colours, and in gold. Rare is only rare: the claw holds them all as well             |
| Your shelf | Every toy that you ever won, how often, and the shadow of those that you do not have yet                                             |
| The box    | 30 toys, at most three of the same, and always one that you miss, until only gold is left. With 22 left, new ones fall in from above |
| Plays      | As many as you like                                                                                                                  |
| Menu       | Another box of toys (your shelf stays), feedback, and start over: that asks first                                                    |
| Your game  | Stays in the browser: your shelf and how every toy lies. Saved every ten seconds and when you leave                                  |
