/**
 * The loose cars and boats on a page: what is known of each, what it makes of the news about one, and where that is at a moment between two
 * messages. What the player touches moves by itself for a moment, and then slides to where the owner's device has it.
 *
 * All of them are in `cars` and `byId` of the page itself, because nearly everything that it does for the player looks there. So these are
 * functions, and no piece with a state of its own.
 */
import { hang, turnTo } from "../../drive/car";
import { giveHeft, tiltBetween } from "../../drive/heft";
import { FLEET, isBoat, isCargo } from "../../drive/vehicles";
import { hashText } from "../../map/num";
import { aimOf, MOST_AIMS } from "../../play/aimed";
import { badgeOf, PLACES } from "../../play/garage";
import type { Loose } from "../../play/loose";
import { fellIn } from "../../play/sinking";
import type { Town } from "../../play/town";
import { curve, mix, mixTurn, type Sample, Track } from "../../play/track";
import { wishOf } from "../../play/wished";
import { isNewer } from "../wire";
import type { NearCar } from "../wire/near";
import type { AnyPage } from "./piece";

/** Seconds something the player touched moves by itself. */
export const OWN = 0.45;
/** Seconds to slide into the other version. */
const BLEND = 0.4;
/** Seconds a car they hit may wait for word from the owner's device. */
const PATIENCE = 2;
/** Seconds between two reports about pushing the same car. */
export const PUSH = 0.1;
/** How far down a wreck is that somebody only comes across later: see `Loose.sunk`. */
const LATE = 0.15;
/** What the cars of the team, those that somebody wants and those on somebody's list are called, by the hash of that. */
const BADGES = new Map(
  [
    ...Array.from({ length: PLACES }, (_, k) => badgeOf(k)),
    ...[0, 1, 2, 3, 4].map(wishOf),
    ...Array.from({ length: MOST_AIMS }, (_, n) => aimOf(n)),
  ].map((from) => [hashText(from) >>> 0, from] as const),
);

/** What a page knows of a loose car. */
export interface Followed {
  /** Its number there, or 0 as long as only this page knows of it. */
  id: number;
  track: Track<Sample & NearCar>;
  /** Until this moment it moves by itself. */
  own: number;
  /** Since when, and how far from the other version it was when that took over. */
  since: number;
  off: { x: number; y: number; dir: number };
  /** Which player drives it, and how many sit in it beside them. */
  driver: number | null;
  along: number;
  /** What it was before it came loose, as a hash of its name. 0: nothing. */
  was: number;
  /** When the last report about pushing it went out. */
  pushed: number;
  /** Another player drives it: when the two rammed each other here, and when the other page last said so. */
  rammed: number;
  told: number;
  /** When it said so for the first time in a while: that blow still has to come into sight here. */
  warned: number;
  /** Since when it moves by itself here because of that. */
  reeled: number;
  /** What the car of the player did to its speed, and that the other page does not know yet. */
  give: { dvx: number; dvy: number; dspin: number; hard: number };
  made: number;
  /** On somebody's hook or forks, or in the hands of a buyer. */
  held: boolean;
  /** An officer sits in it, and whether its lights are on. */
  police: NearCar["police"];
}
export const nothing = (): Followed["give"] => ({ dvx: 0, dvy: 0, dspin: 0, hard: 0 });

/** One that nothing was heard of yet. `shownAt`: the moment of the last picture. `own`: until then it moves by itself. */
export function followed(shownAt: number, own: number): Followed {
  const off = { x: 0, y: 0, dir: 0 };
  const track = new Track<Sample & NearCar>();
  const since = Number.NEGATIVE_INFINITY;
  const made = Number.isNaN(shownAt) ? 0 : shownAt;
  const nobody = { driver: null, along: 0, held: false, police: null };
  const blows = { pushed: -9, rammed: -9, told: -9, warned: -9, reeled: -9, give: nothing() };
  return { id: 0, track, own, since, off, was: 0, made, ...blows, ...nobody };
}

