/** The weight of a car. The first test guards the rule that comes before all others: the driving stays as it is. */
import { describe, expect, test } from "vitest";
import { type Car, drive, HANDS_OFF, parked, STEP, type Steering, speedOf } from "./car";
import { blast, crashTips, giveHeft, type Heavy, hasHeft, heave, lies, tiltOf, upOf } from "./heft";
import { VEHICLES, vehicleOf } from "./vehicles";

const FLAT = () => ({ z: 0, gx: 0, gy: 0 });
/** The back of a ramp truck, as in `play/height.ts`: up from -8.25 to 5.25 metres. */
const ramp =
  (half = 1.6) =>
  (x: number, y: number, h: number) => {
    const rise = 2.9 / 13.5;
    const z = 0.3 + (x + 8.25) * rise;
    const on = x > -8.25 && x < 5.25 && Math.abs(y) < half && z < h + 0.7;
    return on ? { z, gx: rise, gy: 0 } : FLAT();
  };
const make = (name: string, x = 0, y = 0): Heavy =>
  Object.assign(parked(vehicleOf(name), x, y, 0), { h: 0, vh: 0, heft: null });
/** Lets it move for so long. `wish` null: nobody sits in it. */
function run(
  car: Heavy,
  seconds: number,
  wish: Steering | null = null,
  land: Parameters<typeof heave>[2] = FLAT,
  each?: () => void,
) {
  for (let t = 0; t < seconds; t += STEP) {
    const go = () => {
      if (wish) drive(car, wish, 1);
      else {
        // Rolls out, as `Town.slide` does it.
        const keep = Math.max(0, 1 - (7 * STEP) / Math.max(0.1, speedOf(car)));
        Object.assign(car, { vx: car.vx * keep, vy: car.vy * keep, spin: car.spin * 0.95 });
        [car.x, car.y, car.dir] = [
          car.x + car.vx * STEP,
          car.y + car.vy * STEP,
          car.dir + car.spin * STEP,
        ];
      }
    };
    heave(car, car.heft ?? giveHeft(car), land, go, wish ? Math.sign(wish.turn) : 0);
    each?.();
  }
}
/** Somebody who steers wildly, always in the same way. */
function wild(seed: number): () => Steering {
  let [s, left, wish] = [seed, 0, HANDS_OFF];
  const roll = () => {
    s = (s * 16807) % 2147483647;
    return s / 2147483647;
  };
  return () => {
    if (left-- <= 0) {
      left = 20 + roll() * 70;
      const push = roll() < 0.15 ? 0 : 0.5 + roll() * 0.5;
      wish = { ...HANDS_OFF, toward: roll() * 6.28, push, hand: roll() < 0.12 };
    }
    return wish;
  };
}
const spot = ({ x, y, dir, vx, vy, spin, steer }: Car) => ({ x, y, dir, vx, vy, spin, steer });

