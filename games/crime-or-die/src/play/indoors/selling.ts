/**
 * What somebody can buy where they are: at a till, a rack, a food cart, a stall in a station, a free sample, a bed or a place in the
 * garage. What they do with it is in `buying.ts`. No screen.
 */
import { inStation } from "../../map/stations";
import { armOf, numberOfArm } from "../../people/arms";
import { PATCH_PRICE, PATCH_TIME } from "../../people/health";
import { cartSize, type Cart } from "../../shops/carts";
import { UPGRADES_TILL, bayAt } from "../../shops/den";
import type { Goods } from "../../shops/kind";
import { stallAt, type Stall } from "../../shops/kiosks";
import { withUse } from "../../shops/odds";
import type { Buyer } from "../../shops/uses";
import { goodsAt } from "../garage";
import { carOf } from "../guest";
import { isShut } from "../holdups";
import { hotelKey } from "./rooms";
import type { Loose } from "../loose";
import { Samples } from "../samples";
import { isWeapon } from "../supplies";
import { upgradesFor } from "../upgrades";
import { Part } from "../part";
import type { Indoors } from "../indoors";

/** Seconds that a button waits when something else is for sale on it all of a sudden. */
const REACH = 1;
const LATER = { soon: true } as const;
/** How close to a stall in a station, in metres. */
const AT_STALL = 1.8;
const PATCHED: Goods = { name: "Patched up", price: PATCH_PRICE, does: "patch" };

export class Selling extends Part<Indoors> {
  /** What the shop or cart is called where they are. */
  place(): { name: string; slogan: string } | null {
    const { inside, hero } = this.me;
    const { rented } = this.me.rooms;
    if (inside) {
      const { title, key, mall } = inside.shopAt(inside.toRoom(hero.x, hero.y));
      if (!mall?.hotel || !rented || rented.house !== hotelKey(key)) return title;
      const floor = rented.floor === mall.level ? "this floor" : `floor ${rented.floor + 1}`;
      return { name: title.name, slogan: `Your room is ${rented.number}, on ${floor}` };
    }
    return this.vendor();
  }

  /** Who sells something out here: at a food cart, or in a stall of a station. */
  private vendor(): Stall | null {
    const { hero, travels } = this.me;
    const { now } = travels ?? {};
    if (now?.kind !== "station") return this.cart()?.vendor ?? null;
    if (hero.down > 0 || this.me.inside) return null;
    const near = now.walk.things(hero.x, hero.y, now.at.z, AT_STALL);
    const kiosk = near.find((t) => t.kind === "kiosk");
    return kiosk
      ? stallAt(kiosk.station, kiosk, inStation(kiosk.station, hero.x, hero.y)[0])
      : null;
  }
  /** The food cart they stand at. */
  cart(): Cart | null {
    const { hero } = this.me;
    if (carOf(hero) || hero.down > 0 || hero.swims) return null;
    if (this.me.inside || this.me.travels?.now) return null;
    for (const c of this.me.near.carts) {
      const [long, wide] = cartSize(c.vendor);
      const [ex, ey] = [hero.x - c.x, hero.y - c.y];
      const a = Math.abs(ex * c.dx + ey * c.dy) - long / 2;
      const b = Math.abs(ey * c.dx - ex * c.dy) - wide / 2;
      if (Math.max(a, b) < 1.5) return c;
    }
    return null;
  }