/** The page, as its cars need it. */
export type CarPage = AnyPage & {
  readonly cars: Map<Loose, Followed>;
  readonly byId: Map<number, Loose>;
  /** One as the town makes it, that nothing is known of yet. */
  puts(...given: Parameters<Town["free"]>): Loose;
};

/** The news about one of them. */
export function hearsCar(page: CarPage, t: number, c: NearCar) {
  const { cars, byId, shownAt } = page;
  let car = byId.get(c.id);
  /** How much damage it had here until now. */
  const was = car?.damage ?? null;
  if (car && c.look && car.vehicle !== FLEET[c.look.vehicle]) {
    // An owner's device that began again gave this number to another car.
    if (page.me?.hero.car === car) {
      (cars.get(car) as Followed).id = 0;
      byId.delete(c.id);
    } else page.remove(car);
    car = undefined;
  }
  if (!car) {
    if (!c.look) return;
    const { was, vehicle, colour, dice, aboard } = c.look;
    // One they hit or took themselves is here already.
    for (const [own, f] of cars) {
      if (f.id === 0 && was !== 0 && hashText(own.from) === was) car = own;
    }
    if (!car) {
      const v = FLEET[vehicle];
      if (!v) return;
      // Of the cars of the team they know whose they are: nobody buys those.
      car = page.puts(v, colour, dice, c.x, c.y, c.dir, BADGES.get(was) ?? "");
      const f = followed(shownAt, Number.NEGATIVE_INFINITY);
      const drove = was !== 0 && page.traffic.outOf(was);
      if (drove) {
        // Until now it drove here, a bit behind the messages. From that spot it slides on.
        Object.assign(car, { x: drove.fx, y: drove.fy, dir: Math.atan2(drove.dy, drove.dx) });
        f.own = shownAt;
      }
      if (c.look.trailer) hang(car, c.look.trailer, c.trailer?.dir ?? c.dir);
      // It exploded before they came here.
      if (c.damage > 99 && isBoat(car)) car.sunk = LATE;
      cars.set(car, f);
    }
    car.aboard = [];
    car.driven = aboard > 0;
    Object.assign(cars.get(car) as Followed, { id: c.id, was });
    byId.set(c.id, car);
  }
  // Some of them can have fallen overboard since they heard of it.
  if (c.look) {
    [car.driven, car.mates] = [c.look.aboard > 0, c.look.mates];
    page.systems.boats.holds(car, c.look.moor);
  }
  const f = cars.get(car) as Followed;
  [f.driver, f.along, f.police] = [c.driver, c.along, c.police];
  if (c.look) car.colour = c.look.colour;
  // Somebody put something on its trailer, or took it off.
  const { trailer: kind = null, dice = car.dice } = c.look ?? {};
  if (kind && car.trailer && car.trailer.kind !== kind) {
    hang(car, kind, car.trailer.dir);
    car.dice = dice;
    packs(page, car.trailer);
  }
  // What they just let go of falls here already, before the town has heard of it.
  f.held = c.held && !(f.own > shownAt);
  f.track.add({ ...c, t });
  const mine = page.me?.hero.car === car;
  // Their own dents they know first, but not those that others make, nor that somebody hosed it down.
  const damage = c.damage > 99 ? 100 : c.damage;
  const better = isNewer(c.mends, car.mends & 255);
  car.damage = mine && !better ? Math.max(car.damage, damage) : c.damage;
  // The town says when it drove over spikes. Here it can be mended already.
  if (!mine || !isNewer(car.mends & 255, c.mends)) car.flat = c.flat;
  if (!mine || better) car.mends = c.mends;
  car.load = c.load;
  // Their own can be in the water here already, before the town has heard of it.
  if (!fellIn(car)) {
    car.fuse = c.fuse ? Math.min(car.fuse, 9) : c.damage > 99 ? -2 : Number.POSITIVE_INFINITY;
    car.doused = c.doused;
    page.depths.hears(car, c, was, LATE);
  }
  if (mine) return;
  [car.braking, car.burst, car.locks, car.dim] = [c.braking, c.burst, c.locks, c.dim];
  if (!c.trailer) car.trailer = null;
  else if (!car.trailer && c.look?.trailer) hang(car, c.look.trailer, c.trailer.dir);
}
/** What they just let go of above it falls here by itself still. In the town it is a part of the trailer already. */
function packs(page: CarPage, { x, y }: { x: number; y: number }) {
  for (const [o, { own }] of [...page.cars]) {
    const falls = isCargo(o.vehicle) && own > page.shownAt;
    if (falls && Math.hypot(o.x - x, o.y - y) < 4) page.remove(o);
  }
}

