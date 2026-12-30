# Coin pusher

Solo, on your own phone, for good. No room, no relay, no money. "Coin pusher" is
the working title: the owner still picks the name.

- What was decided: [decisions.md](decisions.md). What is still open:
  [open-questions.md](open-questions.md).
- The shared part (physics, drawing, sound): `packages/chip-pusher/README.md`.
  Crime or Die uses the same.
- The game: `games/coin-pusher`.

## What is on the machine

| Part       | What it does                                                                                                                                        |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Slot       | Goes from left to right and back by itself. Tap anywhere, press Drop or the space bar: that is the moment. Hold for a stream.                       |
| Pins       | Four rows on a leaning board, as wide apart as the biggest chip needs. You can aim a little, and never know.                                        |
| Half moon  | 25 lamps above the jackpot. They count the chips you win, and one through the lit lane is three. All on: a card drops, always.                      |
| Blue lamps | Five of the 25. Each one gives five chips on the way to the card.                                                                                   |
| Dispensers | Cards that stand up on each side wall, beside the table. What comes is thrown in and can land anywhere.                                             |
| Stop       | A button that holds the shelf still for three seconds. Three times, and every blue lamp and every card gives one back. The S key does the same.     |
| Levels     | Easy, normal and hard: how many chips a lamp needs. A card falls about every 140, 370 or 870 chips. Normal is what you get.                         |
| Chips      | 1, 5, 25, 100 and 500, of 20, 24, 28, 33 and 39 mm. A chip you win is a chip you drop again, in the order you won them.                             |
| Front      | Yours.                                                                                                                                              |
| Side gaps  | To the jackpot on the brass plate.                                                                                                                  |
| Cards      | Two on a new table, on hard one, and a gift card. Every card over the front lights one of the three on the board in front of you.                   |
| Your cards | Five places above the pins: the cards you won, and which one you still need for a full house (`src/hand.ts`).                                       |
| Tower      | The jackpot comes up out of the table: with three cards, with 40 chips in one push, or with a full house of all the cards you won. 60 to 210 chips. |
| Gold token | One on the table. Over the front it brings a tower at once. When it is gone, a new one comes with the next card.                                    |
| Gift card  | About one card in six. Over the front it spins a wheel with eight equal parts: chips, the side flaps, stops, a token, a tower (`src/wheel.ts`).     |
| Side flaps | Boards that close the side gaps for 20 seconds, with lamps that count down. Only the wheel or a present gives them.                                 |
| Present    | Stands on every tower. Over the front it is yours: chips, a chip of 500, all your stops, the side flaps, or something that is only funny.           |
| New game   | On easy a tower comes up at once, on normal you need one more card for it, and on hard there is nothing yet. It can be set.                         |
| No chips   | After a second without chips there are 20 free ones, and the jackpot starts over.                                                                   |
| Your game  | Stays in the browser: table, chips and jackpot. Saved every ten seconds and when you leave.                                                         |
| Menu       | Three lines at the top. Back to the lobby, Feedback, and a new game on the same machine: it asks first, because everything goes.                    |

## The lobby

What you see first, also after a reload. It looks like the lobby of every other game, but it is on
this device only: no code, no seats, no relay (`src/Lobby.tsx`). You choose how you play, how hard it
is, how a new game begins, and which parts are on the machine. All of it stays in the browser.

Is there a game going? Then the lobby says what you have in it, and Keep playing goes on. **A game keeps
the settings it was started with:** they are in its save, and what you change is for a new game.

## Two ways to play

Both have a table and a save of their own, so going from one to the other in the lobby loses nothing.

| Way     | What it is                                                                                                                                       |
| ------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| Endless | As above. Your table stays for days.                                                                                                             |
| Quota   | Rounds. Every round gives 40 new chips and asks for twice as many points. What you win counts, and you keep it. No chips left before that: over. |

In a quota game what falls in one push of the shelf counts together: 5 chips twice, 10 three times,
20 five times and 40 ten times. `games/coin-pusher/src/quota.ts` has these rules. The furthest you ever
came stays in the browser.

## Its parts

Every part can be off (`src/setup.ts`), and the game works without it. Everybody can switch them in the
lobby, folded in under "Parts of the machine".

`games/coin-pusher/src/game.ts` has the rules, without a screen or physics.
`table.test.ts` plays them on the real table and counts every chip.

## Where to find it

On the homepage, with the word "Beta" on its box, and at `/coin-pusher/`. **From the next
release on everybody can play it.**

It has no room and no relay, so it is in `apps/web/src/solo.ts` and not in `catalog.ts`:
that list is also what a release lets the relay accept. A solo game has its own page in
`apps/web/app/<slug>/page.tsx`, with the three files for the Home Screen of a phone beside it,
and its picture in `Cover.tsx`.

Feedback is in the lobby and in the menu ([docs/feedback.md](../feedback.md)). A picture of the machine goes
along, with its parts, the level and what you had.
