/**
 * On the deck of a ship, or on a part of a pier that floats: it takes them along, how they get on it and off it again, and how they jump
 * from boat to boat. The decks themselves: `ships.ts` and `rafts.ts`. No screen.
 */
import { type Box, inBox } from "../../drive/car";
import { isBoat, ON_ROUND, vehicleOf } from "../../drive/vehicles";
import { boxOfRound, LEAPS } from "../afloat";
import { carOf } from "../guest";
import type { Loose } from "../loose";
import { Part } from "../part";
import type { Way } from "../ships";
import { BODY } from "../shove";
import { type Floating, isShip } from "../vessel";

/** Metres from the edge of a low deck that they can step off it. */
const SIDE = 1.3;
/** Metres per second between two boats, and nobody jumps from the one to the other. */
const HOPS = 5;

export class OnDeck extends Part {
  /** What they stand on, where on it that is, and which way it was turned then. */
  stood: {
    on: Floating;
    a: number;
    b: number;
    way: number;
    x: number;
    y: number;
    /** The car that they drove there. */
    car: Loose | null;
  } | null = null;
  stands() {
    const { hero, town } = this.me;
    const { car } = hero;
    // The car that they drive on a ferry goes along with them in it. Whoever sits beside them goes where the car goes.
    const { x, y, h } = car && !isBoat(car) ? car : hero;
    const free = !this.me.away && !hero.rides && !(car && isBoat(car));
    const { rafts } = town.systems;
    const on = free ? (town.ships.under(x, y, h) ?? rafts.under(x, y, h)) : null;
    const [a, b] = on?.toOwn(x, y) ?? [0, 0];
    this.stood = on && { on, a, b, way: on.way, x, y, car };
  }
  /** It went on under them since the last step, and turned. */
  carried() {
    const { hero, was, town } = this.me;
    // Somebody can have taken the wheel of the ferry they stand on.
    const stood = this.stood && { ...this.stood, on: town.ships.now(this.stood.on) };
    if (!stood || hero.car !== stood.car || hero.rides || !town.isAfloat(stood.on)) return;
    // Somebody sent them elsewhere.
    if (Math.hypot(hero.x - was.x, hero.y - was.y) > 6) return;
    const { on, a, b, way, car } = stood;
    const [mx, my] = on.toMap(a, b);
    const [c, s] = [Math.cos(on.way - way), Math.sin(on.way - way)];
    const turned = (dx: number, dy: number) => [dx * c - dy * s, dx * s + dy * c] as const;
    if (car) {
      [car.x, car.y] = [mx + car.x - stood.x, my + car.y - stood.y];
      [car.vx, car.vy] = turned(car.vx, car.vy);
      car.dir += on.way - way;
      Object.assign(hero, { x: car.x, y: car.y });
      this.me.was = { x: car.x, y: car.y };
      return;
    }
    // And whatever else moved them in between.
    const [x, y] = [mx + hero.x - stood.x, my + hero.y - stood.y];
    [hero.dx, hero.dy] = turned(hero.dx, hero.dy);
    this.me.goes = turned(...this.me.goes);
    [hero.x, hero.y] = [x, y];
    this.me.was = { x, y };
  }
  /**
   * How they get on the deck right beside them: up the ladder of a ship, for who swims there or sits in a boat. Over the side of a big
   * boat with a low deck, also from the pier it lies at (feedback 330).
   */
  ladder(): Way | null {
    const { hero, town } = this.me;
    if (this.me.held || this.me.away || hero.down > 0 || hero.z > 0) return null;
    const car = carOf(hero);
    if (car && (!isBoat(car) || isShip(car))) return null;
    // From a deck or a bridge nobody steps over.
    if (!car && !hero.swims && Math.abs(hero.h) > 0.6) return null;
    return town.ships.ladder(hero.x, hero.y, hero.swims || car !== null, car);
  }
  /** Off a low deck again: on the pier beside it, or into the water. Null: they do not stand at the side of one. */
  overSide(): { x: number; y: number; dry: boolean } | null {
    const { hero, town } = this.me;
    if (this.me.held || this.me.away || carOf(hero) || hero.down > 0 || hero.z > 0) return null;
    const on = town.ships.under(hero.x, hero.y, hero.h);
    if (!on || on.plan.ladder) return null;
    const [a, b] = on.toShip(hero.x, hero.y);
    const { half, from, to } = on.plan;
    const side = Math.sign(b) || 1;
    /** Over its side, over the stern and over the bow, as far as they stand close enough to that. */
    const outs: ((far: number) => [number, number])[] = [];
    if (half(a) - Math.abs(b) < SIDE) outs.push((far) => on.toMap(a, side * (half(a) + far)));
    if (a - from < SIDE) outs.push((far) => on.toMap(from - far, b));
    if (to - a < SIDE) outs.push((far) => on.toMap(to + far, b));
    const walls = this.me.near.wallsAt(0).filter((w) => !w.bar);
    for (let far = 0.6; far <= SIDE + LEAPS; far += 0.35) {
      for (const out of outs) {
        const [x, y] = out(far);
        const [fx, fy] = out(far + 0.35);
        const dry = !this.me.ground(x, y, true).water && !this.me.ground(fx, fy, true).water;
        if (dry && !walls.some((w) => inBox(w, x, y, BODY))) return { x, y, dry };
      }
    }
    for (const out of outs) {
      const [x, y] = out(0.8);
      if (town.ground.wet(x, y)) return { x, y, dry: false };
    }
    return null;
  }
  stepsOff(): boolean {
    const at = this.me.overSide();
    if (!at) return false;
    const { x, y, dry } = at;
    Object.assign(this.me.hero, { x, y, h: 0, z: 0, vz: 0, v: 0, swims: !dry });
    this.me.was = { x, y };
    if (!dry) this.me.town.flash("plunge", x, y);
    return true;
  }
  /** On a low deck, or off it again: the same key does both. */
  overTheSide(): boolean {
    return this.stepsOff() || (this.me.ladder()?.low === true && this.me.climbAboard());
  }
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
  /** Up that ladder, or over that side. */
  climbAboard(): boolean {
    const way = this.me.ladder();
    if (!way) return false;
    // From here on it is a real one, if it only lay at its pier or sailed its round.
    way.get();
    const { x, y, h } = way;
    const still = { v: 0, z: 0, vz: 0, swims: false, car: null, rides: null };
    Object.assign(this.me.hero, { x, y, h }, still);
    this.me.was = { x, y };
    return true;
  }
  /** The container of a lost ship that floats beside their boat, when they can pull it open. */
  floating(): Loose | null {
    return this.me.held || this.me.away ? null : this.me.town.spills.beside(this.me);
  }
  pullsOpen(): boolean {
    const box = this.floating();
    if (box) this.me.town.unboxes(this.me, box);
    return box !== null;
  }
}
