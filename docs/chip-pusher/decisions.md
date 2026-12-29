# Chip pusher: decisions

Confirmed by the owner. Append only: a changed decision gets a new row that
names the row it replaces. Open points live in
[open-questions.md](open-questions.md).

GAME = about this game. CORE = about code that other games may share.

| #   | Type | Decision                                                                                                                                                              | Date       |
| --- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | GAME | A coin pusher with realistic physics. The physics run in Rust, as WebAssembly in the browser. Nothing bounces.                                                        | 2026-12-27 |
| 2   | GAME | The look is the table of the site: its felt, wood, brass and card back. Casino chips instead of coins, and playing cards. The other looks are dropped.                | 2026-12-27 |
| 3   | GAME | The first version is small: aim and drop, chips with a value, side gaps, playing cards, sound. Poker hand, small stacks, the big tower and the free chips come after. | 2026-12-27 |
| 4   | GAME | One player, for good. No multiplayer.                                                                                                                                 | 2026-12-27 |
| 5   | CORE | The Rust core starts inside this game. It is pulled out when a second game needs it.                                                                                  | 2026-12-27 |
| 6   | GAME | The first thing built is a grey table to test the physics on the owner's phone, with more than one engine to compare. No looks yet.                                   | 2026-12-27 |
| 7   | GAME | Our own chip engine is the engine of this game. Box3D and Rapier are dropped. Chips have to lie still, and behave as real as possible.                                | 2026-12-27 |
| 8   | CORE | The engine serves only this game and is made as specific as possible. Another game gets its own engine. Replaces 5.                                                   | 2026-12-27 |
| 9   | GAME | The look is open again, between the site's table and a look like Crime or Die. The owner decides after playing the grey table. Reopens 2. Chips and cards stay.       | 2026-12-29 |
| 10  | CORE | One shared pusher (engine, chips, cards, towers, drawing) for the standalone game and for Crime or Die. What is on the table and the rules differ. Refines 8.         | 2026-12-29 |
| 11  | GAME | In Crime or Die the pusher is for one player and runs on their own device. It is not synced to the other players.                                                     | 2026-12-29 |
| 12  | GAME | The standalone game has the look of the site's table. In Crime or Die the pusher has the look of Crime or Die. Settles 9.                                             | 2026-12-29 |
| 13  | GAME | The research is done. Build the standalone game now, in a basic version (3). Crime or Die gets its pusher as a feedback item.                                         | 2026-12-29 |
| 14  | GAME | The slot goes from left to right by itself. A chip then falls through a short field of pins, as in pachinko, so you cannot really guess where it lands. Refines 3.    | 2026-12-29 |
| 15  | CORE | The machine is configurable: everything on it is a part that can be on or off, so new things can be added without bloating the machine.                               | 2026-12-29 |
| 16  | CORE | Cards come from the side, not from nowhere: a pile with a slide, as on real machines. What it drops is free: cards here, items of the game in Crime or Die.           | 2026-12-29 |
| 17  | GAME | A special item only comes when you pass a threshold, and that has to be clear to see: lights and indicators, as on real machines. Each of them can be off (15).       | 2026-12-29 |
| 18  | CORE | What stands at the sides may not hang over the table: it is raised, so it hides no chips. What it drops lands more at random, not always in one place. Refines 16.    | 2026-12-29 |
| 19  | GAME | The standalone game goes on the homepage as a beta.                                                                                                                   | 2026-12-29 |
| 20  | GAME | Getting cards over the edge was way too easy. It gets harder, and how hard it is can be set (15).                                                                     | 2026-12-29 |
| 21  | GAME | How hard it is on normal is good: a card over the front about every 350 chips. Settles 20.                                                                            | 2026-12-29 |
| 22  | GAME | It has to be clear when you get a card: a half moon of lamps above the jackpot. When it is full of light, a card drops. Refines 17.                                   | 2026-12-29 |
| 23  | GAME | In the beta the game is called "Coin pusher". The name can still change.                                                                                              | 2026-12-29 |
| 24  | GAME | The next part is a button that stops the shelf for a moment. You can press it a few times, and win those back.                                                        | 2026-12-29 |
| 25  | GAME | Played, and good: the half moon makes clear when a card comes (22). The stop holds for three seconds, three times, and a blue lamp or a card gives one back (24).     | 2026-12-29 |
| 26  | CORE | Crime or Die may start on its own pusher with this package (10). Things here can still change.                                                                        | 2026-12-29 |
| 27  | GAME | A reload keeps your game, and that is fine. But there has to be a way to start over, in a menu.                                                                       | 2026-12-29 |
