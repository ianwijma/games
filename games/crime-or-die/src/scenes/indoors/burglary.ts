/**
 * Breaking into the rooms of a motel. The owner rents one at the desk and goes through another one, and meanwhile a guest kicks a
 * door in and picks a lock.
 */
import type { City } from "../door";
import type { Door, Scene } from "../kit";
import { first, QUIET, stands } from "./ways";

/** Its rooms are on the street floor, so nobody needs a lift. */
function* lobbiesOf(city: City, { Finder, levelsOf, towerOf }: Door) {
  for (const h of new Finder(city).everyHouse()) {
    const tower = towerOf(city, h);
    if (tower?.hotel) yield* levelsOf(tower).slice(0, 1);
  }
}
const motelIn = (city: City, door: Door) =>
  first("motel", lobbiesOf(city, door), (u) => {
    return (door.roomOf(u).halls?.locks ?? []).filter((l) => !l.open).length > 5;
  });

export const BURGLARY: Scene = {
  name: "indoors/burglary",
  players: 2,
  world: QUIET,
  from(city, door) {
    const motel = motelIn(city, door);
    const [x, y] = door.onMapOf(motel, door.roomOf(motel).door, -2);
    return { x, y };
  },
  play(on, door) {
    const motel = motelIn(on.city, door);
    const room = door.roomOf(motel);
    const shut = (room.halls?.locks ?? []).filter((l) => !l.open);
    const [kicked] = shut;
    // In this one somebody hears it, when it is the second room they go through. That is luck, and always the same.
    const picked = shut.find((l) => l.number === 104);
    const [desk] = room.tills;
    if (!kicked || !picked || !desk) return on.sure("two locked doors and a desk", false);
    on.room.live.police = "normal";
    on.run(0.5);
    const inside = stands(on, door, 1, motel, kicked.before);
    stands(on, door, 0, motel, desk.pay);
    on.run(0.3);
    const rents =
      on
        .me(0)
        .offer()
        ?.goods.findIndex((g) => g.does === "room") ?? -1;
    on.sure("the owner rents a room", on.me(0).buy(rents));
    // Whoever keeps walking against a door kicks it in.
    const [dx, dy] = inside.wayOnMap(kicked.before.da, kicked.before.db);
    on.wish(1, { toward: Math.atan2(dy, dx), push: 0.6 });
    stands(on, door, 0, motel, picked.before);
    on.wish(0, { help: true });
    on.until("a door that is kicked in", 3, () => inside.opened.get(kicked.number) === "kicked");
    on.until("a call to the police", 0.5, () => door.isSought(on.town, on.guest(1)));
    on.wish(1, { help: true });
    stands(on, door, 1, motel, door.searchSpot(kicked));
    on.until("a room that they went through", 4, () => on.me(1).haul !== null);
    on.wish(1);
    on.until("a lock that is picked", 3, () => inside.isOpen(picked));
    on.sure("nobody heard the first room", !on.me(1).haul?.text.includes("police"));
    stands(on, door, 1, motel, door.searchSpot(picked));
    on.wish(0);
    on.wish(1, { help: true });
    on.until("the second room", 4, () => on.me(1).haul?.times === 2);
    on.sure("somebody heard that one", on.me(1).haul?.text.includes("police") === true);
    on.wish(1);
    on.run(0.3);
  },
};
