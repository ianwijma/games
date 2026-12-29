# Coin pusher

Solo, on your own phone, for good. No room, no relay, no money. "Coin pusher" is
the working title: the owner still picks the name.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part (physics, drawing, sound): `packages/chip-pusher/README.md`.
  Crime or Die uses the same.
- The game: `games/coin-pusher`.

## The basic version

| Part       | What it does                                                                                                                                              |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slot       | Goes from left to right and back by itself. Tap anywhere, press Drop or the space bar: that is the moment. Hold for a stream.                             |
| Pins       | Five rows on a leaning board. From one place in the slot at most a third of the chips lands on the same spot.                                             |
| Half moon  | 25 lamps above the jackpot. They count the chips you win, and one through the lit lane is three. All on: a card drops, always.                            |
| Blue lamps | Five of the 25. Each one gives five chips on the way to the card.                                                                                         |
| Dispensers | Cards that stand up on each side wall, beside the table. What comes is thrown in and can land anywhere.                                                   |
| Stop       | A button that holds the shelf still for three seconds. Three times, and every blue lamp and every card gives one back. The S key does the same.           |
| Levels     | Easy, normal and hard: how many chips a lamp needs. A card falls about every 140, 370 or 870 chips. Normal is what you get.                               |
| Chips      | 1, 5, 25, 100 and 500. A chip you win is a chip you drop again, in the order you won them. New are only prizes, free chips and the first 25 of a jackpot. |
| Front      | Yours.                                                                                                                                                    |
| Side gaps  | To the jackpot on the brass plate.                                                                                                                        |
| Cards      | Two on a new table, on easy three and on hard one. Push one over the front and the jackpot is yours.                                                      |
| No chips   | After a second without chips there are 20 free ones, and the jackpot starts over.                                                                         |
| Your game  | Stays in the browser: table, chips and jackpot. Saved every ten seconds and when you leave.                                                               |
| Menu       | Three lines at the top. New game: it asks first, because everything goes. Also Feedback.                                                                  |

Every part can be off (`src/setup.ts`), and the game goes on without it. In a preview the
menu also puts them on and off, and changes the level, while your table stays as it is.

`games/coin-pusher/src/game.ts` has the rules, without a screen or physics.
`table.test.ts` plays them on the real table and counts every chip.

## Where to find it

On the homepage, with the word "Beta" on its box, and at `/coin-pusher/`. **From the next
release on everybody can play it.** The switches for its parts are only in `next dev` and
in pull request previews.

It has no room and no relay, so it is in `apps/web/src/solo.ts` and not in `catalog.ts`:
that list is also what a release lets the relay accept. A solo game has its own page in
`apps/web/app/<slug>/page.tsx`, with the three files for the Home Screen of a phone beside it,
and its picture in `Cover.tsx`.

Feedback is in the menu ([docs/feedback.md](../feedback.md)). A picture of the machine goes
along, with its parts, the level and what you had.