  /** The car they drove last, as long as it is still there. */
  get theirs(): Loose | null {
    return this.me.last && this.me.town.loose.includes(this.me.last) ? this.me.last : null;
  }
  /** What a till knows about them, to say what something does for them (feedback 214). */
  get buyer(): Buyer {
    const { vitals, town, style } = this.me;
    const { health, armour } = vitals;
    const car = this.theirs?.vehicle.label ?? null;
    return { health, armour, gear: this.me.gear, carry: town.carry, car, shoes: style.shoes > 1 };
  }
  /** The free bites they had. */
  readonly samples = new Samples();
  /** What they can buy from here. */
  offer(): { shop: string; slogan: string; goods: readonly Goods[] } | null {
    const { inside, hero } = this.me;
    const vendor = this.vendor();
    if (vendor) {
      return { shop: vendor.name, slogan: vendor.slogan, goods: vendor.goods.map(withUse) };
    }
    if (this.me.lifts.hoist || this.me.inBed || this.me.seat || hero.down > 0) return null;
    if (inside?.inCabin(inside.toRoom(hero.x, hero.y))) {
      return { shop: "Lift", slogan: "Where to?", goods: this.me.lifts.floorsHere() };
    }
    if (inside && this.me.care.canBePatched(inside)) {
      const { name } = inside.unit.title;
      return { shop: name, slogan: `Lie still for ${PATCH_TIME} seconds`, goods: [PATCHED] };
    }
    const at = inside?.toRoom(hero.x, hero.y);
    const { stands, now } = this.me.town;
    const bite = inside && at && this.samples.offer(inside, at, stands.taken, now);
    if (bite) return { shop: "Free samples", slogan: "One each, please", goods: [bite] };
    const shop = at && (inside?.tillAt(at) ?? inside?.rackAt(at));
    const bay = this.bay();
    if (!shop && bay >= 0 && this.me.town.garage) {
      const { places, day } = this.me.town.garage;
      const all = goodsAt(places, bay, day);
      const back = `back ${bay}`;
      if (!all.some((g) => g.gives)) this.offered.delete(back);
      const goods = all.map((g) => {
        const { steps: step, gives } = g;
        // Nobody gives something back with the second of two taps that bought it.
        const soon = gives
          ? this.isNew({ id: back, step: gives }, this.me.town.now)
          : step !== undefined && this.isNew({ id: `${g.name} ${bay}`, step });
        return { ...g, ...(soon && LATER) };
      });
      return { shop: "Garage", slogan: `Place ${bay + 1} of ${places.length}`, goods };
    }
    if (!shop) return null;
    if (inside && isShut(this.me.town.stands.taken, inside.unit, shop)) return null;
    const { title, kind } = shop;
    if (kind.id === UPGRADES_TILL) {
      const goods = upgradesFor(this.me.ups, this.me.town.shared).map((g) => {
        return { ...g, ...(g.up && this.isNew(g.up) && LATER) };
      });
      return { shop: title.name, slogan: title.slogan, goods };
    }
    const goods = kind.goods.map((odd) => {
      const g = withUse(odd);
      const own = this.forThem(g);
      // What costs nothing never does: whoever has the gun takes what goes in it.
      return g.price === 0 && !own.theirs ? { ...own, price: 0 } : own;
    });
    return { shop: title.name, slogan: title.slogan, goods };
  }
  /** Who has a weapon already gets what goes in it instead, or nothing. */
  private forThem(g: Goods): Goods {
    if (!isWeapon(g.does) || !this.me.has(g.does)) return g;
    const { again } = armOf(numberOfArm(g.does)).gun ?? {};
    return again ? { ...again, does: g.does } : { ...g, theirs: true };
  }

  /** The step of every upgrade as they saw it for sale last, and since when that is. */
  private readonly offered = new Map<string, { step: number; at: number }>();
  /**
   * Another step of it is for sale since a moment ago, because a friend bought the one before. Whoever reached for that one
   * did not ask for the next, that costs a lot more.
   */
  private isNew(
    { id, step }: { id: string; step: number },
    first = Number.NEGATIVE_INFINITY,
  ): boolean {
    const { now } = this.me.town;
    const old = this.offered.get(id);
    // The first time they see it nothing changed.
    const at = !old ? first : old.step === step ? old.at : now;
    this.offered.set(id, { step, at });
    return now - at < REACH;
  }
  /** The place in the garage of a safehouse that they stand at, or -1. */
  bay(): number {
    const { inside, hero } = this.me;
    if (!inside?.unit.mall?.den) return -1;
    return bayAt(inside.unit, inside.toRoom(hero.x, hero.y));
  }
}
