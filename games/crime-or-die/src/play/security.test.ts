/** The guards of a hospital, for whoever makes trouble in there (feedback 268). */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { makeCity } from "../map/generate";
import { PRESETS } from "../map/presets";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { FULL } from "../people/health";
import { civicDoor } from "../shops/civic";
import { HOSPITAL_PLANS } from "../shops/hospitalplans";
import type { Inside } from "../shops/inside";
import { HELP } from "../shops/shift";
import type { Point } from "../shops/spots";
import { Flow } from "../traffic/flow";
import { PLAIN, testSpot } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });
const settings = { ...defaults(), ...PLAIN, "more-centres": "none" };
const city: City = makeCity(settings);
const begin = testSpot(city);

/** A city with this one in it. The small ones do not stand in the plain city. */
let islands: City | null = null;
const cityWith = (id: string): City => {
  if (!id.startsWith("small")) return city;
  const preset = PRESETS.find((p) => p.name === "Twelve islands");
  islands ??= makeCity({ ...defaults(), ...preset?.settings, seed: "ward-Twelve islands-3" });
  return islands;
};

/** Somebody who came into this hospital by the front door, a while ago. */
function start(id: string = HOSPITAL_PLANS[0]?.id ?? "", hour = 14) {
  const where = cityWith(id);
  const flow = new Flow(where);
  Object.assign(flow, { cars: 0, walkers: 0, hour });
  const at = where === city ? begin : testSpot(where);
  const world = new World(flow, at.x, at.y, parkedIn);
  const ward = world.hospitals.find((h) => h.mall?.civic?.site.id === id);
  if (!ward) throw new Error(`No ${id}`);
  const run = (seconds: number, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      world.time += STEP;
      world.step({ ...HANDS_OFF, run: false, ...wish });
    }
  };
  world.town.police.strength = "normal";
  [world.hero.x, world.hero.y] = civicDoor(ward);
  run(0.1);
  expect(world.visitMall(ward.key)).toBe(true);
  run(0.3);
  run(2.2, { toward: Math.atan2(ward.ux, -ward.uy), push: 1 });
  const s = world.inside;
  if (!s) throw new Error("not in");
  return { world, hero: world.hero, ward, run, s };
}
const put = (hero: World["hero"], s: Inside, p: Point) => {
  [hero.x, hero.y] = s.toMap(p.a, p.b);
};
const guardsOf = (s: Inside) => s.people.filter((p) => p.duty?.crew.who === "guard");
const here = (s: Inside) => guardsOf(s).filter((p) => p.duty?.here);
const hunts = (s: Inside) => s.people.filter((p) => (p.duty?.hunts ?? 0) > 0);
const visitor = (s: Inside) => s.people.findIndex((p) => p.duty?.here && !p.duty.crew.works);

