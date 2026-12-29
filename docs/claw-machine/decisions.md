# Claw machine: decisions

Confirmed by the owner. Append only: a changed decision gets a new row that
names the row it replaces. Open points live in
[open-questions.md](open-questions.md).

GAME = about this game. CORE = about code that other games may share.

| #   | Type | Decision                                                                                                                                                                    | Date       |
| --- | ---- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- |
| 1   | GAME | The claw machine is the first game after the coin pusher. The bar is how the coin pusher feels.                                                                             | 2026-12-29 |
| 2   | GAME | It has a card of its own on the home page. One player, on their own device.                                                                                                 | 2026-12-29 |
| 3   | GAME | As its own game it looks like the site and the coin pusher: wood, brass and green felt. In Crime or Die it has big pixels.                                                  | 2026-12-29 |
| 4   | CORE | Existing physics engines and one of our own are compared first, and then one is chosen. The engine of the coin pusher stays only for the coin pusher.                       | 2026-12-29 |
| 5   | CORE | The drawing and sound code of the coin pusher may be shared, as a package that all these games use, also the coin pusher.                                                   | 2026-12-29 |
| 6   | GAME | Play money only, for good. No name, art or exact content of an existing commercial game.                                                                                    | 2026-12-29 |
| 7   | CORE | All casino and arcade games of Crime or Die become standalone games in the end. Each has an engine behind it that its own game and Crime or Die both use.                   | 2026-12-29 |
| 8   | CORE | One engine for each group of games, not one for each game. Box3D for all of them is worth exploring, so that there is one engine: that can be smaller than a bunch of them. | 2026-12-29 |
| 9   | CORE | The claw machine has our own engine, chosen after playing the grey test. It costs extra work for things with flat sides, and that is known. Settles 4.                      | 2026-12-29 |
| 10  | GAME | You steer with a stick, and a Drop button.                                                                                                                                  | 2026-12-29 |
| 11  | GAME | The claw always grabs as hard as it can. It never cheats: when a toy slips, that is only the physics.                                                                       | 2026-12-29 |
| 12  | GAME | You come back to collect all toys: a shelf with every toy that you ever won, also rare ones. New machines with other toys can come later.                                   | 2026-12-29 |
| 13  | GAME | First the standalone game, for the owner to play. Small open points get a sensible choice, written down as "built like this for now". After that Crime or Die.              | 2026-12-29 |
| 14  | GAME | When more toys fall in the hole at once, each of them gets a card. From playing the standalone game, which the owner loves.                                                 | 2026-12-29 |
