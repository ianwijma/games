/** Playing in a town in the middle of a land: a day begins at a safehouse there, as in every other city. */
import { expect, test, vi } from "vitest";
import { parkedIn } from "../drive/parked";
import { finderOf } from "../map/finder";
import { makeCity } from "../map/generate";
import { ZONES } from "../map/settings";
import { evenGates, townSettings } from "../map/testing/testtown";
import { BUILDING, BUILDING_STRIDE, type Island } from "../map/types";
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

  // In the old quarter the screen does not speak of a waterfront.
  const [town] = city.islands as [Island];
  const old = town.buildingZone.indexOf(ZONES.indexOf("waterfront")) * BUILDING_STRIDE;
  expect(old).toBeGreaterThanOrEqual(0);
  const [x, y] = [town.buildings[old + BUILDING.x], town.buildings[old + BUILDING.y]];
  Object.assign(world.hero, { x, y });
  expect(world.whereabouts().area?.zone).toBe("Old town");
});

test("with more safehouses than looks, the looks come back in turn", () => {
  const city = makeCity({ ...townSettings(3, "field-1", evenGates(1, 3)), safehouses: 4 });
  const signs = densOf(city).map((d) => d.title.sign);
  expect(signs).toHaveLength(5);
  // Without the Boathouse there are three.
  expect(signs).not.toContain("BAIT SHOP");
  expect(new Set(signs.slice(0, 3)).size).toBe(3);
  expect(new Set(signs.slice(3)).size).toBe(2);

  // Water beside each of them, as a river would give: then one of them is the Boathouse. Another city, because who looks keeps what it saw.
  const wet = structuredClone(city);
  const [town] = wet.islands as [Island];
  for (const p of town.places.filter((one) => one.kind === "safehouse")) {
    town.places.push({ ...p, kind: "jetty" });
  }
  const looks = densOf(wet).map((d) => d.title.sign);
  expect(looks.filter((sign) => sign === "BAIT SHOP")).toHaveLength(1);
});
