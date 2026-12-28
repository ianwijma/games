/**
 * The city through somebody's own eyes, instead of from above. A try-out: what works and what does not is in
 * docs/crime-or-die/first-person.md. The rules of the game do not know about it. This only says where the eyes
 * are, which way they look, and what falls outside the picture.
 */
import { turnTo } from "../drive/car";
import { buildOf, turned, upOf } from "../drive/heft";
import type { Vehicle } from "../drive/vehicles";
import { heightAt, type Terrain } from "../map/index";
import { isTank } from "../play/army";
import { carOf, type Loose } from "../play/town";
import { HELM, SHIP } from "../play/vessel";
import type { World } from "../play/world";
import { seatOf as boatSeat } from "./boats";
import type { Bounds } from "./gl";

type Three = [number, number, number];

/** Metres after which the city is gone in the haze. */
export const SIGHT = 520;
/** Metres round them where people walk and cars drive, and where trees, lamps and parked cars stand. */
export const [LIVELY, FURNISHED] = [130, 170];
/** Metres from the ground to the eyes: on their feet, on a chair, in a bed, on their back, and on the roof of a tram. */
const [TALL, SITS, BED, LIES, ROOF] = [1.62, 1.25, 0.8, 0.35, 4.3];
/**
 * From a seat in a boat to the eyes, from the roof of a tank, and from the deck of a container ship. The wheel of that one
 * stands behind three containers on top of each other, so there they look from as high as the bridge of a real one.
 */
const [OVER_SEAT, OVER_HATCH, OVER_DECK] = [0.78, 0.55, 9.6];
/** They cannot look further up or down than this, in radians. */
const STEEP = 1.35;
/** In a car: seconds before they look ahead again by themselves, and how fast. */
const [RESTS, BACK] = [1.3, 3.2];

/** Where somebody sits in a vehicle, from its middle: along it, to the right, and up from the street. */
export function seatOf(v: Vehicle, wheel: boolean): [a: number, b: number, z: number] {
  if (v.family === "bike") return [-0.25, 0, 1.5];
  if (v.name === SHIP.name) return [HELM.a, HELM.b, SHIP.deck + OVER_DECK];
  if (v.family === "boat") {
    const { a, b, high } = boatSeat(v, wheel ? 0 : 1);
    return [a, b, high + OVER_SEAT];
  }
  if (isTank({ vehicle: v })) return [-0.4, 0, v.high + OVER_HATCH];
  const side = v.wide * 0.21 * (wheel ? -1 : 1);
  // In something long the seats are at the front.
  return [v.long > 6 ? v.long / 2 - 1.5 : -0.05, side, Math.max(1.02, v.high * 0.76)];
}
/** Out of these they look over what is round them. Anything else has a roof, so it needs an inside: see `cockpit.ts`. */
export const isOpen = (v: Vehicle): boolean => v.family === "boat" || isTank({ vehicle: v });

export class Eyes {
  /** Which way they look over the map, and how far up, in radians. */
  yaw = 0;
  pitch = -0.04;
  /** Where the eyes are. `z` counts from the sea. */
  x = 0;
  y = 0;
  z = 0;
  /** What is right, up and ahead, as the shaders want it. */
  readonly gaze = new Float32Array(9);
  /** Metres to the right and up in the corner of the picture, for every metre ahead. */
  wide = 1;
  high = 0.5;
  private tall = TALL;
  private base = Number.NaN;
  /** Which way their car went in the last picture. */
  private went: number | null = null;
  private idle = 0;

  /** They turn their head, in radians. */
  turn(right: number, up: number) {
    this.yaw += right;
    this.pitch = Math.max(-STEEP, Math.min(STEEP, this.pitch + up));
    if (Math.abs(right) + Math.abs(up) > 1e-4) this.idle = 0;
  }
  /** Whoever shoots out of a car goes on looking there. */
  hold() {
    this.idle = 0;
  }

