/**
 * The car that you drive. All of them are as wide and as long for the rules, and low: you have to see over
 * it. A new one is a function in `cars.ts` or `odd.ts`, a row here, and its name in `Body`.
 */
import { MINE } from "../drive";
import * as cars from "./cars";
import { c, type Kit, type More, type Pose, type Put, type Rgb } from "./kit";
import type { Body, CarLook } from "./look";
import * as odd from "./odd";

/** What a car is made with. 0 is the road under its middle, its back is at +z, metres. */
export interface Tools {
  put: Put;
  /** The same thing at both sides. `x` is where it is on the right. */
  pair: Put;
  /** How big the wheels are, and how far back. */
  wheels(r: number, places: readonly number[], hub?: Rgb | null): void;
  /** The two at the back. */
  lights(place: Rgb, size: readonly [number, number]): void;
  /** Light in the air around something. */
  shine(x: number, y: number, z: number, size: number, colour: Rgb, much: number): void;
  paint: Rgb;
  second: Rgb;
  glass: Rgb;
  tyre: Rgb;
  /** Seconds, for what moves by itself. */
  time: number;
  brake: boolean;
  /** The light that its paint gives. */
  glow: number;
}
type Model = (tools: Tools) => void;

export const BODIES: Record<Body, Model> = { ...cars.MODELS, ...odd.MODELS };

export function drawMine(kit: Kit, car: CarLook, pose: Pose, time: number, brake: boolean) {
  const { wide, long, tall } = MINE;
  // A bit of light of its own, so you find it back in the dark too.
  const own = 0.16 * kit.night;
  const box = kit.putter(pose, tall);
  const place = kit.placer(pose, tall);
  const put: Put = (x, y, z, size, colour, more) =>
    box(x, y, z, size, colour, { glow: own, ...more });
  const mirror = ({ turn, ...more }: More): More =>
    turn ? { ...more, turn: [-turn[0], turn[1], -turn[2]] } : more;
  BODIES[car.body]({
    ...{ put, time, brake, paint: c(car.paint), second: c(car.second) },
    ...{ glass: kit.glass, tyre: kit.tyre, glow: own + (car.shines ? 0.35 : 0) },
    pair(x, y, z, size, colour, more = {}) {
      put(x, y, z, size, colour, more);
      put(-x, y, z, size, colour, mirror(more));
    },
    wheels: (r, places, hub = kit.wheel) => kit.wheels(put, wide / 2, r, places, hub),
    lights: (at, size) => kit.lights(put, pose, at, size, { brake }),
    shine: (x, y, z, size, colour, much) => kit.spots.glow(place(x, y, z), size, colour, much),
  });
  kit.shadow(pose, wide, long);
}
