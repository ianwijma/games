/**
 * A warehouse. A guest opens its big door from inside, by the chain, and the owner sees that from the street. Then the owner drives in,
 * and into what stands there.
 */
import type { Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

export const WAREHOUSE: Scene = {
  name: "indoors/warehouse",
  players: 2,
  world: QUIET,
  from(city, { onMapOf, roomOf, warehousesOf }) {
    const hall = first("warehouse", warehousesOf(city));
    const [x, y] = onMapOf(hall, roomOf(hall).halls?.depot?.chain.a ?? 0, -4);
    return { x, y };
  },
  play(on, door) {
    const hall = first("warehouse", door.warehousesOf(on.city));
    const depot = door.roomOf(hall).halls?.depot;
    if (!depot) return on.sure("a big door", false);
    const { chain, gate } = depot;
    const { dir } = door.outside(hall, 1);
    const [x, y] = door.onMapOf(hall, (gate.a0 + gate.a1) / 2, -9);
    const van = on.car("mulligan", x, y, dir);
    on.put(0, x + Math.sin(dir) * (van.wide / 2 + 0.6), y - Math.cos(dir) * (van.wide / 2 + 0.6));
    on.run(0.4);
    on.does(0, `Steal ${van.vehicle.label}`);
    // Further into the hall the chain is out of reach.
    const inside = stands(on, door, 1, hall, { a: chain.a, b: chain.b + 4 });
    on.run(0.3);
    on.sure("nobody opens it from there", !on.me(1).openGate());
    stands(on, door, 1, hall, chain);
    on.run(0.3);
    on.does(1, "Open the big door");
    const { taken } = on.town.stands;
    const shut = on.town.stands.roomIn(hall).pieces.filter((p) => p.gate);
    on.until("a big door that is open", 1, () => shut.every((p) => taken.has(p.key)));
    const before = taken.size;
    stands(on, door, 1, hall, { a: chain.a, b: chain.b + 1 });
    on.wish(0, { gas: 1 });
    on.until("a van in the hall", 4, () => door.inUnit(hall, van.x, van.y).b > 3);
    // Into the shelves.
    on.wish(0, { gas: 1, turn: 1 });
    on.until("something in there that broke", 4, () => taken.size > before);
    on.wish(0, { hand: true });
    // And the guest goes at who works there, with a bat.
    const who = first("worker who stays there", inside.people, (p) => p.nerve?.does === "looks");
    const [dx, dy] = inside.wayOnMap(0, 1);
    const [px, py] = inside.toMap(who.a, who.b - 1.1);
    on.me(1).fight.give("bat");
    on.me(1).fight.take(door.numberOfArm("bat"));
    on.put(1, px, py);
    on.wish(1, { fire: true, aim: Math.atan2(dy, dx) });
    on.until("somebody on the floor", 1.5, () => who.down > 0);
    on.wish(1);
    on.run(1);
    on.sure(
      "who saw it does something",
      inside.people.some((p) => p.rush > 0 || p.nerve),
    );
  },
};
