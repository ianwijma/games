/**
 * Over things on foot. A guest climbs a fence with barbed wire, that cuts them, while a friend jumps off an elevated station onto the
 * street and then finds a hedge that nobody climbs. After that the guest is halfway over a low fence five times when something else
 * happens. Meanwhile the wire is too much for the friend. Somebody helps them up, and they are halfway over the low one when they are
 * in a cell.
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

/**
 * What the game would say if something else were so too, one thing at a time: `[what, of whom, how]`. No time passes and all is put
 * back, so nothing else comes of it.
 */
type Ifs = readonly (readonly [what: string, of: object, so: object])[];
function neverIf(on: Stage, can: () => boolean, all: Ifs) {
  on.sure("they can, as it is", can());
  for (const [what, of, so] of all) {
    const was = Object.fromEntries(Object.keys(so).map((k) => [k, Reflect.get(of, k)]));
    Object.assign(of, so);
    const could = can();
    Object.assign(of, was);
    on.sure(`not ${what}`, !could);
  }
  on.sure("they still can", can());
}

/** Somebody walks up to it, and looks along it. */
function goesTo(on: Stage, n: number, { x, y, nx, ny, way, half }: Spot) {
  on.put(n, x - nx * (BEFORE + half), y - ny * (BEFORE + half));
  walks(on, n, way);
}
/** `off` and `looks`: so many radians beside the way over it they walk and look. */
const walks = (on: Stage, n: number, way: number, off = 0, looks = Math.PI / 2) =>
  on.wish(n, { toward: way + off, push: 0.7, aim: way + looks, exact: true });
function standsAt(on: Stage, n: number, spot: Spot) {
  const me = on.me(n);
  goesTo(on, n, spot);
  on.until(`player ${n} stands against the fence`, 2, () => me.canClimb());
  const { dx, dy } = me.hero;
  on.sure("and looks along it", Math.abs(dx * spot.nx + dy * spot.ny) < 0.1);
}
function climbs(on: Stage, n: number, spot: Spot) {
  const me = on.me(n);
  standsAt(on, n, spot);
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
    // For later: it stands right behind them at the low fence.
    const back = (far: number) => [low.x - low.nx * far, low.y - low.ny * far] as const;
    const car = on.car("merrow", ...back(2.8), low.way + Math.PI / 2);
    const station = must(
      "elevated station",
      city.islands[ISLAND]?.transit.stations.find((s) => s.stop === STOP && s.rails > 0),
    );
    onPlatform(friend, ISLAND, station, ALONG, ASIDE);
    const [ex, ey] = onMap(station, ALONG, ASIDE + 5);
    const out = Math.atan2(ey - friend.hero.y, ex - friend.hero.x);
    on.sure("not yet at the edge", !friend.canLeap());
    on.wish(0, { toward: out, push: 0.8, aim: out + Math.PI / 2, exact: true });

    standsAt(on, 1, barbed);
    const canClimb = () => me.canClimb();
    neverIf(on, canClimb, [
      ["from a bridge over it", me.hero, { h: 1.5 }],
      ["while they fall", me.hero, { z: 0.7 }],
      ["while they lie there", me.hero, { down: 0.5 }],
      ["while they swim", me.hero, { swims: true }],
      ["out of a car", me.hero, { rides: car }],
      ["in a station", must("way to travel", me.travels), { now: friend.travels?.now }],
      ["out of a crane", me.machines, { run: {} }],
    ]);
    // More along it than against it.
    walks(on, 1, barbed.way, 1.16);
    on.run(0.05);
    on.sure("not when they walk along it", !me.canClimb());
    walks(on, 1, barbed.way, Math.PI / 2, 0);
    on.run(0.05);
    on.sure("but they can when they look over it then", me.canClimb());
    walks(on, 1, barbed.way, Math.PI);
    on.run(0.05);
    on.sure("not when they walk away from it", !me.canClimb());
    climbs(on, 1, barbed);
    // Whoever hangs on a fence has no hand free.
    const blows = blowsOf(me);
    on.wish(1, { fire: true });

    const canLeap = () => friend.canLeap();
    on.until("the friend stands at the edge", 2, canLeap);
    walks(on, 0, out, Math.PI / 2, 0);
    on.run(0.05);
    on.sure("and there when they walk along it and look down", canLeap());
    on.wish(0);
    on.sure("they never walk off it", wayOf(friend) === "floor");
    // No station of this city has a house right against it, so that one is put there by hand.
    const { x, y } = friend.hero;
    const house = { x: x + Math.cos(out) * 2.6, y: y + Math.sin(out) * 2.6, dir: 0 };
    const wall = { ...house, long: 1, wide: 1, vx: 0, vy: 0, spin: 0, mass: 0 };
    neverIf(on, canLeap, [
      ["while they fall", friend.hero, { z: 0.7 }],
      ["while they lie there", friend.hero, { down: 0.5 }],
      ["when the police have them", friend, { arrested: true }],
      ["against a house", friend.near, { walls: [wall] }],
    ]);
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

    // They have so little left that the wire is the last bit.
    friend.vitals.health = 2;
    climbs(on, 0, barbed);
    on.wish(0);
    // Each of these reaches one reset, and no other one does the same a moment later: `sent`, `hero.z > 0` and `sits` in `World.move`,
    // `dawn`, `collapse` and `letsGo`. A real new day puts them metres away, and then it is `sent` as well. So here it begins close by.
    halfway(on, 1, low, "somewhere else", () => on.put(1, barbed.x, barbed.y + 8));
    halfway(on, 1, low, "knocked off it", () => me.mugged(35, low.nx * -4, low.ny * -4, "friend"));
    on.sure("they are still up", !me.helpless);
    // They get in from the fence.
    halfway(on, 1, low, "in a car", () => on.does(1, `Steal ${car.vehicle.label}`));
    on.sure("at the wheel", me.hero.car !== null && me.leave());
    halfway(on, 1, low, "a new day close by", () => me.dawn(...back(3)));
    climbs(on, 1, low);
    on.until("over the low one", 1, () => me.climbPart === null);
    on.sure("which cuts nobody", me.vitals.health === 100);
    halfway(on, 1, low, "on the ground", () => me.hurt(200));
    on.sure("they went down", me.helpless);

    on.until("the wire was the last bit", 4, () => friend.helpless);
    on.sure("and it says so", friend.how === "wire");
    friend.getUp();
    // As the town says it when they are at the station. In the car of the police they would sit, and that is another reset.
    halfway(on, 0, low, "in a cell", () => on.guest(0).jailed());
    on.sure("caught", friend.arrested);
    on.run(0.3);
  },
};
