/**
 * Over things on foot. A guest climbs a fence with barbed wire, that cuts them, while a friend jumps off an elevated station onto the
 * street and then finds a hedge that nobody climbs. After that the two of them are halfway over a low fence five times when something
 * else happens.
 *
 * They always look along the fence or the platform, as with a mouse. So only the way they walk says that they want over it.
 */
import type { City } from "../door";
import { type Door, EMPTY, PLAIN, type Scene, type Stage } from "../kit";
import { must } from "./moves";

/** Metres that have to be free before and behind a fence, and from which they walk up to it. */
const [ROOM, BEFORE] = [5, 1.2];
/** A station on legs with a platform on each side, and where on it the friend begins: a step from the edge over the street. */
const [ISLAND, STOP, ALONG, ASIDE] = [1, 2, 20, 6.4] as const;

/** The middle of the first fence of this kind with open ground on both sides, and which way over it. */
function fenceOf(city: City, { fencesOf, Finder }: Door, name: string) {
  const fences = fencesOf(city);
  const finder = new Finder(city);
  const isFree = (x: number, y: number) => {
    const around = [x - ROOM, y - ROOM, x + ROOM, y + ROOM] as const;
    return finder.housesIn(...around).size === 0 && [...fences.near(...around)].length === 1;
  };
  for (const f of fences.all) {
    if (f.kind.name !== name || f.long < 6) continue;
    const at = ((Math.floor(f.count / 2) + 0.5) * f.long) / f.count;
    const [x, y] = [f.x + f.dx * at, f.y + f.dy * at];
    const { climb, half } = f.kind;
    if (isFree(x, y))
      return { x, y, nx: -f.dy, ny: f.dx, way: Math.atan2(f.dx, -f.dy), climb, half };
  }
  throw new Error(`No ${name} with room on both sides`);
}
type Spot = ReturnType<typeof fenceOf>;

/** Somebody walks up to it, and looks along it. */
function goesTo(on: Stage, n: number, { x, y, nx, ny, way, half }: Spot) {
  on.put(n, x - nx * (BEFORE + half), y - ny * (BEFORE + half));
  on.wish(n, { toward: way, push: 0.7, aim: way + Math.PI / 2, exact: true });
}
function climbs(on: Stage, n: number, spot: Spot) {
  const me = on.me(n);
  goesTo(on, n, spot);
  on.until(`player ${n} stands against the fence`, 2, () => me.canClimb());
  const { dx, dy } = me.hero;
  on.sure("and looks along it", Math.abs(dx * spot.nx + dy * spot.ny) < 0.1);
  on.sure("they climb it", me.climbOver() && !me.canClimb());
}
/** They hang on it, and then that is over, before they are on the other side. */
function halfway(on: Stage, n: number, spot: Spot, what: string, stops: () => void) {
  const me = on.me(n);
  climbs(on, n, spot);
  on.run(0.2);
  on.sure("on the fence", me.above > 0 && me.climbPart !== null);
  on.wish(n);
  stops();
  on.until(`${what}, and not on it any more`, 0.2, () => me.above === 0 && me.climbPart === null);
}

export const OVER: Scene = {
  name: "road/over",
  players: 2,
  world: { ...PLAIN, "transit-mix": "express", ...EMPTY },
  from: (city, door) => fenceOf(city, door, "barbed"),
  play(on, door) {
    const { blowsOf, onMap, onPlatform, wayOf } = door;
    const { city } = on;
    const [me, friend] = [on.me(1), on.me(0)];
    const [barbed, low] = [fenceOf(city, door, "barbed"), fenceOf(city, door, "picket")];
    const hedge = fenceOf(city, door, "thick");
    on.sure("a hedge that nobody climbs", hedge.climb === 0);
    const station = must(
      "elevated station",
      city.islands[ISLAND]?.transit.stations.find((s) => s.stop === STOP && s.rails > 0),
    );
    onPlatform(friend, ISLAND, station, ALONG, ASIDE);
    const [ex, ey] = onMap(station, ALONG, ASIDE + 5);
    const out = Math.atan2(ey - friend.hero.y, ex - friend.hero.x);
    on.sure("not yet at the edge", !friend.canLeap());
    on.wish(0, { toward: out, push: 0.8, aim: out + Math.PI / 2, exact: true });

    climbs(on, 1, barbed);
    // Whoever hangs on a fence has no hand free.
    const blows = blowsOf(me);
    on.wish(1, { fire: true });
    on.until("the friend stands at the edge", 2, () => friend.canLeap());
    on.wish(0);
    on.sure("they never walk off it", wayOf(friend) === "floor");
    on.sure("they jump", friend.climbOver() && wayOf(friend) === "street");
    on.until("the guest is on top", 4, () => me.above > 2);
    on.sure("and hit nobody up there", blowsOf(me) === blows);
    on.wish(1);
    on.until("the friend is on their feet", 3, () => friend.hero.down <= 0 && friend.hero.z <= 0);
    on.sure("that hurt, but not much", friend.vitals.health < 95 && friend.vitals.health > 35);
    goesTo(on, 0, hedge);
    on.until("the guest is on the other side", 4, () => me.climbPart === null);
    on.sure("it cut them", me.vitals.health < 100 && me.above === 0);
    const past = () => (friend.hero.x - hedge.x) * hedge.nx + (friend.hero.y - hedge.y) * hedge.ny;
    on.until("the friend stands against the hedge", 2, () => past() > -hedge.half - 0.3);
    on.sure("and cannot climb that", !friend.canClimb() && !friend.climbOver());
    on.wish(0);

    // Each of these reaches one reset, and no other one does the same a moment later: `sent`, `hero.z > 0` and `sits` in `World.move`,
    // `letsGo`, and `collapse`. The one of a new day (`dawn`) nobody can see here: that puts them metres away, so it is `sent` too.
    halfway(on, 1, low, "somewhere else", () => on.put(1, barbed.x, barbed.y + 3));
    halfway(on, 1, low, "knocked off it", () => me.mugged(35, low.nx * -4, low.ny * -4, "friend"));
    on.sure("they are still up", !me.helpless);
    // A car right behind them. They get in from the fence.
    const back = (far: number) => [low.x - low.nx * far, low.y - low.ny * far] as const;
    const car = on.car("merrow", ...back(2.8), low.way + Math.PI / 2);
    halfway(on, 1, low, "in a car", () => on.does(1, `Steal ${car.vehicle.label}`));
    on.sure("at the wheel", me.hero.car !== null && me.leave());
    // As the town says it when they are at the station. In the car of the police they would sit, and that is another reset.
    halfway(on, 0, low, "in a cell", () => on.guest(0).jailed());
    halfway(on, 1, low, "on the ground", () => me.hurt(200));
    on.sure("they went down", me.helpless && friend.arrested);
    on.run(0.3);
  },
};
