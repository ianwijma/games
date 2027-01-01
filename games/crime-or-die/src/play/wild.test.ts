/** The cheat that gives everything nitro (feedback 315): every car, every boat, and the container ship. */
import { expect, test } from "vitest";
import { afloat, sails } from "../drive/boat";
import { type Boost, drive, HANDS_OFF, parked, STEP, speedOf } from "../drive/car";
import { FLEET, vehicleOf } from "../drive/vehicles";
import { DRIVES } from "../drive/vehicles/drives";
import type { Vehicle } from "../drive/vehicles/kind";
import { paddle } from "./afloat";
import { WILD } from "./tuning";
import { SHIP } from "./vessel";

const FULL = { ...HANDS_OFF, gas: 1 };
/** Metres per second that it goes after so many seconds with the gas down. */
function after(v: Vehicle, seconds: number, boost: Boost | null): number {
  const [car, float] = [parked(v, 0, 0, 0), afloat()];
  for (let t = 0; t < seconds; t += STEP) {
    if (v.name === SHIP.name) paddle(car, FULL, STEP, boost);
    else if (v.family === "boat") sails(car, float, FULL, STEP, undefined, undefined, true, boost);
    else drive(car, FULL, 1, 0, undefined, boost);
  }
  return speedOf(car);
}

test("everything goes about twice as fast with it, and nothing faster than the wire can tell", () => {
  for (const v of FLEET.filter((o) => DRIVES[o.drive].top > 1)) {
    const { top } = DRIVES[v.drive];
    const fast = after(v, 40, WILD);
    expect(fast, v.name).toBeGreaterThan(top * 1.7);
    expect(fast, v.name).toBeLessThan(195);
  }
});

test("the container ship gets there soon too, and without it nothing changed", () => {
  const ship = vehicleOf(SHIP.name);
  const { top } = DRIVES[ship.drive];
  expect(after(ship, 10, WILD)).toBeGreaterThan(top * 1.3);
  expect(after(ship, 10, null)).toBeLessThan(top);
  for (const name of ["splashback", "tax-haven", "merrow"]) {
    const v = vehicleOf(name);
    expect(after(v, 60, null), name).toBeLessThan(DRIVES[v.drive].top * 1.03);
  }
});