describe("the guards of a hospital", () => {
  test("every one has a guard, but for the smallest, and more who only come when somebody calls", () => {
    for (const { id } of HOSPITAL_PLANS) {
      const { s } = start(id);
      const all = guardsOf(s);
      if (id !== "smallest") expect(all.length, id).toBeGreaterThan(HELP);
      expect(all.length - here(s).length, id).toBeGreaterThanOrEqual(HELP);
    }
  });

  test("where no guard is, they call for them at once", () => {
    const { world, s, run } = start("smallest");
    vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    expect(here(s)).toEqual([]);
    world.offends(s, visitor(s), false);
    run(0.1);
    expect(world.security.news?.what).toBe("calls");
    run(6);
    expect(here(s).length).toBe(HELP);
  });

  test("nobody minds who walks in, or who only takes something", () => {
    const { world, s, run } = start();
    const before = here(s).length;
    world.offends(s, null, false);
    run(20);
    expect(hunts(s)).toEqual([]);
    expect(here(s).length).toBeLessThanOrEqual(before);
    expect(world.security.news).toBeNull();
    expect(world.vitals.health).toBe(FULL);
  });

  test("the guard comes after whoever hits somebody, and hits back", () => {
    const { world, hero, s, run } = start();
    const [guard] = here(s);
    if (!guard) throw new Error("no guard");
    put(hero, s, { a: guard.a + 2.5, b: guard.b });
    world.offends(s, visitor(s), false);
    expect(world.security.news?.what).toBe("after");
    // Only those with a stick: a nurse does not fight.
    expect(new Set(hunts(s).map((p) => p.duty?.crew.who))).toEqual(new Set(["guard"]));
    run(4);
    expect(world.vitals.health).toBeLessThan(FULL);
    expect(world.law.heat).toBe(0);
  });

  test("they call for more, and those come in and go home again", () => {
    const { world, s, run } = start();
    const before = here(s).length;
    vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    world.offends(s, visitor(s), true);
    run(6.5);
    expect(world.security.news?.what).toBe("calls");
    run(4);
    expect(here(s).length).toBeGreaterThanOrEqual(before + HELP - 1);
    expect(hunts(s).length).toBeGreaterThanOrEqual(HELP);
    // Whoever stops gets away with it: no police.
    run(60);
    expect(hunts(s)).toEqual([]);
    expect(world.law.heat).toBe(0);
    run(60);
    expect(here(s).length).toBeLessThanOrEqual(before);
  });

  test("whoever goes on with all of them there gets the police, once", () => {
    const { world, s, run } = start();
    vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    const suspects = vi.spyOn(world.town.systems.desk, "suspects");
    for (let k = 0; k < 4; k++) world.offends(s, visitor(s), true);
    run(4);
    expect(suspects).not.toHaveBeenCalled();
    run(4);
    world.offends(s, visitor(s), true);
    run(1);
    expect(suspects).toHaveBeenCalledTimes(1);
    world.town.police.tick();
    expect(world.law.heat).toBe(2);
    expect(world.security.news?.what).toBe("police");
    world.offends(s, visitor(s), true);
    run(5);
    expect(suspects).toHaveBeenCalledTimes(1);
  });

  test("no police in a world without them", () => {
    const { world, s, run } = start();
    vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    world.town.police.strength = "off";
    for (let k = 0; k < 4; k++) world.offends(s, visitor(s), true);
    run(8);
    world.offends(s, visitor(s), true);
    run(2);
    expect(world.law.heat).toBe(0);
    expect(world.security.news?.what).toBe("calls");
  });

  test("whoever is knocked out by them is told who it was, and it is over", () => {
    const { world, s, run } = start();
    const beaten = vi.spyOn(world.fight, "beaten");
    world.vitals.health = 5;
    world.offends(s, visitor(s), true);
    for (let k = 0; k < 40 && world.vitals.condition === "up"; k++) run(0.25);
    expect(world.vitals.condition).not.toBe("up");
    expect(beaten.mock.calls.at(-1)?.[3]).toBe("guard");
    run(0.1);
    expect(hunts(s)).toEqual([]);
  });

  test("they come in one by one, keep apart, and take turns", () => {
    const { world, s, run } = start();
    const beaten = vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    for (let k = 0; k < 4; k++) world.offends(s, visitor(s), true);
    run(14);
    world.offends(s, visitor(s), true);
    run(6);
    const all = hunts(s);
    expect(all.length).toBe(HELP + 1);
    for (const p of all) {
      for (const q of all) {
        if (p !== q) expect(Math.hypot(p.a - q.a, p.b - q.b)).toBeGreaterThan(0.5);
      }
    }
    // Whoever stands still for a moment is not gone at once.
    beaten.mockClear();
    run(3);
    expect(beaten.mock.calls.length).toBeGreaterThan(2);
    expect(beaten.mock.calls.length).toBeLessThanOrEqual(6);
  });

  test("outside nobody comes after them, and after a while it is forgotten", () => {
    const { world, s, run } = start();
    vi.spyOn(world.fight, "beaten").mockImplementation(() => {});
    world.offends(s, visitor(s), true);
    run(1);
    world.inside = null;
    run(55);
    world.inside = s;
    run(1);
    const at = world.security.news?.at;
    world.offends(s, visitor(s), true);
    expect(world.security.news?.what).toBe("after");
    expect(world.security.news?.at).not.toBe(at);
  });
});
