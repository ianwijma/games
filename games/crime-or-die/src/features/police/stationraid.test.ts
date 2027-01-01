/** Officers who come down into a station after somebody (row 564): the stairs, the arrest, and back up when they find nobody. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { heightAt } from "../../map/terrain";
import type { City, System } from "../../map/types";
import { CREW, lookOf } from "../../people/folk";
import { HIDES, QUIET_BEAT, WAR } from "../../play/law";
import { Patrol } from "../../play/patrol";
import { StationFloor } from "../../play/stationfloor";
import { planOf, type Spot } from "../../play/stationplan";
import { walkAt } from "../../play/stationwalk";
import { type Wish, World } from "../../play/world";
import { isHall } from "../../shops/company";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });
const city: City = makeCity({
  ...defaults(),
  "transit-mix": "tram-and-express-and-metro",
  "downtown-place": "centre",
  "more-centres": "none",
});
const rides = Rides.of(city);

/** Somebody the police want walks into a station, with two officers right behind them. They stand on a platform then. */
function begin(system: System, heat = 1, which = 0) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const found = city.islands.flatMap(({ transit: t }, island) =>
    t.stations.filter((s) => t.lines[s.line]?.system === system).map((s) => ({ island, s })),
  )[which];
  if (!found) throw new Error(`No station of the ${system}`);
  const { island, s } = found;
  flow.advance(100, { x0: s.x - 60, y0: s.y - 60, x1: s.x + 60, y1: s.y + 60 });
  const me = new World(flow, s.x, s.y, parkedIn, undefined, rides);
  me.time = 100;
  const { travels, hero, town } = me;
  if (!travels) throw new Error("no trains");
  const { police } = town;
  police.strength = "normal";
  Object.assign(police, { beat: () => QUIET_BEAT });
  const walk = travels.walkOf(island, s.stop);
  const plan = planOf(walk);
  while (!plan.ready) plan.explore(5000);
  const way = plan.spots[plan.exits[0] as number] as Spot;
  const street = way.out as { x: number; y: number };
  // They come from this side, so nobody stands in a house.
  Object.assign(hero, { x: street.x, y: street.y, h: 0, v: 0 });
  let now = 100;
  const run = (seconds: number, each?: () => void, wish: Partial<Wish> = {}) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      me.time += STEP;
      flow.advance(now, {
        ...{ x0: hero.x - 60, y0: hero.y - 45, x1: hero.x + 60, y1: hero.y + 45 },
      });
      me.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  const car = town.free(vehicleOf("patrol"), [240, 240, 240], 0.4, street.x + 14, street.y, 0);
  car.aboard = [1, 2].map((k) => lookOf(CREW.officer, k));
  const unit = new Patrol(police);
  unit.adopt(car);
  police.units.push(unit);
  unit.leaveCar();
  unit.onStreet.forEach((w, k) => {
    Object.assign(w, { x: street.x + 3 + k, y: street.y + 1 });
  });
  police.accuse(me, heat);
  unit.chase(police.fileOf(me));
  /** Puts them in there, `floor` is the platform of this line. */
  const down = () => {
    const floor = s.floors.findIndex((f) => f.kind === "platform");
    const free = walk.onPlatform(s, floor, s.x, s.y);
    Object.assign(hero, { x: free.x, y: free.y, v: 0 });
    travels.now = { kind: "station", island, stop: s.stop, walk, at: free.at };
  };
  const inside = () => unit.onStreet.filter((w) => w.indoors !== null);
  const high = (w: Walker) => w.low + heightAt(city.terrain, w.x, w.y);
  return { me, hero, town, police, unit, run, down, inside, plan, walk, high, travels, street };
}

describe.each(["metro", "express"] as const)("a station of the %s", (system) => {
  test("they come after somebody, over the stairs and never through a wall, and arrest them", () => {
    const { me, run, down, inside, plan, high, hero } = begin(system);
    down();
    let [most, moved] = [0, 0];
    const levels = new Set<number>();
    let [took, caught] = [0, false];
    run(40, () => {
      caught ||= me.arrested;
      if (caught) return;
      took += STEP;
      hero.v = 0;
      most = Math.max(most, inside().length);
      for (const w of inside()) {
        moved++;
        levels.add(Math.round(w.low));
        // Always on a spot where somebody can stand.
        expect(plan.nearest(w.x, w.y, high(w), 1.6), `${w.x}, ${w.y}, ${w.low}`).not.toBe(-1);
      }
    });
    expect(most).toBe(2);
    expect(moved).toBeGreaterThan(100);
    // More than one step of the stairs.
    expect(levels.size).toBeGreaterThan(3);
    expect(caught, "arrested").toBe(true);
    expect(took).toBeLessThan(30);
  });

  test("they go up again when nobody is there any more, and stand on the street then", () => {
    const { me, police, unit, run, down, inside, travels, street, town } = begin(system);
    down();
    let most = 0;
    run(9, () => {
      most = Math.max(most, inside().length);
      me.hero.v = 0;
      me.hero.down = 0;
      Object.assign(police.fileOf(me), { grip: 0 });
    });
    expect(most).toBeGreaterThan(0);
    // Away with a train, and nobody saw where to.
    travels.now = null;
    let far = 60;
    const gone = () => Object.assign(me.hero, { x: street.x + far, y: street.y, h: 0, v: 0 });
    gone();
    police.forgives(me);
    run(35, gone);
    expect(inside()).toHaveLength(0);
    for (const w of unit.onStreet) expect(w.low).toBe(0);
    // And when nobody is near at all they are gone, and do not stand there for ever.
    far = 500;
    run(9, gone);
    expect(town.flow.people.walkers.filter((w) => w.duty)).toHaveLength(0);
  });

  test("from heat 3 on they shoot in there, and a bullet of whoever plays hits them", () => {
    const { me, hero, run, down, inside } = begin(system, WAR);
    down();
    let [shots, least] = [0, me.vitals.health];
    let hit: Walker | null = null;
    run(24, () => {
      hero.v = 0;
      least = Math.min(least, me.vitals.health);
      const [w] = inside().filter((o) => o.state === "fight");
      if (!w) return;
      shots++;
      const { hall } = me;
      if (hit || !hall) return;
      // Nobody stands in the line of fire.
      for (const p of hall.people) Object.assign(p, { job: "gone", back: 1e9, a: -1e6, b: -1e6 });
      // The page knows who of the street is down there, so a bullet stops in them.
      const dir = Math.atan2(w.y - hero.y, w.x - hero.x);
      const from = { x: hero.x, y: hero.y, h: hero.h, dir };
      hit = hall.trace(from, 30, [], me.raiders).walker ?? null;
    });
    expect(shots).toBeGreaterThan(0);
    expect(least).toBeLessThan(100);
    expect(hit).not.toBeNull();
  });
});

