/**
 * The mats of the chop shops in the list of who buys stolen things: behind those of the harbour and before those of the boats, with what the
 * map says of each. The chop shops are those of a small city, and the harbour beside them is on paper: `testdealers.ts`. All the others:
 * `mats.test.ts`. Where a chop shop can be: `chops.test.ts`.
 */
import { expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { Flow } from "../traffic/flow";
import { chopsOf } from "./chops";
import { crane, DX, DY, dealersOn } from "./testdealers";
import { PLAIN } from "./testspot";

vi.setConfig({ testTimeout: 60_000 });

const city = makeCity({ ...defaults(), ...PLAIN });
/** As the map has them, each at a spot of its own. */
const chops = () => chopsOf(city, new Flow(city).works);
/** A crane of which the mat lies there. */
const craneAt = (key: string, x: number, y: number) => crane(key, x + DX * 19.5, y + DY * 19.5);

test("first the harbour, then the chop shops, and then who buys boats, each as the map has it", () => {
  const all = chops();
  expect(all.length).toBeGreaterThan(2);
  const docks = () => [{ x: 1, y: 2, dx: 1, dy: 0, foot: { x: 3, y: 4 } }];
  // Far out at sea.
  const machines = [craneAt("a", 90_000, 0)];
  const [ship, ...others] = dealersOn({ city, machines, docks }).dealers.all.filter(
    (p) => p.what !== "loads" && p.what !== "press",
  );
  expect(ship?.what).toBe("export");
  expect(others.pop()?.what).toBe("dock");
  const names = {
    parts: ["Spare Me", "Every part belonged to somebody."],
    dads: ["Dad's Other Garage", "Mum does not know about this one."],
    valet: ["Valet Parking", "You get a ticket. You never get the car."],
    den: ["Safehouse Garage", "Drive in. Walk out. Forget about it."],
  };
  expect(others).toEqual(
    all.map(({ front, x, y, dx, dy, wall }) => {
      const [name, slogan] = names[front];
      return { what: "chop", name, slogan, x, y, dx, dy, crane: null, front, wall };
    }),
  );
});

test("one closer than 40 metres to the harbour is not there, and all the others are", () => {
  const all = chops();
  const [first, second] = all;
  if (!first || !second) throw new Error("Too few of them");
  const left = (far: number, to: number) => {
    const machines = [
      craneAt("far", 90_000, 0),
      craneAt("near", first.x + Math.cos(to) * far, first.y + Math.sin(to) * far),
    ];
    const pads = dealersOn({ city, machines }).dealers.all.filter((p) => p.what === "chop");
    return pads.map((p) => all.findIndex((c) => c.x === p.x && c.y === p.y));
  };
  const everyone = all.map((_, k) => k);
  for (const to of [0, 1.5, 3, 4.5]) {
    expect(left(39.9, to), `${to}`).toEqual(everyone.slice(1));
    expect(left(40.1, to), `${to}`).toEqual(everyone);
  }
});