describe("the weight of a car", () => {
  const all = VEHICLES.filter((v) => hasHeft({ vehicle: v, trailer: null }));

  test("on flat ground every vehicle drives exactly as without it, and never tips over", () => {
    expect(all.length).toBeGreaterThan(35);
    for (const v of all) {
      const [own, plain] = [make(v.name), parked(v, 0, 0, 0)];
      const steer = wild(v.long * 1000 + 7);
      let leans = 1;
      for (let k = 0; k < 900; k++) {
        const wish = steer();
        drive(plain, wish, 1);
        heave(own, own.heft ?? giveHeft(own), FLAT, () => drive(own, wish, 1));
        leans = Math.min(leans, upOf(own.heft as NonNullable<Heavy["heft"]>));
      }
      expect(spot(own), v.name).toEqual(spot(plain));
      expect(own.h, v.name).toBe(0);
      // At most about eight degrees.
      expect(leans, v.name).toBeGreaterThan(0.99);
    }
  });

  test("a ramp taken straight ends on the wheels, for low and high ones, slow and fast", () => {
    for (const name of ["tamsin", "merrow", "skarn", "ambulance", "citybus"]) {
      for (const v of [10, 18, 26]) {
        const car = make(name, -14);
        car.vx = v;
        let [top, air, least] = [0, 0, 1];
        run(car, 5, { ...HANDS_OFF, gas: 1 }, ramp(), () => {
          top = Math.max(top, car.h);
          const f = car.heft as NonNullable<Heavy["heft"]>;
          if (f.down === 0) air += STEP;
          least = Math.min(least, upOf(f));
        });
        expect(top, `${name} at ${v}`).toBeGreaterThan(2.8);
        expect(air, `${name} at ${v}`).toBeGreaterThan(0.5);
        expect(least, `${name} at ${v}`).toBeGreaterThan(0.7);
        expect(car.h, `${name} at ${v}`).toBe(0);
      }
    }
  });

  test("with one side on the ramp it rolls", () => {
    const car = make("merrow", -14, 1.6);
    car.vx = 16;
    let least = 1;
    run(car, 4, { ...HANDS_OFF, gas: 1 }, ramp(1.2), () => {
      least = Math.min(least, upOf(car.heft as NonNullable<Heavy["heft"]>));
    });
    expect(least).toBeLessThan(0.85);
  });

  test("a blast close by turns a car over, further off it hops, and a bus only rocks", () => {
    const least = (name: string, far: number, reach: number) => {
      const car = make(name);
      let low = 1;
      expect(blast(car, 0, car.wide / 2 + far, reach)).toBe(true);
      run(car, 5, null, FLAT, () => {
        low = Math.min(low, upOf(car.heft as NonNullable<Heavy["heft"]>));
      });
      expect(speedOf(car), `${name} lies still`).toBeLessThan(0.1);
      return low;
    };
    expect(least("merrow", 0.8, 8.7)).toBeLessThan(0);
    expect(least("merrow", 6, 8.7)).toBeGreaterThan(0.8);
    expect(least("citybus", 0.8, 8.7)).toBeGreaterThan(0.95);
    // A fuel truck throws it over from much further.
    expect(least("merrow", 12, 40)).toBeLessThan(0);
    expect(blast(make("merrow"), 0, 30, 8.7)).toBe(false);
  });

  test("whatever lies on its roof can be rolled back by steering", () => {
    for (const name of ["tamsin", "oxbow", "ambulance", "breadbox", "citybus"]) {
      const car = make(name);
      giveHeft(car, [0, 1, 0, 0]);
      run(car, 1);
      expect(lies(car), name).toBe(true);
      expect(tiltOf(car), name).not.toBeNull();
      expect(car.h, name).toBeLessThan(0.1);
      let seconds = 0;
      run(car, 6, { ...HANDS_OFF, turn: 1 }, FLAT, () => {
        if (upOf(car.heft as NonNullable<Heavy["heft"]>) < 0.95) seconds += STEP;
      });
      expect(lies(car), name).toBe(false);
      expect(seconds, name).toBeLessThan(5);
    }
  });

  test("a hard crash from the side tips a van, and never a low car", () => {
    const leans = (name: string, hard: number) => {
      const car = make(name);
      car.vy = hard;
      crashTips(car, 0, hard);
      if (!car.heft) return 1;
      let low = 1;
      run(car, 3, null, FLAT, () => {
        low = Math.min(low, upOf(car.heft as NonNullable<Heavy["heft"]>));
      });
      return low;
    };
    expect(leans("ambulance", 13)).toBeLessThan(0.35);
    expect(leans("ambulance", 5)).toBe(1);
    expect(leans("merrow", 20)).toBe(1);
  });

  test("the same push gives exactly the same tumble", () => {
    const tumble = () => {
      const car = make("merrow");
      blast(car, 1, 2, 8.7);
      run(car, 3);
      return [spot(car), car.heft];
    };
    expect(tumble()).toEqual(tumble());
  });
});
