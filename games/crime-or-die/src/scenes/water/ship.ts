/**
 * A container ship: it becomes a real one when somebody comes close, keeps its course, and has sailors who mind who comes on board. A
 * guest climbs up and takes the wheel, with the owner of the room on deck. When nobody is there any more it is on its round again.
 */
import type { Scene } from "../kit";
import { boatAt, CALM, lands, shipBeside, swims } from "./hands";

export const SHIP: Scene = {
  name: "water/ship",
  players: 2,
  world: CALM,
  play(on, door) {
    const { HELM, LADDER, SHIP: HULL, waterOf } = door;
    const { rounds, ships } = waterOf(on.town);
    const ship = shipBeside(on, door, 30);
    const before = { x: ship.car.x, y: ship.car.y };
    // One up the ladder on each side.
    for (const n of [0, 1]) {
      const [x, y] = ship.toMap(LADDER.a, (n === 0 ? -1 : 1) * (HULL.wide / 2 + 1.2));
      swims(on, n, { x, y });
    }
    on.run(0.1);
    for (const n of [0, 1]) on.does(n, "Climb on board");
    // Long enough for the sailors to do something about it.
    on.run(2);
    on.sure("it keeps its course", Math.hypot(ship.car.x - before.x, ship.car.y - before.y) > 6);
    on.sure("the owner goes along on deck", ship.holds(on.guest(0).hero.x, on.guest(0).hero.y));

    lands(on, door, 1, ship.toMap(HELM.a, HELM.b), HULL.deck);
    on.run(0.15);
    on.does(1, "Take the wheel");
    // Something small lies in its way.
    const [x, y] = ship.toMap(HULL.long / 2 + 6, 0);
    const small = boatAt(on, "bobber", { x, y }, ship.car.dir + 1.5);
    on.wish(1, { gas: 1, turn: 1 });
    on.run(3);
    on.sure("the guest has the wheel", on.guest(1).hero.car === ship.car);
    on.sure("it ran into the small one", small.damage > 0);
    on.wish(1);
    on.does(1, "Let go");
    on.run(0.4);
    on.sure("they step on its deck", on.guest(1).hero.car === null && on.guest(1).hero.h > 5);

    // The owner walks through the opening at the ladder, and falls in the water.
    lands(on, door, 0, ship.toMap(LADDER.a, HULL.wide / 2 - 1), HULL.deck);
    on.wish(0, { toward: ship.car.dir + Math.PI / 2, push: 1 });
    on.until("in the water", 1.5, () => on.guest(0).hero.swims === true);
    on.wish(0);
    const many = rounds.ships(on.room.live.time).length;
    for (const n of [0, 1]) on.put(n, on.spot.x + n * 3, on.spot.y);
    on.until("no real ship any more", 1.5, () => ships.all.length === 0);
    on.run(0.2);
    on.sure("it is on its round again", rounds.ships(on.room.live.time).length === many + 1);
  },
};