/** Where one of them is now. What was not in the last message before that, at `known`, is gone. */
export function rolls(page: CarPage, car: Loose, f: Followed, now: number, known: number) {
  if (f.give.hard > 0 && page.now - f.pushed >= PUSH) passesOn(page, car, f);
  if (page.me?.hero.car === car || f.own > now || page.systems.dealers.holds(car)) return;
  if (page.me?.holds(car)) return;
  const last = f.track.last;
  if (!last || (last.t < known && f.id > 0)) {
    if (f.id > 0 || now - f.made > PATIENCE) page.remove(car);
    return;
  }
  const at = f.track.at(now);
  if (!at) return;
  const { part } = at;
  const { ships } = page.systems;
  const [a, b] = [ships.afloat(at.a, now), ships.afloat(at.b, now)];
  const t = Math.min(part, 2.5);
  const inside = Math.min(1, t);
  const long = Math.max(0.01, b.t - a.t);
  const [x, y] = [curve(a.x, a.vx, b.x, b.vx, t, long), curve(a.y, a.vy, b.y, b.vy, t, long)];
  const dir = mixTurn(a.dir, b.dir, inside);
  if (f.own !== Number.NEGATIVE_INFINITY) {
    // It moved by itself until now. From there it slides into the other version.
    f.off = { x: car.x - x, y: car.y - y, dir: mixTurn(dir, car.dir, 1) - dir };
    [f.since, f.own] = [now, Number.NEGATIVE_INFINITY];
  }
  const left = Math.max(0, 1 - (now - f.since) / BLEND) ** 2;
  car.x = x + f.off.x * left;
  car.y = y + f.off.y * left;
  car.dir = dir + f.off.dir * left;
  [car.vx, car.vy] = [mix(a.vx, b.vx, inside), mix(a.vy, b.vy, inside)];
  [car.spin, car.h] = [b.spin, mix(a.h, b.h, inside)];
  car.arm = b.arm === null ? undefined : turnTo(0, mixTurn(a.arm ?? b.arm, b.arm, inside));
  const tilt = tiltBetween([a.tilt, a.dir], [b.tilt, b.dir], inside);
  if (tilt) giveHeft(car, tilt);
  else car.heft = null;
  if (car.trailer && a.trailer && b.trailer) {
    const { trailer } = car;
    trailer.x = mix(a.trailer.x, b.trailer.x, inside) + f.off.x * left;
    trailer.y = mix(a.trailer.y, b.trailer.y, inside) + f.off.y * left;
    trailer.dir = mixTurn(a.trailer.dir, b.trailer.dir, inside);
  }
}
/** Tells what their car did to one that another player drives. A long push goes in small pieces. */
export function passesOn(page: CarPage, car: Loose, f: Followed) {
  const { dvx, dvy, dspin, hard } = f.give;
  f.pushed = page.now;
  f.give = nothing();
  if (Math.hypot(dvx, dvy) + Math.abs(dspin) < 0.05) return;
  page.send(["ram", page.refTo(car), dvx, dvy, dspin, hard]);
}