  /** Puts the eyes where whoever plays is now. `across`: how much wider the screen is than high. */
  follow(play: World, terrain: Terrain, across: number, passed: number, still: boolean) {
    const { hero, travels } = play;
    const car = carOf(hero);
    if (car) {
      // Their head turns along with the car, and after a moment they look at the road again.
      if (this.went !== null) this.yaw += turnTo(this.went, car.dir);
      this.idle += passed;
      if (this.idle > RESTS || this.went === null) {
        const back = this.went === null ? 1 : 1 - Math.exp(-passed * BACK);
        this.yaw += turnTo(this.yaw, car.dir) * back;
        this.pitch += (-0.05 - this.pitch) * back;
      }
      this.went = car.dir;
    } else this.went = null;

    const land = heightAt(terrain, hero.x, hero.y);
    const { level, now } = travels ?? {};
    let tall = TALL;
    let base = level ? level.high : land + hero.h + hero.z + play.above + (play.between?.up ?? 0);
    [this.x, this.y] = [hero.x, hero.y];
    if (car) {
      const [a, b, z] = seatOf(car.vehicle, hero.car === car);
      const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
      [this.x, this.y] = [car.x + c * a - s * b, car.y + s * a + c * b];
      // A boat floats at the height of the street, whatever its own height says: see `boat` in `play.ts`.
      [base, tall] = [land + (car.vehicle.family === "boat" ? 0 : car.h), z];
      if (car.heft) {
        // It leans, flies or lies on its roof, and turns round its weight.
        const [ex, ey, ez] = turned(car.heft.q, [a, b, z - buildOf(car).weight]);
        [this.x, this.y] = [car.x + ex, car.y + ey];
        [base, tall] = [land + car.heft.z, ez];
      }
    } else if (now?.kind === "ride") tall = ROOF;
    else if (hero.down > 0 || play.vitals.condition !== "up") tall = LIES;
    else if (play.inBed) tall = BED;
    else if (play.seat && !play.seat.place.stands) tall = SITS;
    else if (hero.swims) tall = TALL - 1.2;
    this.tall += (tall - this.tall) * (car ? 1 : 1 - Math.exp(-passed * 9));
    // A step up or a kerb does not jerk. To another floor or another place they go at once.
    const jumps = Number.isNaN(this.base) || Math.abs(base - this.base) > 2.5;
    this.base += jumps ? base - this.base : (base - this.base) * (1 - Math.exp(-passed * 22));
    if (jumps) this.base = base;
    const walks = !car && !still && hero.down <= 0;
    const bob = walks ? Math.sin(hero.steps * 3.4) * 0.007 * Math.min(7, hero.v) : 0;
    this.z = this.base + this.tall + bob;

    this.high = Math.min(0.8, Math.max(0.5, 1 / across));
    this.wide = this.high * across;
    const [c, s] = [Math.cos(this.yaw), Math.sin(this.yaw)];
    const [p, q] = [Math.cos(this.pitch), Math.sin(this.pitch)];
    // The map runs down to the south, so right of who looks east is south.
    this.gaze.set([-s, c, 0, -c * q, -s * q, p, c * p, s * p, q]);
    if (car) this.lean(car, still);
  }
  /** Their head goes over with the car. Not for a corner, for who told their device that they want less movement. */
  private lean({ dir, heft }: Loose, still: boolean) {
    if (!heft || (still && upOf(heft) > 0.9)) return;
    const { gaze } = this;
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    for (let k = 0; k < 9; k += 3) {
      const [x, y, z] = gaze.subarray(k, k + 3) as unknown as Three;
      gaze.set(turned(heft.q, [c * x + s * y, c * y - s * x, z]), k);
    }
  }

  /** Metres to the closest side of a rectangle. 0: they are in it. */
  away(b: Bounds): number {
    const across = Math.max(0, b.x0 - this.x, this.x - b.x1);
    return Math.hypot(across, Math.max(0, b.y0 - this.y, this.y - b.y1));
  }
  /** Whether something in this rectangle can be in the picture, no further than `far` metres away. */
  sees(b: Bounds, far = SIGHT): boolean {
    const away = this.away(b);
    if (away === 0) return true;
    if (away > far) return false;
    const [mx, my] = [(b.x0 + b.x1) / 2 - this.x, (b.y0 + b.y1) / 2 - this.y];
    const [hx, hy] = [(b.x1 - b.x0) / 2, (b.y1 - b.y0) / 2];
    // Who looks far up or down sees something on every side. In a car that leans over the corners reach further out.
    const { gaze, wide, high } = this;
    const [x, y] = [gaze[6] as number, gaze[7] as number];
    /** How far each of the three goes up or down. */
    const [right, up, front] = [2, 5, 8].map((k) => Math.abs(gaze[k] as number)) as Three;
    const flat = Math.hypot(x, y);
    if (flat < 0.15) return true;
    const ahead = flat - (front / flat) * (wide * right + high * up);
    if (ahead < 0.15) return true;
    const slope = (wide + (high * right) / flat) / ahead;
    const [c, s] = [x / flat, y / flat];
    for (const side of [1, -1]) {
      // Positive on the inside of this edge of the picture.
      const [nx, ny] = [slope * c + side * s, slope * s - side * c];
      if (mx * nx + my * ny + hx * Math.abs(nx) + hy * Math.abs(ny) < 0) return false;
    }
    return true;
  }
  private readonly spot: Bounds = { x0: 0, y0: 0, x1: 0, y1: 0 };
  /** The same for something small. */
  meets(x: number, y: number, more: number, far = SIGHT): boolean {
    Object.assign(this.spot, { x0: x - more, y0: y - more, x1: x + more, y1: y + more });
    return this.sees(this.spot, far);
  }

  /** Where a spot is in the picture, from 0 to 1 across and down. Null: behind them. */
  project(x: number, y: number, z: number): [number, number] | null {
    const g = this.gaze;
    const [dx, dy, dz] = [x - this.x, y - this.y, z - this.z];
    const on = (k: number) =>
      dx * (g[k] as number) + dy * (g[k + 1] as number) + dz * (g[k + 2] as number);
    const deep = on(6);
    if (deep < 0.1) return null;
    return [0.5 + on(0) / deep / this.wide / 2, 0.5 - on(3) / deep / this.high / 2];
  }

  /** How many metres ahead they look at the ground: that is where a bottle goes. */
  get points(): number {
    return this.pitch < -0.02 ? Math.min(200, this.tall / Math.tan(-this.pitch)) : 200;
  }
}
