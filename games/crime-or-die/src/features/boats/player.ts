/**
 * What somebody does with a boat: at its wheel, tying it up and dropping its anchor (row 479), and jumping over to the wheel of the one right
 * beside it. How one sails is a rule of the town: see `boats.ts`. No screen.
 */
import { type Box, HANDS_OFF, inBox, speedOf } from "../../drive/car";
import { ROPE } from "../../drive/drift";
import { isBoat, ON_ROUND, vehicleOf } from "../../drive/vehicles";
import { painOf } from "../../people/health";
import { ashore, boxOfRound, LEAPS } from "../../play/afloat";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { Part } from "../../play/part";
import { HELM, isShip, SHIP } from "../../play/vessel";
import type { Wish } from "../../play/world";

/** Metres per second from which on nobody ties a boat up or drops its anchor. */
const MOORS = 2.5;
/** Metres per second between two boats, and nobody jumps from the one to the other. */
const HOPS = 5;

/** At the wheel, and which boat they can tie up. Where they left theirs is for the maps. */
export class Mooring extends Part {
  /** Where they left their boat, for the maps: until they sail it again, or it turns out to be gone. */
  berth: { x: number; y: number; name: string } | null = null;
  get ownBoat(): { x: number; y: number; name: string } | null {
    const { berth } = this;
    const { hero } = this.me;
    if (!berth || Math.hypot(hero.x - berth.x, hero.y - berth.y) > 60) return berth;
    // This close they would see it.
    const there = this.me.loose.some(
      (c) => c.moor && c.damage < 100 && Math.hypot(c.x - berth.x, c.y - berth.y) < ROPE + 8,
    );
    if (!there) this.berth = null;
    return this.berth;
  }
  /** The boat they can tie up or let go: the one they steer, or one beside them that nobody does. */
  private moorable(): Loose | null {
    const { hero, town } = this.me;
    const { car } = hero;
    if (car) return isBoat(car) && !isShip(car) && car.damage < 100 ? car : null;
    if (carOf(hero) || hero.down > 0 || hero.z > 0 || this.me.away || this.me.held) return null;
    let [best, least] = [null as Loose | null, 2.2 + LEAPS];
    for (const c of this.me.loose) {
      if (!isBoat(c) || isShip(c) || c.damage >= 100 || town.driverOf(c) || c.driven) continue;
      const [dx, dy, k, s] = [hero.x - c.x, hero.y - c.y, Math.cos(c.dir), Math.sin(c.dir)];
      const far = Math.hypot(
        Math.max(0, Math.abs(dx * k + dy * s) - c.long / 2),
        Math.max(0, Math.abs(dy * k - dx * s) - c.wide / 2),
      );
      if (far < least) [best, least] = [c, far];
    }
    return best;
  }
  /** What they can do with it now. Null: there is no boat, or it goes too fast. */
  canMoor(): { does: "tie" | "anchor" | "free"; car: Loose } | null {
    const car = this.moorable();
    if (!car || this.me.race?.mine) return null;
    if (car.moor) return { does: "free", car };
    if (speedOf(car) > MOORS) return null;
    // A pier or a shore within reach, and otherwise there is the anchor. What floats itself holds nothing.
    const { rafts } = this.me.town.systems;
    const { dry } = ashore(car, this.me.town.ground, (x, y) => rafts.under(x, y) === null);
    return { does: dry ? "tie" : "anchor", car };
  }
  moors(): boolean {
    const can = this.me.canMoor();
    if (!can) return false;
    const { does, car } = can;
    const { x, y } = car;
    const moor = does === "free" ? null : { x, y, rope: does === "tie" ? 0 : ROPE };
    this.me.town.moors(this.me, car, moor);
    this.berth = moor && { x, y, name: car.vehicle.label };
    if (moor) [car.vx, car.vy, car.spin] = [0, 0, 0];
    return true;
  }
  /** One step at the wheel of a boat or a ship: see `afloat.ts`. */
  helm(car: Loose, wish: Wish) {
    const { me } = this;
    const { hero, town } = me;
    me.hardest = 0;
    const [vx, vy] = [car.vx, car.vy];
    const waits = me.waitsForStart;
    const goes = waits ? { ...HANDS_OFF, hand: true } : wish;
    if (car.moor) {
      // As long as they do nothing it lies there. As soon as they want to sail, it comes loose by itself.
      if (wish.push > 0.25 || wish.gas > 0.1 || wish.brake > 0.1) {
        town.moors(me, car, null);
        this.berth = null;
      } else {
        town.systems.boats.drifts(car);
        car.idle = 0;
        [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
        [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
        return;
      }
    }
    const boost = waits ? null : me.bottles.burns(car, wish);
    town.systems.boats.sails(car, car.damage >= 100 ? HANDS_OFF : goes, boost);
    car.idle = 0;
    [hero.dx, hero.dy] = [Math.cos(car.dir), Math.sin(car.dir)];
    const ship = isShip(car) ? town.systems.ships.of(car) : null;
    if (ship) {
      // Nothing throws them off that. They stand at its wheel, high above the water.
      [hero.x, hero.y] = ship.toMap(HELM.a, HELM.b);
      hero.h = SHIP.deck;
      return;
    }
    // They themselves count as high as the street, so whoever is thrown out of it lands on a pier or in the water.
    [hero.x, hero.y, hero.h] = [car.x, car.y, 0];
    me.holdOn(car, vx, vy);
    if (hero.car === car) me.hurt(painOf("crash", me.hardest), "crash");
  }
}

/** From the boat that they sit in over to the wheel of the one right beside it, also when that one still sails its round. */
export class Hopping extends Part {
  /** The boat right beside the one they sit in, when they could jump over to its wheel. */
  alongside(): { label: string; get: () => Loose } | null {
    const { hero, town } = this.me;
    const own = carOf(hero);
    if (!own || !isBoat(own) || isShip(own) || this.me.held || this.me.away) return null;
    const near = (b: Box): boolean => {
      // As fast as theirs, or nobody lands on it. And its side within reach of one of five spots of theirs.
      if (Math.hypot(b.vx - own.vx, b.vy - own.vy) > HOPS) return false;
      const [c, s] = [Math.cos(own.dir), Math.sin(own.dir)];
      return [-0.4, -0.2, 0, 0.2, 0.4].some((k) => {
        const a = k * own.long;
        return inBox(b, own.x + c * a, own.y + s * a, own.wide / 2 + LEAPS);
      });
    };
    for (const c of this.me.loose) {
      if (c === own || !isBoat(c) || isShip(c) || c.damage >= 100 || town.isHeld(c)) continue;
      if (town.driverOf(c) || town.crewed(c) || !town.hasSeat(c) || !near(c)) continue;
      return { label: c.vehicle.label, get: () => c };
    }
    for (const r of town.floaters(own.x, own.y)) {
      if (!near(boxOfRound(r))) continue;
      const { label } = vehicleOf(ON_ROUND[r.boat ?? ""] ?? "splashback");
      return { label, get: () => town.offRound(r) };
    }
    return null;
  }
  /** Where they land in a moment. First they let go of their own boat, and that has to be known everywhere. */
  private crossing: { get: () => Loose; in: number } | null = null;
  jumpsOver(): boolean {
    const to = this.me.alongside();
    if (!to) return false;
    this.crossing = { get: to.get, in: 3 };
    Object.assign(this.me.hero, { car: null, rides: null, v: 0, z: 0, vz: 0, h: 0, swims: true });
    return true;
  }
  crosses() {
    if (!this.crossing || --this.crossing.in > 0) return;
    const { get } = this.crossing;
    this.crossing = null;
    if (carOf(this.me.hero) || this.me.hero.down > 0) return;
    const car = get();
    if (car.damage < 100 && !this.me.town.driverOf(car)) this.me.drives(car);
  }
}
