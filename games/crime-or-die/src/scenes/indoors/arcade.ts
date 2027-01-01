/**
 * An arcade. A guest gets something out of a claw machine, and coins out of a pusher. The owner has a card in a slot machine there, and
 * takes the first square of it.
 */
import type { City, claw, GameName, slots } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { first, QUIET, shopsOf, stands, throwsSecret } from "./ways";

const arcadeIn = (city: City, door: Door) =>
  first("arcade", shopsOf(city, door), (u) => {
    const games = new Set(door.placesOf(door.roomOf(u)).map((p) => p.game));
    // Not a back room: there somebody watches you, and that is in the scene of the casino.
    return (
      door.levelOf(u) === null && games.has("claw") && games.has("slots") && games.has("pusher")
    );
  });
function sitsAt(on: Stage, door: Door, n: number, game: GameName) {
  const hall = arcadeIn(on.city, door);
  const { place, at } = first(
    game,
    door.placesOf(door.roomOf(hall)).flatMap((p) => {
      return p.game === game ? p.stools.map((s) => ({ place: p, at: s })) : [];
    }),
  );
  stands(on, door, n, hall, { a: at.a - at.da * 0.4, b: at.b - at.db * 0.4 });
  on.run(0.3);
  on.does(n, `Play: ${place.label.toLowerCase()}`);
  on.run(0.4);
}

export const ARCADE: Scene = {
  name: "indoors/arcade",
  players: 2,
  world: QUIET,
  from: (city, door) => door.outside(arcadeIn(city, door), 2.5),
  play(on, door) {
    const { AT_ONCE, TAKES, PLAY, OUT } = door.claw;
    const { BUY, PULL, SKIP, SPINS, TICK } = door.slots;
    throwsSecret(on, door);
    on.run(0.4);
    sitsAt(on, door, 0, "slots");
    sitsAt(on, door, 1, "claw");
    const box = () => door.tableOf<claw.ClawView>(on.me(1));
    const card = () => door.tableOf<slots.SlotsView>(on.me(0));
    on.sure("a card for the slot machine", on.me(0).bet(BUY, card().prices[0] ?? 0));
    on.sure("a play at the claw machine", on.me(1).bet(PLAY, box().price));
    on.run(0.3);
    on.me(0).bet(PULL, 0);
    on.run(SPINS + 0.3);
    // The first square that is ready, or else the turn is over without one.
    const { bought } = card();
    const [square] = bought ? door.readySquares(door.slots.MACHINES[0], bought.card) : [];
    on.me(0).bet(square === undefined ? SKIP : TICK + square, 0);
    on.run(TAKES - SPINS);
    // Their own page sees what falls in the hole, and says so.
    // One more than can fall at once: that one stays in the box.
    for (const [nr] of box().lies.slice(0, AT_ONCE + 1)) on.me(1).bet(OUT + nr, 0);
    on.until("things out of the box", 1, () => box().got.length > 0);
    on.run(0.2);
    on.sure("no more than can fall at once", box().got.length === AT_ONCE);
    on.sure(
      "each of them is theirs or sold",
      box().got.every(([, sold]) => sold !== null),
    );
    on.me(0).bet(PULL, 0);
    on.me(1).getUpFromTable();
    on.run(0.2);
    sitsAt(on, door, 1, "pusher");
    const { DROP, WORTH, outOf } = door.pusher;
    for (let k = 0; k < 3; k++) {
      on.sure("a coin", on.me(1).bet(DROP, WORTH));
      on.run(0.4);
    }
    const { money } = on.guest(1);
    on.me(1).bet(outOf(0, 2), 0);
    on.until("two coins that fell out", 1, () => on.guest(1).money > money);
    on.run(0.3);
  },
};
