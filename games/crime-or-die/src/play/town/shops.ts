/**
 * People in shops, as the town knows them: how many blows somebody took and whether that pays again, who still lies there when somebody
 * comes in, and who walks in and out. Also who buys what somebody stole: a car, a load, or a thing out of a yard. What they pay is in
 * `play/dealers.ts`, and how people behave in a shop in `shops/inside.ts`. No screen.
 */
import { STEP } from "../../drive/car";
import type { Caller, Leaver } from "../../shops/comings";
import type { Company } from "../../shops/company";
import { HURT, Inside } from "../../shops/inside";
import type { Foe } from "../../shops/person";
import type { Pad } from "../dealers";
import { SHOP_FLOOR } from "../dolls";
import type { Guest } from "../guest";
import type { Kerb } from "../kerb";
import type { Loose } from "../loose";
import type { Shove } from "../shove";
import { TRUCK_NEAR, hasRoom, stockOf } from "../stock";
import { FORGETS, IN_A_ROW, PAYS_AGAIN } from "./blows";
import { PERSON } from "./rubble";
import type { Town } from "../town";



  /** Whether this one in that shop still lies there. */
  export function isFloored(town: Town, shop: number, n: number): boolean {
    return (town.brawls.get(`${shop}:${n}`)?.until ?? Number.NEGATIVE_INFINITY) > town.now;
  }
  /**
   * Counts a blow on somebody in a shop: whether they go down, and whether that is the second time in a row. The same
   * one does not pay twice in a row.
   */
  export function tally(town: Town, 
    shop: number,
    n: number,
    much: number,
    by: Guest | null,
    /** What kind of person that is, whether nobody gets up from this blow, and whether an explosion did it: see `fells`. */
    { who, hurts, blast = false }: { who: string; hurts: boolean; blast?: boolean },
  ): { down: boolean; again: boolean } {
    const { now } = town;
    if (town.brawls.size > 600) town.brawls.clear();
    const key = `${shop}:${n}`;
    const never = Number.NEGATIVE_INFINITY;
    const none = { bruises: 0, struck: never, paid: never, floored: never, until: never };
    const own = town.brawls.get(key) ?? none;
    town.brawls.set(key, own);
    if (now - own.struck > FORGETS) own.bruises = 0;
    [own.bruises, own.struck] = [own.bruises + much, now];
    if (own.bruises < 100) return { down: false, again: false };
    // In a casino everybody looks at that now, and not at the tables.
    if (by) town.casinos.scene(by);
    const again = now - own.floored < IN_A_ROW;
    [own.bruises, own.floored] = [0, now];
    if (hurts || again) own.until = now + HURT;
    if (by && now - own.paid > PAYS_AGAIN) {
      own.paid = now;
      const dead = hurts || again ? { who } : {};
      if (blast) town.fells(by, by.hero.x, by.hero.y, dead.who);
      else town.harms(by, { what: "person", much: PERSON, ...dead }, by.hero.x, by.hero.y);
    }
    return { down: true, again };
  }
  /** So that everybody who comes in finds them. */
  export function remembers(town: Town, shop: number, n: number) {
    const { now, fallen } = town;
    for (const [id, all] of fallen) if (all.every((o) => o.until < now)) fallen.delete(id);
    fallen.set(shop, [...(fallen.get(shop) ?? []), { n, until: now + HURT }]);
  }
  /** Somebody is about to see this shop for the first time. */
  export function opens(town: Town, place: Inside) {
    town.callers.opens(place);
    for (const { n, until } of town.fallen.get(place.id) ?? []) {
      if (until > town.now) place.lay(n, until - town.now);
    }
  }

  // --- In and out of a shop: see `callers.ts` ---

  /** On the page of `by` somebody went out of a door of this shop. */
  export function leaves(town: Town, by: Guest, place: Inside, who: Leaver) {
    town.callers.leaves(by, place.unit, who);
  }
  /** Somebody from the street is in the door of this shop. */
  export function welcomes(town: Town, shop: number, caller: Caller, door: number) {
    for (const g of town.guests) {
      const own = g.knows?.(shop);
      if (own instanceof Inside) own.comings.welcomes(caller, door);
    }
  }
  /** Everybody runs out of this shop, because of what happened there. `x, y`: who did that. */
  export function runsDry(town: Town, shop: number, x: number, y: number) {
    for (const g of town.guests) g.hearsOf?.(shop, x, y);
  }
  /** Glass flies into somebody in a shop: see `shards.ts`. */
  export function cut(town: Town, place: Company, n: number, much: number, blow: Shove, by: Guest | null) {
    const who = place.people[n]?.look.kind.name ?? "";
    const { down, again } = town.tally(place.id, n, much, by, {
      ...{ who, hurts: blow.hurts, blast: true },
    });
    if (down) town.remembers(place.id, n);
    town.brawled(place, n, down, { ...blow, hurts: blow.hurts || again });
  }
  /** A blow, a bullet or fire on somebody in a shop or a station. The people there live on every page by themselves. */
  export function brawl(town: Town, place: Company, n: number, much: number, blow: Shove, by: Guest) {
    by.offends?.(place, n);
    const who = place.people[n]?.look.kind.name ?? "";
    const { down, again } = town.tally(place.id, n, much, by, { who, hurts: blow.hurts });
    town.brawled(place, n, down, { ...blow, hurts: blow.hurts || again }, by.foeIn?.(place));
  }
  /** Shows what it did to them. `foe`: who did it, for who hits back. */
  export function brawled(town: Town, 
    place: Company,
    n: number,
    down: boolean,
    { vx, vy, hurts, burns }: Shove,
    foe: Foe | null = null,
  ) {
    const p = place.people[n];
    if (!p || p.down > 0) return;
    const { mess } = town;
    const [x, y] = place.toMap(p.a, p.b);
    const h = place.heightOf(p);
    if (down) {
      place.floor(n, vx, vy, hurts, burns, foe);
      town.splash(x, y, vx, vy, h);
      // A pool under them, also when it is not the first time.
      mess.gotUp(p);
      if (!hurts) return;
      const before = mess.floor;
      mess.floor = h;
      mess.rests(p, x + vx * 0.2, y + vy * 0.2);
      mess.floor = before;
      return;
    }
    place.stagger(n, vx, vy, foe);
    town.nick(x, y, vx, vy, h);
    mess.flinch(p);
    const [dx, dy] = place.wayOnMap(p.da, p.db);
    town.dolls.flinch(p, x, y, h + SHOP_FLOOR, dx, dy, vx, vy, place);
  }
  /** Whether a weapon of this one does something to that one. */
  export function reaches(town: Town, by: Guest | null, to: Guest): boolean {
    return town.friendlyFire || !by || by === to || by.police === true;
  }

  // --- Who buys what they stole ---

  /** Hands a car to a buyer. Who still sat in it gets out. Gives back what it pays, or null. */
  export function sell(town: Town, car: Loose, pad: Pad): number | null {
    const offer = town.dealers.offer(pad, car);
    if ("no" in offer || town.dealers.on(pad)) return null;
    while (car.aboard.length > 0) town.letOut(car, true);
    town.putOut(car);
    town.dealers.start(pad, car);
    return offer.price;
  }
  /** They put this thing out of a yard on that truck (L7). False: it does not go. */
  export function loadsUp(town: Town, by: Guest, k: Kerb, car: Loose): boolean {
    const near = Math.hypot(car.x - k.x, car.y - k.y) < TRUCK_NEAR * 1.3;
    if (!near || !hasRoom(car) || town.stands.taken.has(k.key)) return false;
    if (!stockOf(town.flow.city, k.key)) return false;
    town.stands.take(k.key, k.x, k.y);
    car.load = (car.load ?? 0) + 1;
    // Nobody calls the police for a pallet. But they mind when they see it.
    town.police.crime(by, "theft", k.x, k.y);
    return true;
  }
  /** What is on it is sold, and they keep the truck. Gives back what that pays, or null. */
  export function unloads(town: Town, car: Loose, pad: Pad): number | null {
    const price = town.dealers.loadOf(pad, car);
    if (price !== null) car.load = 0;
    return price;
  }
  export function trade(town: Town) {
    for (const { car, pad } of town.dealers.step(STEP)) {
      town.remove(car);
      if (pad.what !== "press") continue;
      town.flash("glass", pad.x, pad.y, 2);
      for (const g of town.guests) {
        if (Math.hypot(g.hero.x - pad.x, g.hero.y - pad.y) < 25) g.shake = 0.4;
      }
    }
  }
