/**
 * Who is here: who looks at a spot from the closest by, who sits in which car and whether one more fits, and what a car was before. Also
 * what somebody earns, for a jump or for all that they broke at once, and the bag with cash that they leave. How a combo pays is in
 * `play/combo.ts`. No screen.
 */
import { seatsIn } from "../../drive/vehicles";
import type { Body } from "../../traffic/flow";
import { isTank } from "../army";
import { jumpOf, type Hit } from "../combo";
import type { BagMark, Drop } from "../drop";
import { placeOf, tuneOf } from "../garage";
import { carOf, type Guest } from "../guest";
import type { Loose } from "../loose";
import { CLOSE, type Nearby } from "../nearby";
import { PLAIN, type Tune } from "../tuning";
import { raised } from "../upgrades";
import type { Town } from "../town";



  /** Whoever looks at a spot from the closest by. */
  export function closest(town: Town, x: number, y: number): { guest: Guest; far: number } | null {
    let best: { guest: Guest; far: number } | null = null;
    for (const guest of town.guests) {
      const at = guest.focus();
      const far = Math.hypot(at.x - x, at.y - y);
      if (!best || far < best.far) best = { guest, far };
    }
    return best;
  }
  /** What stands round a spot, when somebody is close enough to know. */
  export function nearTo(town: Town, x: number, y: number): Nearby | null {
    return town.closest(x, y)?.guest.near ?? null;
  }
  /** The same for an explosion that reaches so far: that can be a street away from whoever caused it (feedback 274). */
  export function roundOf(town: Town, x: number, y: number, reach: number): Nearby | null {
    const best = town.closest(x, y);
    if (!best) return null;
    const { near } = best.guest;
    if (Math.hypot(near.x - x, near.y - y) + reach < CLOSE) return near;
    town.far ??= town.stands.watch();
    town.far.look(x, y);
    return town.far;
  }
  /** The same for the police. */
  export function around(town: Town, x: number, y: number): Nearby | null {
    return town.nearTo(x, y);
  }
  /** The loose car that something in the traffic became. */
  export function looseFrom(town: Town, b: Body): Loose | null {
    return town.known.get(town.refOf(b)) ?? null;
  }
  export function driverOf(town: Town, car: Loose): Guest | null {
    return town.guests.find((g) => g.hero.car === car) ?? null;
  }
  /** Whether that is what this car was before it came loose: see `Loose.from`. */
  export function cameFrom(town: Town, car: Loose, name: string): boolean {
    return car.from === name;
  }
  /** Whether its driver says where it is, so a deck does not carry it along. */
  export function tellsWhere(town: Town, car: Loose): boolean {
    return town.driverOf(car) !== null;
  }
  /** The loose car with this number. */
  export function numbered(town: Town, id: number): Loose | null {
    return town.loose.find((c) => c.id === id) ?? null;
  }
  /** Whether somebody who plays sits in it beside or behind the driver. */
  export function hasPassenger(town: Town, car: Loose): boolean {
    return town.guests.some((g) => g.hero.rides === car);
  }
  /** Whether one more player fits in it. */
  export function hasSeat(town: Town, car: Loose): boolean {
    // Nobody gets in with the police of their own free will, and a cash van is locked. But a tank has a hatch on top.
    if ((town.police.has(car) && !isTank(car)) || town.jobs.has(car)) return false;
    if (town.jobs.locked !== 0 && town.jobs.locked === car.id) return false;
    return town.guests.filter((g) => carOf(g.hero) === car).length < seatsIn(car.vehicle);
  }
  /** Whether other players sit in it, and this one does not. */
  export function holdsOthers(town: Town, car: Loose, than: Guest): boolean {
    const seats = town.guests.filter((g) => carOf(g.hero) === car);
    return seats.length > 0 && !seats.includes(than);
  }
  /** Friendly fire is off, and this one would break a car with other players in it. */
  export function spares(town: Town, car: Loose, by: Guest | null): boolean {
    return !town.friendlyFire && by !== null && town.holdsOthers(car, by);
  }
  /** They sit down beside whoever drives it. */
  export function rideAlong(town: Town, who: Guest, car: Loose) {
    who.hero.rides = car;
  }
  /** Nobody can sit in it any more. */
  export function putOut(town: Town, car: Loose) {
    for (const { hero } of town.guests) if (hero.rides === car) hero.rides = null;
  }
  /** On a hook, or in the hands of a buyer. */
  export function isHeld(town: Town, c: Loose): boolean {
    return town.dealers.has(c) || town.guests.some((g) => g.holds(c));
  }
  /** Money for who did it. When there is only one, it was them. `found`: somebody else earned it before. */
  export function earn(town: Town, who: Guest | null, much: number, x: number, y: number, found = false) {
    const to = who ?? (town.guests.length === 1 ? town.guests[0] : null);
    // Whoever lies there earns nothing, also not from what still explodes because of them (feedback 170).
    if (!to || to.police || to.helpless) return;
    to.earned(much, found);
    town.show({ kind: "money", x, y, h: 0, size: much });
  }

  /**
   * All they have on them falls there, in a bag (row 342): they put it down, or `lost`, because nobody helped them up. It
   * remembers whose it was.
   */
  export function leaveBag(town: Town, who: Guest, much: number, x: number, y: number, _lost = false) {
    if (much <= 0) return;
    const { shop, away, hero } = who;
    // On a train or a platform nobody could go back for it, so there it ends up on the street.
    const under = away && shop === 0;
    const at = under ? { ...town.ground.pavement(x, y), h: 0 } : { x, y, h: hero.h };
    town.supplies.drop("cash", at, { much, shop, of: who, whose: who.id });
  }
  /** They pick up this bag. */
  export function grab(town: Town, who: Guest, bag: Drop) {
    town.supplies.grab(who, bag.id);
  }
  /** Where all the bags lie, for the maps and for Navigate: everybody knows of them, however far. */
  export function bags(town: Town): readonly BagMark[] {
    return town.supplies.bagsFor(town.guests[0]);
  }
  /** What was built into a car of the team. Any other car has nothing. */
  export function tuned(town: Town, { from }: Loose): Tune {
    const place = placeOf(from);
    return place < 0 ? PLAIN : tuneOf(town.garage?.places[place]);
  }
  /** Money for what somebody broke, or for who they hurt. All of it at once is one amount. */
  export function harms(town: Town, by: Guest | null, hits: Hit | readonly Hit[], x: number, y: number) {
    const who = by ?? (town.guests.length === 1 ? (town.guests[0] ?? null) : null);
    if (!who || who.police || who.helpless) return;
    const area = town.flow.finder.areaAt(x, y);
    const all = "what" in hits ? [hits] : hits;
    for (const hit of all) if (hit.who) who.kills?.(hit.who);
    const name = area ? `${area.island} ${area.name}` : "";
    const gain = town.combos.pays(who, all, town.now, who.law?.heat ?? 0, name);
    const much = raised(gain.much, town.steps?.damage ?? 0);
    if (much <= 0) return;
    town.earn(who, much, x, y);
    who.gains?.({ ...gain, much }, x, y);
  }
  /** Their car was in the air for so many seconds, and has all its wheels on the ground again. */
  export function jumped(town: Town, by: Guest, seconds: number) {
    const hit = jumpOf(seconds);
    if (hit) town.harms(by, hit, by.hero.x, by.hero.y);
  }
