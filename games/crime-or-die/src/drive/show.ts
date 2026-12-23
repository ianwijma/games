/** Draws the test car: on the ground, in the air, in the water, and under the ground as a shape. */
import { type Colour, PATTERN, Solids } from "../draw/solids";
import { type Car, inTube } from "./car";
import type { World } from "./world";

const RED: Colour = [214, 52, 56];
const DARK: Colour = [24, 22, 32];
const GLASS: Colour = [58, 84, 118];
const FOAM: Colour = [214, 230, 240];

export function showCar(car: Car, world: World, braking: boolean): Solids {
  const s = new Solids();
  s.level = true;
  const tube = car.tunnel && world.tubes[car.tunnel.id];
  if (tube) {
    // The road close by down there, with a row of lamps, so you see where it goes.
    const { at: here } = car.tunnel as NonNullable<Car["tunnel"]>;
    const first = Math.max(0, Math.floor((here - 70) / 12) * 12);
    for (let at = first; at < Math.min(tube.long, here + 70); at += 12) {
      const [a, b] = [inTube(tube, at), inTube(tube, Math.min(tube.long, at + 12.4))];
      const long = Math.hypot(b.x - a.x, b.y - a.y);
      if (long < 0.1) continue;
      s.at(a.x, a.y, (b.x - a.x) / long, (b.y - a.y) / long);
      s.beam([0, 0, a.z - 0.5], [long, 0, b.z - 0.5], tube.half * 2, DARK, PATTERN.plain, 0.8);
      for (const side of [-tube.half + 0.4, tube.half - 0.4]) {
        s.box([2, 4], [side - 0.2, side + 0.2], [a.z, a.z + 0.2], [255, 206, 130], PATTERN.light);
      }
    }
  }
  s.at(car.x, car.y, Math.cos(car.dir), Math.sin(car.dir));
  /** A box that leans with the car. */
  const part = (
    [a0, a1]: [number, number],
    b: number,
    wide: number,
    [z0, z1]: [number, number],
    c: Colour,
    pattern: number = PATTERN.plain,
  ) => {
    const z = (a: number) => car.z + (z0 + z1) / 2 + a * car.pitch;
    s.beam([a0, b, z(a0)], [a1, b, z(a1)], wide, c, pattern, z1 - z0);
  };
  for (const a of [-1.45, 1.45]) {
    for (const b of [-0.95, 0.95]) part([a - 0.42, a + 0.42], b, 0.34, [0, 0.8], DARK);
  }
  part([-2.35, 2.35], 0, 1.9, [0.35, 1], RED);
  part([-1.35, 0.85], 0, 1.62, [1, 1.52], GLASS);
  part([-1.05, 0.35], 0, 1.5, [1.52, 1.62], RED);
  part([-1.05, 0.35], 0, 0.34, [1.62, 1.66], [240, 236, 226]);
  for (const b of [-0.62, 0.62]) {
    part([2.3, 2.42], b, 0.42, [0.55, 0.85], [255, 244, 206], PATTERN.light);
    const back: Colour = braking ? [255, 70, 60] : [132, 28, 34];
    part([-2.42, -2.3], b, 0.46, [0.55, 0.85], back, braking ? PATTERN.light : PATTERN.plain);
  }
  if (car.wet > 0) {
    // A ring of splashes that gets wider.
    const high = world.ground(car.x, car.y);
    for (let k = 0; k < 14; k++) {
      const angle = (k / 14) * Math.PI * 2;
      const r = 1.5 + car.wet * (4 + (k % 3) * 1.6);
      const [x, y] = [Math.cos(angle) * r, Math.sin(angle) * r];
      const up = high + Math.max(0, car.wet * (6 + (k % 4)) - car.wet * car.wet * 9);
      const size = 0.55 * Math.max(0.2, 1 - car.wet / 1.5);
      s.box([x - size, x + size], [y - size, y + size], [up, up + 0.5], FOAM);
    }
  }
  return s;
}
