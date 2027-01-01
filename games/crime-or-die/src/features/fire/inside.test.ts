/** Firefighters who go into a building with a hose, and put out every flame in there (feedback 267). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Guest } from "../../play/guest";
import { PLAIN } from "../../play/testspot";
import { World } from "../../play/world";
import { shopId } from "../../shops/company";
import { floorAt } from "../../shops/floors";
import { squaresOf } from "../../shops/squares";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);

let world: World;
let flow: Flow;
let ward: Unit;
let now = 100;
const look = () => {
  const { x, y } = world?.hero ?? { x: 0, y: 0 };
  return { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 };
};
function run(seconds: number, each?: () => void) {
  for (let t = 0; t < seconds - 1e-9; t += STEP) {
    now += STEP;
    flow.advance(now, look());
    world.step({ ...HANDS_OFF, run: false });
    each?.();
  }
}
const idOf = (u: Unit) => shopId(hashText(u.key));
/** Whoever looks at one floor of it. */
const viewer = (u: Unit | null): Pick<Guest, "shop" | "hero"> => ({
  shop: u ? idOf(u) : 0,
  hero: world.hero,
});
/** Sets a part of a floor on fire, `part` of the way to the back. */
function lights(u: Unit, part: number, many = 6) {
  const { town } = world;
  const all = squaresOf(u, town.stands.roomIn(u).room);
  const mid = all[Math.floor(all.length * part)];
  if (!mid) throw new Error("No floor");
  const [x, y] = onMapOf(u, (mid.a0 + mid.a1) / 2, (mid.b0 + mid.b1) / 2);
  for (let k = 0; k < many; k++) town.systems.fire.spread.catches(x, y, 0, idOf(u), 9, null);
  return { x, y };
}
const crew = (): Walker[] => flow.people.walkers.filter((w) => w.kind.name === "firefighter");
/** Until an engine stands before the building. */
function comes() {
  // Nobody has to wait for the call in a test.
  for (const b of world.town.systems.fire.spread.blazes) b.calls = 0;
  for (let t = 0; t < 60 && crew().length === 0; t += 0.5) {
    run(0.5);
    for (const b of world.town.systems.fire.spread.blazes) b.calls = 0;
  }
  expect(crew()).toHaveLength(2);
}
const flames = () => world.town.systems.fire.spread.all.length;

beforeEach(() => {
  now = 100;
  flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 15, walkers: 0, hour: 14 });
  world = undefined as unknown as World;
  flow.advance(100, look());
  world = new World(flow, 0, 0, parkedIn);
  world.town.police.strength = "off";
  const [first] = world.hospitals.filter((u) => (u.mall?.levels ?? 1) > 1);
  if (!first) throw new Error("No hospital with stairs");
  ward = first;
  const [x, y] = onMapOf(ward, ward.wide / 2, -9);
  Object.assign(world.hero, { x, y });
  run(1);
});

