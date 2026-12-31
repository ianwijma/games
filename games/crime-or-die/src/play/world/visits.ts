/**
 * Straight to a place, to try it: which one is the closest, and being put there. A container ship far away is only a picture, so for a
 * moment they wait for the real one. The list of places: `places.ts`. No screen.
 */
import { vehicleOf } from "../../drive/vehicles";
import type { System } from "../../map/types";
import type { Friend } from "../../people/health";
import type { Dealer, Pad } from "../dealers";
import { carOf } from "../guest";
import type { Before } from "../indoors/doors";
import type { Loose } from "../loose";
import { Part } from "../part";
import type { Town } from "../town";
import { isShip, LADDER, SHIP, type Vessel } from "../vessel";

/** Seconds that a cheat waits for the container ship it sent them to. */
const ARRIVES = 6;

export class Visits extends Part {
  /** Puts them on the pavement that is the closest to a spot. */
  visitPavement(x: number, y: number): boolean {
    this.me.send({ ...this.me.town.ground.pavement(x, y), h: 0, z: 0 });
    return true;
  }
  /** On that very spot, also in the water. Only in a building there is no room: then it is the pavement before it. */
  visitSpot(x: number, y: number): boolean {
    for (const h of this.me.flow.finder.housesIn(x, y, x, y)) {
      const [dx, dy] = [x - h.x, y - h.y];
      const [a, b] = [Math.abs(dx * h.ux + dy * h.uy), Math.abs(dy * h.ux - dx * h.uy)];
      if (a < h.width / 2 + 0.6 && b < h.depth / 2 + 0.6) return this.visitPavement(x, y);
    }
    this.me.send({ x, y, h: 0, z: 0 });
    return true;
  }
  /** On the closest airport, beside the stand where a plane leaves or lands next. */
  airportSpot(): Before | null {
    const { x, y } = this.me.hero;
    const far = (f: { ax: number; ay: number }) => Math.hypot(f.ax - x, f.ay - y);
    const { islands } = this.me.flow.city;
    const [field] = islands.flatMap((i) => i.airfields).sort((a, b) => far(a) - far(b));
    const gate = field?.gates[0];
    if (!field || !gate) return null;
    const [back, aside] = field.small ? [4, 9] : [16, 25];
    return {
      x: gate.x - gate.dx * back - gate.dy * aside,
      y: gate.y - gate.dy * back + gate.dx * aside,
      dx: gate.dy,
      dy: -gate.dx,
    };
  }
  /** Puts them there. */
  visitAirport(): boolean {
    const to = this.airportSpot();
    if (to) this.me.send({ ...to, h: 0 });
    return to !== null;
  }
  /** Puts them in a car at the foot of the closest way up to a highway on legs. */
  visitHighway(): boolean {
    const { x, y } = this.me.hero;
    const feet = this.me.flow.city.islands.flatMap(({ viaducts }) =>
      viaducts.flatMap(({ ramps }) =>
        ramps.flatMap((r) => {
          if (r.off) return [];
          // The path runs along the deck. Who drives the other way begins at its end.
          const at = (k: number) => {
            const i = r.way > 0 ? k * 3 : r.path.length - 3 - k * 3;
            return [r.path[i] as number, r.path[i + 1] as number] as const;
          };
          const [[ax, ay], [bx, by]] = [at(0), at(3)];
          return [{ x: ax, y: ay, dir: Math.atan2(by - ay, bx - ax) }];
        }),
      ),
    );
    const far = (f: { x: number; y: number }) => Math.hypot(f.x - x, f.y - y);
    const [foot] = feet.sort((a, b) => far(a) - far(b));
    if (!foot) return false;
    const paint = [214, 70, 58] as const;
    const car = this.me.town.free(vehicleOf("merrow"), [...paint], 0.4, foot.x, foot.y, foot.dir);
    car.driven = false;
    const [dx, dy] = [Math.cos(foot.dir), Math.sin(foot.dir)];
    this.me.send({ x: foot.x, y: foot.y, dx, dy, car, h: 0, z: 0 });
    return true;
  }
  /** The mat of the closest buyer of a kind, more than `beyond` metres away. */
  closestDealer(what: Dealer, beyond = -1): Pad | null {
    const { hero } = this.me;
    const far = (p: Pad) => Math.hypot(p.x - hero.x, p.y - hero.y);
    const [pad] = this.me.dealers.all
      .filter((p) => p.what === what && far(p) > beyond)
      .sort((p, q) => far(p) - far(q));
    return pad ?? null;
  }
  /** Puts them on foot beside the closest buyer of a kind, with something to sell close by. */
  visitDealer(what: Dealer): boolean {
    const pad = this.closestDealer(what, 25);
    if (!pad) return false;
    if (pad.foot) {
      this.me.send({ ...pad.foot, dx: -pad.dx, dy: -pad.dy });
      return true;
    }
    // Further back from a chop shop is the street.
    const back = what === "chop" ? 3 : 9;
    this.me.send({ x: pad.x - pad.dx * back, y: pad.y - pad.dy * back, dx: pad.dx, dy: pad.dy });
    return true;
  }
  /** The closest boats that still lie at a pier, and from where they can get in. */
  boats(most = 4): ReturnType<Town["boatsNear"]> {
    return this.me.town.boatsNear(this.me.hero.x, this.me.hero.y, most);
  }
  /** Where many boats lie together, the closest one first, with how many are left there. `n`: its number in the town. */
  get marinas(): { n: number; name: string; x: number; y: number; left: number; far: number }[] {
    const { hero, town } = this.me;
    const { taken } = town.stands;
    return town.marinas
      .map(({ name, x, y, boats }, n) => {
        const left = boats.reduce((sum, k) => sum + (taken.has(k.key) ? 0 : 1), 0);
        return { n, name, x, y, left, far: Math.hypot(x - hero.x, y - hero.y) };
      })
      .filter((m) => m.left > 0)
      .sort((p, q) => p.far - q.far);
  }
  /** Beside the closest boat of one of those. */
  marinaAt(n: number): { x: number; y: number } | null {
    const one = this.me.town.marinas[n];
    return one ? this.me.town.berthAt(one, this.me.hero.x, this.me.hero.y) : null;
  }
  visitMarina(n: number): boolean {
    const at = this.marinaAt(n);
    if (at) this.me.send({ x: at.x, y: at.y });
    return at !== null;
  }
  boatAt(key: string): { x: number; y: number } | null {
    const k = this.me.town.stands.moored.find((o) => o.key === key);
    return k ? this.me.town.berth(k) : null;
  }
  /** The container ships, those on their round and the real ones close by, the closest one first. `id`: to find it again. */
  get cargoShips(): { id: string; x: number; y: number; far: number }[] {
    const { hero, town, flow } = this.me;
    const real = town.ships.all.filter((v) => isShip(v.car)).map((v) => v.car as Loose);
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
    const ship = town.ships.all.find((v) => isShip(v.car) && off(v) < SHIP.long);
    // Somebody who died there, or got into something, does not want to go any more.
    if (!ship && town.now < sentTo.until && !carOf(hero)) return;
    this.sentTo = null;
    if (!ship || carOf(hero)) return;
    const [x, y] = ship.toMap(LADDER.a, SHIP.wide / 2 - 1.6);
    Object.assign(hero, { x, y, h: SHIP.deck, v: 0, z: 0, vz: 0, swims: false, down: 0 });
    this.me.was = { x, y };
    this.me.stood = null;
  }
  /** Puts them on the pier beside a boat. */
  visitBoat(key: string): boolean {
    const at = this.boatAt(key);
    if (at) this.me.send({ ...at });
    return at !== null;
  }
  /** Puts them at the closest stop of a tram, a bus, the metro or the elevated train. */
  visitStop(system: System): boolean {
    const { hero, travels } = this.me;
    const to = travels?.closest(system, hero.x, hero.y);
    if (!to) return false;
    this.me.send(to);
    return true;
  }
}
