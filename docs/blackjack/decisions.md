# Blackjack: decisions

Confirmed by the owner. Append only: a changed decision gets a new row that names the row it
replaces. Open points live in [open-questions.md](open-questions.md).

GAME = about this game. CORE = about code that other games may share.

| #   | Type | Decision                                                                                                                                                           | Date       |
| --- | ---- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------- |
| 1   | GAME | Blackjack becomes a game of its own with a card on the homepage. When it is good, it goes into Crime or Die.                                                       | 2026-12-29 |
| 2   | GAME | The bar is how the coin pusher feels.                                                                                                                              | 2026-12-29 |
| 3   | GAME | The order: research, a grey table to play on the phone, the standalone game, Crime or Die. No stops in between when nothing waits for the owner.                   | 2026-12-29 |
| 4   | CORE | One engine for each group of games. This is the one for cards: blackjack first, fast poker next, baccarat last. Nothing is built for those two yet.                | 2026-12-29 |
| 5   | GAME | As its own game: wood, brass and green felt, like the site and the coin pusher. In Crime or Die: big pixels.                                                       | 2026-12-29 |
| 6   | CORE | The drawing and sound code of the coin pusher may be shared. The claw machine makes that package (`packages/stage`), and the cards use it.                         | 2026-12-29 |
| 7   | GAME | Play money only, for good. No name, art or exact content of an existing commercial game.                                                                           | 2026-12-29 |
| 8   | GAME | One to five at a table.                                                                                                                                            | 2026-12-29 |
| 9   | CORE | Everybody chooses at their own pace, and gets their card at once. The dealer plays once, when all are done.                                                        | 2026-12-29 |
| 10  | CORE | You can split a pair into two hands, once in a round, with a second bet.                                                                                           | 2026-12-29 |
| 11  | GAME | What makes you come back is to break the bank: win all chips of the dealer together. Then the next dealer sits down, with more chips and one rule of their own.    | 2026-12-29 |
| 12  | GAME | Without chips, a friend can slide you some with one tap. When all of you are empty the evening is over, and you see how far you got. Alone, empty is over at once. | 2026-12-29 |
| 13  | CORE | The feel of the grey table is good: how cards and chips move, sound and take their time. The standalone game keeps it.                                             | 2026-12-29 |
| 14  | GAME | The table is set in the lobby, before the first card: the chips you begin with, how hard it is, where you begin, and the rules.                                    | 2026-12-29 |
| 15  | GAME | The standalone game is good. It goes into `develop`, and is in the next release as a beta.                                                                         | 2026-12-29 |
| 16  | CORE | In Crime or Die it is pretty much the same game.                                                                                                                   | 2026-12-29 |
| 17  | GAME | In Crime or Die the casino keeps nothing at blackjack, unless we think that the game needs it. It is a video game: it has to stay fun, not be like the real world. | 2026-12-29 |
| 18  | GAME | The standalone game has a table as in a real casino: half a circle, with the words printed on it. Above all for who plays on a computer.                           | 2026-12-30 |
| 19  | CORE | The game chooses which table it has. Crime or Die keeps the narrow one, because there is little room on its screen.                                                | 2026-12-30 |
