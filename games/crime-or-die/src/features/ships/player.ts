/**
 * On the deck of a ship, or on a part of a pier that floats: it takes them along, and how they get on it and off it again. Also the container
 * that fell off one. A container ship far away is only a picture, so who is put straight onto it waits a moment for the real one. The decks
 * themselves: `rules.ts`, and for a part of a pier the rafts of the town. No screen.
 */
import { inBox } from "../../drive/car";
import { isBoat } from "../../drive/vehicles";
import type { Friend } from "../../people/health";
import { LEAPS } from "../../play/afloat";
import { carOf } from "../../play/guest";
import type { Loose } from "../../play/loose";
import { Part } from "../../play/part";
import { BODY } from "../../play/shove";
import { type Floating, isShip, LADDER, SHIP, type Vessel } from "../../play/vessel";
import type { Way } from "./types";

/** Metres from the edge of a low deck that they can step off it. */
const SIDE = 1.3;
/** Seconds that a cheat waits for the container ship it sent them to. */
const ARRIVES = 6;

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
    const { rafts, ships } = town.systems;
    const on = free ? (ships.under(x, y, h) ?? rafts.under(x, y, h)) : null;
    const [a, b] = on?.toOwn(x, y) ?? [0, 0];
    this.stood = on && { on, a, b, way: on.way, x, y, car };
  }
  /** It went on under them since the last step, and turned. */
  carried() {
    const { hero, was, town } = this.me;
    // Somebody can have taken the wheel of the ferry they stand on.
    const stood = this.stood && { ...this.stood, on: town.systems.ships.now(this.stood.on) };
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
    return town.systems.ships.ladder(hero.x, hero.y, hero.swims || car !== null, car);
  }
  /** Off a low deck again: on the pier beside it, or into the water. Null: they do not stand at the side of one. */
  overSide(): { x: number; y: number; dry: boolean } | null {
    const { hero, town } = this.me;
    if (this.me.held || this.me.away || carOf(hero) || hero.down > 0 || hero.z > 0) return null;
    const on = town.systems.ships.under(hero.x, hero.y, hero.h);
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
    return this.me.held || this.me.away ? null : this.me.town.systems.ships.spills.beside(this.me);
  }
  pullsOpen(): boolean {
    const box = this.floating();
    if (box) this.me.town.systems.ships.opens(this.me, box);
    return box !== null;
  }

  // --- Straight onto the deck of a container ship, to try it ---

  /** The container ships, those on their round and the real ones close by, the closest one first. `id`: to find it again. */
  get cargoShips(): { id: string; x: number; y: number; far: number }[] {
    const { hero, town, flow } = this.me;
    const real = town.systems.ships.all.filter((v) => isShip(v.car)).map((v) => v.car as Loose);
    const known = [
      ...flow.rounds.ships(flow.time).map(({ id, x, y }) => ({ id: `r${id}`, x, y })),
      ...real.filter((c) => c.damage < 100).map(({ id, x, y }) => ({ id: `c${id}`, x, y })),
    ];
    // One that a friend is on is a real one, and this page hears nothing of it when it is far away. But where they are it knows.
    const isAt = (f: Friend) => Math.abs(f.h - SHIP.deck) < 1.5 && town.ground.wet(f.x, f.y);
    for (const f of this.me.friends.filter(isAt)) {
      if (known.some((s) => Math.hypot(s.x - f.x, s.y - f.y) < SHIP.long)) continue;
      known.push({ id: `f${f.id}`, x: f.x, y: f.y });
    }
    return known
      .map((s) => ({ ...s, far: Math.hypot(s.x - hero.x, s.y - hero.y) }))
      .sort((p, q) => p.far - q.far);
  }
  /**
   * Puts them on the deck of one of those, at the top of its ladder. Far away it is only a picture, and the town makes a real one of it
   * when they are close. So for a moment they swim there: see `getsAboard`.
   */
  visitShip(id: string): boolean {
    const to = this.cargoShips.find((s) => s.id === id);
    if (!to) return false;
    this.me.send({ x: to.x, y: to.y, h: 0, z: 0 });
    this.sentTo = { x: to.x, y: to.y, until: this.me.town.now + ARRIVES };
    return true;
  }
  private sentTo: { x: number; y: number; until: number } | null = null;
  getsAboard() {
    const { hero, town } = this.me;
    const { sentTo } = this;
    if (!sentTo) return;
    const off = (v: Vessel) => Math.hypot(v.car.x - sentTo.x, v.car.y - sentTo.y);
    const ship = town.systems.ships.all.find((v) => isShip(v.car) && off(v) < SHIP.long);
    // Until it is there, or it took too long. Whoever got into something by then does not go. Whoever is down does, and stands up there.
    if (!ship && town.now < sentTo.until && !carOf(hero)) return;
    this.sentTo = null;
    if (!ship || carOf(hero)) return;
    const [x, y] = ship.toMap(LADDER.a, SHIP.wide / 2 - 1.6);
    Object.assign(hero, { x, y, h: SHIP.deck, v: 0, z: 0, vz: 0, swims: false, down: 0 });
    this.me.was = { x, y };
    this.me.stood = null;
  }
}
