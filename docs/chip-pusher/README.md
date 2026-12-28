# Coin pusher

Solo, on your own phone, for good. No room, no relay, no money. "Coin pusher" is
the working title: the owner still picks the name.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part (physics, drawing, sound): `packages/chip-pusher/README.md`.
  Crime or Die uses the same.
- The game: `games/coin-pusher`.

## The basic version

| Part         | What it does                                                                                                                                      |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Aim and drop | Slide to aim, let go to drop. Stay on one spot for a stream. Or the Drop button, or arrows and the space bar.                                     |
| Chips        | 1, 5, 25, 100 and 500. A chip you win is a chip you drop again, in the order you won them. Only free chips and the first 25 of a jackpot are new. |
| Front        | Yours.                                                                                                                                            |
| Side gaps    | To the jackpot on the brass plate.                                                                                                                |
| Cards        | Three on the table. Push one over the front and the jackpot is yours. The next one is dealt after ten chips.                                      |
| No chips     | After a second without chips there are 20 free ones, and the jackpot starts over.                                                                 |
| Your game    | Stays in the browser: table, chips and jackpot. Saved every ten seconds and when you leave.                                                       |

`games/coin-pusher/src/game.ts` has the rules, without a screen or physics.
`table.test.ts` plays them on the real table and counts every chip.

## Where to find it

`/coin-pusher/`, in `next dev` and in pull request previews only. A game in
`apps/web/src/catalog.ts` is in the next release, so it goes in there when it has its
name and the owner says so. Two things have to change then, because every game in the
catalog has a room today: `[game]/GameClient.tsx` shows the entry screen and the lobby,
and `scripts/game-ids.mjs` lists each one for the relay. A solo game needs neither.
