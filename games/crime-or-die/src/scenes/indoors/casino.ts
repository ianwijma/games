/**
 * A back room with cards and dice. A guest plays a hand of blackjack while the owner stands behind the dealer, sees the hidden card and
 * coughs. Then both of them bet on the same two dice, until somebody has something to take.
 */
import type { blackjack, City, dice } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { first, QUIET, shopsOf, stands, throwsSecret } from "./ways";

const backRoomIn = (city: City, door: Door) =>
  first("back room", shopsOf(city, door), (u) => door.levelOf(u) === 0);
/** Before this stool of the first table for this game. */
function goesTo(on: Stage, door: Door, n: number, game: "blackjack" | "craps", stool: number) {
  const hall = backRoomIn(on.city, door);
  const table = first(game, door.placesOf(door.roomOf(hall)), (p) => p.game === game);
  const at = first("stool", table.stools.slice(stool));
  stands(on, door, n, hall, { a: at.a - at.da * 0.7, b: at.b - at.db * 0.7 });
}
/** How a hand throws them: from where, how far aside, how fast, the seed, and how many milliseconds it takes. */
const HAND = [0, 6, 7, 0.1, 240, 77632, 800] as const;

export const CASINO: Scene = {
  name: "indoors/casino",
  players: 2,
  world: QUIET,
  from: (city, door) => door.outside(backRoomIn(city, door), 2.5),
  play(on, door) {
    const hall = backRoomIn(on.city, door);
    const { BET, DEAL, HIT, STAND } = door.blackjack;
    throwsSecret(on, door);
    on.run(0.4);
    goesTo(on, door, 1, "blackjack", 2);
    // Behind whoever deals.
    const spot = first(
      "dealer",
      door.dealersOf(door.roomOf(hall)),
      (d) => d.place.game === "blackjack",
    );
    stands(on, door, 0, hall, spot);
    on.run(0.3);
    on.does(1, "Play: blackjack");
    on.run(0.4);
    const hand = () => door.tableOf<blackjack.BlackjackView>(on.me(1));
    on.sure("a bet", on.me(1).bet(BET, hand().chips[1] ?? 0));
    on.run(0.2);
    on.me(1).bet(DEAL, 0);
    on.until("cards", 1, () => hand().round === 1);
    on.until("the owner sees the hidden card", 1, () => (on.me(0).watched?.card ?? -1) >= 0);
    on.does(0, "Cough: tell the table");
    on.until("the guest knows it", 1, () => hand().hint !== undefined);
    on.me(1).bet(HIT, 0);
    on.run(0.4);
    if (hand().cards.phase === "turn") on.me(1).bet(STAND, 0);
    on.until("the end of the hand", 1, () => hand().cards.phase === "paid");
    on.run(0.4);
    on.me(1).getUpFromTable();
    on.run(0.2);
    for (const n of [0, 1]) goesTo(on, door, n, "craps", n);
    on.run(0.4);
    const { label } = first("dice", door.placesOf(door.roomOf(hall)), (p) => p.game === "craps");
    for (const n of [0, 1]) on.does(n, `Play: ${label.toLowerCase()}`);
    on.run(0.4);
    const { FIELD, GO } = door.board;
    const table = (n = 1) => door.tableOf<dice.DiceTableView>(on.me(n));
    // The rare time that it is a 7 at once, they bet again.
    for (let k = 0; k < 3 && table().phase !== "choose"; k++) {
      on.until("time to bet", 4, () => table().phase === "bet");
      for (const n of [0, 1]) on.me(n).bet(FIELD, table().chips[n] ?? 0);
      on.run(0.2);
      for (const n of [0, 1]) on.me(n).bet(GO, 0);
      on.until("somebody has the dice", 1, () => table().phase === "throw");
      const thrower = table(0).seat === table(0).thrower ? 0 : 1;
      on.me(thrower).throwDice(table(thrower).thrown + 1, HAND);
      on.until("dice that roll", 1, () => table().phase === "roll");
      on.until("dice that lie still", 4, () => !["roll", "told"].includes(table().phase));
    }
    on.sure("something to take", table().phase === "choose" && table().others.length === 1);
    const { money } = on.guest(1);
    on.me(1).bet(door.dice.TAKE, 0);
    on.until("what they won", 1, () => on.guest(1).money > money);
    on.run(0.3);
  },
};
