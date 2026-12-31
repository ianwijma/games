/**
 * From one floor to another. The owner takes the lift of a high building up and down again. Meanwhile a guest is on an escalator of a
 * mall: they walk back off it, let it carry them up, and walk up the next one. At the end somebody sends the owner away out of the lift.
 */
import type { City } from "../door";
import type { Door, Scene, Stage } from "../kit";
import { first, QUIET, stands } from "./ways";

/** The street floor of every high building that you can walk through. */
function* lobbiesOf(city: City, { Finder, levelsOf, towerOf }: Door) {
  for (const h of new Finder(city).everyHouse()) {
    const tower = towerOf(city, h);
    if (tower && tower.levels > 2) yield* levelsOf(tower).slice(0, 1);
  }
}
const withLift = (city: City, door: Door) =>
  first("lift", lobbiesOf(city, door), (u) => {
    return u.mall?.hotel !== undefined && door.roomOf(u).halls?.cabin !== undefined;
  });
const withEscalator = (city: City, door: Door) =>
  first("escalator", lobbiesOf(city, door), (u) => {
    const { lifts = [], cabin } = door.roomOf(u).halls ?? {};
    return !cabin && lifts.some((l) => l.to === 1 && !l.stairs);
  });
/** Right before the way up from the floor they are on. Gives which way it goes. */
function beforeWayUp(on: Stage, door: Door, n: number): number {
  const { inside } = on.me(n);
  const level = inside?.unit.mall?.level ?? 0;
  const lift = inside?.room.halls?.lifts.find((l) => l.to === level + 1);
  if (!inside || !lift) throw new Error("There is no way up here");
  stands(on, door, n, inside.unit, { a: lift.a - lift.da * 0.6, b: lift.b });
  const [dx, dy] = inside.wayOnMap(lift.da, 0);
  return Math.atan2(dy, dx);
}

export const FLOORS: Scene = {
  name: "indoors/floors",
  players: 2,
  world: QUIET,
  from(city, door) {
    const lobby = withLift(city, door);
    const [x, y] = door.onMapOf(lobby, door.roomOf(lobby).door, -2);
    return { x, y };
  },
  play(on, door) {
    const [lobby, mall] = [withLift(on.city, door), withEscalator(on.city, door)];
    const c = door.roomOf(lobby).halls?.cabin;
    if (!c) return on.sure("a lift", false);
    on.put(1, ...door.onMapOf(mall, door.roomOf(mall).door, -2));
    on.until("both of them are ready", 1, () => {
      return on.me(0).shops.has(lobby.key) && on.me(1).shops.has(mall.key);
    });
    const [owner, guest] = [on.me(0), on.me(1)];
    const levelOf = (n: number) => on.me(n).inside?.unit.mall?.level;
    const chooses = (name: string) =>
      owner.buy(owner.offer()?.goods.findIndex((g) => g.name === name) ?? -1);

    stands(on, door, 0, lobby, { a: (c.a0 + c.a1) / 2, b: (c.b0 + c.b1) / 2 });
    door.goesIn(guest, mall);
    let up = beforeWayUp(on, door, 1);
    on.run(0.1);
    on.sure("the owner goes to the third floor", chooses("Floor 3"));
    on.wish(1, { toward: up, push: 0.6 });
    on.until("the guest on the escalator", 1, () => guest.between !== null);
    on.sure("nothing for sale in a lift that moves", owner.offer() === null);
    on.run(0.4);
    // Off it again, back to where they came from.
    on.wish(1, { toward: up + Math.PI, push: 1 });
    on.until("the guest off it again", 2, () => guest.between === null);
    on.sure("still on the street floor", levelOf(1) === 0);
    up = beforeWayUp(on, door, 1);
    on.wish(1, { toward: up, push: 0.6 });
    on.until("on it once more", 1, () => guest.between !== null);
    // Now it carries them.
    on.wish(1);
    on.until("the owner on the third floor", 4, () => levelOf(0) === 2 && owner.between === null);
    on.sure("the owner goes back", chooses("Lobby"));
    on.until("the guest on the next floor", 8, () => levelOf(1) === 1 && guest.between === null);
    // Up the next one they walk along with it.
    up = beforeWayUp(on, door, 1);
    on.wish(1, { toward: up, push: 1 });
    on.until("on the second escalator", 1, () => guest.between !== null);
    on.until("the owner in the lobby", 2, () => levelOf(0) === 0 && owner.between === null);
    on.sure("the owner goes up again", chooses("Floor 2"));
    on.run(0.3);
    // Whoever is somewhere else is not in a lift any more.
    owner.send({ x: on.spot.x, y: on.spot.y });
    on.run(0.1);
    on.sure("the owner is on the street", owner.inside === null && owner.between === null);
    on.until("the guest on the third floor", 5, () => levelOf(1) === 2 && guest.between === null);
    on.wish(1);
    on.run(0.2);
  },
};