describe("firefighters inside", () => {
  test("each takes a hose in, stands close to a flame, and it goes out", () => {
    lights(ward, 0.5);
    comes();
    let [inside, sprayed, close] = [0, 0, Number.POSITIVE_INFINITY];
    let seconds = 0;
    while (flames() > 0 && seconds < 90) {
      run(0.1);
      seconds += 0.1;
      const lines = world.town.systems.fire.hosesFor(viewer(null));
      inside = Math.max(inside, crew().filter((w) => w.indoors).length);
      for (const { line, spray } of lines) {
        expect(line.length).toBeGreaterThan(0);
        // From the engine on, and it ends in their hands.
        const end = line.at(-1);
        expect(crew().some((w) => end && Math.hypot(w.x - end.x, w.y - end.y) < 0.01)).toBe(true);
        if (!spray || !end) continue;
        sprayed++;
        close = Math.min(close, Math.hypot(spray.x - end.x, spray.y - end.y));
      }
      // No water on the wall any more.
      expect(flow.brigade.jets).toHaveLength(0);
    }
    expect(flames()).toBe(0);
    expect(inside).toBe(2);
    expect(sprayed).toBeGreaterThan(20);
    expect(close).toBeLessThan(5.3);
    // Back along the hose, and off they go.
    let least = Number.POSITIVE_INFINITY;
    for (let t = 0; t < 40 && crew().length > 0; t += 0.5) {
      run(0.5);
      least = Math.min(least, ...crew().map((w) => (w.indoors ? 1 : 0)));
    }
    expect(crew()).toHaveLength(0);
    expect(world.town.systems.fire.hosesFor(viewer(null))).toEqual([]);
    expect(flow.brigade.runs).toHaveLength(0);
  });

  test("in every hospital they get close to the flames, and hardly ever spray through a wall", () => {
    let [sprays, walls] = [0, 0];
    for (const u of world.hospitals) {
      ward = u;
      const [x, y] = onMapOf(u, u.wide / 2, -9);
      Object.assign(world.hero, { x, y });
      run(1);
      const above = u.mall && floorAt(u.mall, 1);
      for (const floor of [u, ...(above ? [above] : [])]) {
        lights(floor, 0.35, 3);
        comes();
        for (let t = 0; t < 150 && flames() > 0; t += 0.2) {
          run(0.2);
          for (const v of [viewer(null), viewer(floor)]) {
            for (const { line, spray } of world.town.systems.fire.hosesFor(v)) {
              const end = line.at(-1);
              if (!spray || !end) continue;
              sprays++;
              if (Math.hypot(spray.x - end.x, spray.y - end.y) > 5.3) walls++;
            }
          }
        }
        expect(flames(), floor.key).toBe(0);
        for (let t = 0; t < 60 && crew().length > 0; t += 0.5) run(0.5);
        expect(crew(), floor.key).toHaveLength(0);
      }
    }
    expect(sprays).toBeGreaterThan(200);
    expect(walls / sprays).toBeLessThan(0.05);
  });

  test("up the stairs too, and only who is on that floor sees them there", () => {
    const up = ward.mall && floorAt(ward.mall, 1);
    if (!up) throw new Error("No first floor");
    lights(up, 0.4, 3);
    comes();
    let [there, seen] = [false, false];
    for (let t = 0; t < 120 && flames() > 0; t += 0.2) {
      run(0.2);
      const above = crew().filter((w) => w.indoors?.level === 1);
      if (above.length === 0) continue;
      there = true;
      const [w] = above as [Walker];
      expect(world.town.isSeen(viewer(up), w)).toBe(true);
      expect(world.town.isSeen(viewer(ward), w)).toBe(false);
      expect(world.town.isSeen(viewer(null), w)).toBe(false);
      const [own, below] = [viewer(up), viewer(null)].map((v) =>
        world.town.systems.fire.hosesFor(v),
      );
      expect(below?.every(({ spray }) => spray === null) || above.length === 1).toBe(true);
      seen ||= own?.some(({ spray }) => spray !== null) ?? false;
    }
    expect(flames()).toBe(0);
    expect(there).toBe(true);
    expect(seen).toBe(true);
  });

  test("when both of them are down it burns on, until another engine comes", () => {
    lights(ward, 0.5, 8);
    comes();
    run(3);
    const first = crew();
    for (const w of first) flow.people.hit(w, 9, 0, false, true);
    run(2);
    expect(first.every((w) => w.hurt)).toBe(true);
    expect(
      world.town.systems.fire.hosesFor(viewer(null)).every(({ spray }) => spray === null),
    ).toBe(true);
    let others = false;
    for (let t = 0; t < 120 && flames() > 0; t += 0.5) {
      run(0.5);
      others ||= crew().some((w) => !first.includes(w));
    }
    expect(others).toBe(true);
    expect(flames()).toBe(0);
  });

  test("somebody drives off with the engine: they come out, and walk home", () => {
    lights(ward, 0.5, 8);
    comes();
    for (let t = 0; t < 20 && !crew().every((w) => w.indoors); t += 0.2) run(0.2);
    const [r] = flow.brigade.runs;
    if (!r) throw new Error("No engine");
    flow.bodies = flow.bodies.filter((b) => b !== r.b);
    const all = crew();
    run(25);
    expect(all.every((w) => w.indoors === null && !w.duty)).toBe(true);
  });
});
