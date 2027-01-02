/** Playing in a town in the middle of a land: a day begins at a safehouse there, as in every other city. */
import { expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { evenGates, townSettings } from "../map/testing/testtown";
import { densOf } from "../shops/den";
import { Flow } from "../traffic/flow";
import { homesOf } from "./homes";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

test("a town without water has safehouses to begin at, with a garage and without a boat behind it", () => {
  const city = makeCity(townSettings(3, "field-1", evenGates(1, 3)));
  const homes = homesOf(city);
  expect(homes).toHaveLength(2);
  for (const { x, y } of homes) {
    const area = finderOf(city).areaAt(x, y);
    expect(area).toMatchObject({ inland: true });
  }
  const dens = densOf(city);
  expect(dens).toHaveLength(2);
  // Two looks, and never the Boathouse.
  const signs = dens.map((d) => d.title.sign);
  expect(new Set(signs).size).toBe(2);
  expect(signs).not.toContain("BAIT SHOP");

  const flow = new Flow(city);
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const [home] = homes as [(typeof homes)[0]];
  const world = new World(flow, home.x, home.y, parkedIn);
  const garages = world.dealers.all.filter((p) => p.front === "den");
  expect(garages).toHaveLength(2);
  expect(world.whereabouts().area?.zone).not.toMatch(/water|port/);
});