test("from every way out they get to the platform it leads to, over every kind of stairs", () => {
  const street = (x: number, y: number) => heightAt(city.terrain, x, y);
  const { hollows } = new Flow(city);
  let [stations, sides] = [0, 0];
  for (const [island, { transit: t }] of city.islands.entries()) {
    for (const stop of new Set(t.stations.map((s) => s.stop))) {
      const system = t.stops[stop]?.system;
      if (!system || system === "tram" || system === "bus") continue;
      const plan = planOf(walkAt(city, island, stop, (x, y) => -(hollows.at(x, y)?.z ?? 0)));
      while (!plan.ready) plan.explore(5000);
      if (plan.exits.length === 0) continue;
      stations++;
      const floor = new StationFloor(1, plan, system === "metro", street);
      const platforms = plan.spots.filter(
        ({ at: { on } }) => on.kind === "floor" && on.station.floors[on.floor]?.kind === "platform",
      );
      for (const exit of plan.exits) {
        const { way } = plan.wayOut(exit);
        // Half of the stations have two sides, each with its own stairs.
        const goal = platforms.find((s) => way[plan.spots.indexOf(s)] !== -1);
        expect(goal, `${system} ${island}:${stop} leads nowhere`).toBeDefined();
        if (!goal) continue;
        const [s, to] = [plan.spots[exit] as Spot, { x: goal.x, y: goal.y, h: 0 }];
        to.h = goal.at.z - street(goal.x, goal.y);
        sides++;
        const w = { x: s.x, y: s.y, low: s.at.z - street(s.x, s.y) };
        let path = floor.way(w, to);
        for (let k = 1; k < 1500 && path.length > 0; k++) {
          const next = path[0] as { x: number; y: number };
          const far = Math.hypot(next.x - w.x, next.y - w.y);
          const part = far > 0.3 ? 0.3 / far : 1;
          Object.assign(w, { x: w.x + (next.x - w.x) * part, y: w.y + (next.y - w.y) * part });
          w.low = floor.lands(w);
          if (part === 1) path.shift();
          // As when somebody they run after moves on: they think about their way again.
          if (k % 10 === 0) path = floor.way(w, to);
        }
        const off = Math.hypot(w.x - to.x, w.y - to.y);
        expect(off, `${system} ${island}:${stop}, exit ${exit}`).toBeLessThan(1);
        expect(Math.abs(w.low - to.h)).toBeLessThan(0.5);
      }
    }
  }
  expect(stations).toBeGreaterThan(10);
  expect(sides).toBeGreaterThan(30);
});

test("they see along the platform and up the stairs, but not through a floor or a pillar", () => {
  const { plan } = begin("metro");
  const street = (x: number, y: number) => heightAt(city.terrain, x, y);
  const floor = new StationFloor(1, plan, true, street);
  const spot = (s: Spot) => ({ x: s.x, y: s.y, h: s.at.z - street(s.x, s.y) });
  const all = plan.spots;
  let [open, shut] = [0, 0];
  for (let k = 0; k < all.length; k += 7) {
    const [a, b] = [all[k], all[(k * 31 + 5) % all.length]] as [Spot, Spot];
    const far = Math.hypot(a.x - b.x, a.y - b.y);
    if (far > 20) continue;
    if (floor.clear(spot(a), spot(b))) open++;
    else shut++;
    if (Math.abs(a.at.z - b.at.z) > 2 && far < 3) {
      expect(floor.clear(spot(a), spot(b))).toBe(false);
    }
  }
  expect(open).toBeGreaterThan(5);
  expect(shut).toBeGreaterThan(5);
  // From every way out there is a way to every platform.
  for (const n of plan.exits) {
    const from = spot(all[n] as Spot);
    const way = floor.way(from, spot(all[0] as Spot));
    expect(way.length).toBeGreaterThan(0);
  }
});
