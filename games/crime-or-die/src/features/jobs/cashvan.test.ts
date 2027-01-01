/** Jobs for the whole group, on the town alone: who is in one, and the cash van from the first look to the chop shop. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP, speedOf } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { testSpot } from "../../play/testspot";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { ASKS, type Jobs } from "./rules";
import { A_DAY, JOB_IDS, JOBS } from "./rules-list";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), railway: false });
const rides = Rides.of(city);
const SPOT = testSpot(city);

/** A town with so many who play, next to each other. */
function begin(many: number) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let all: World[] = [];
  const look = () => {
    const at = all[0]?.hero ?? SPOT;
    return { x0: at.x - 80, y0: at.y - 60, x1: at.x + 80, y1: at.y + 60 };
  };
  flow.advance(100, look());
  const first = new World(flow, SPOT.x, SPOT.y, parkedIn);
  all = [first];
  for (let k = 1; k < many; k++) {
    all.push(new World(flow, SPOT.x + k, SPOT.y, parkedIn, undefined, undefined, first.town));
  }
  for (const [k, w] of all.entries()) Object.defineProperty(w, "id", { value: `p${k}` });
  const { town } = first;
  town.police.strength = "off";
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      town.begin();
      for (const w of all) w.move({ ...HANDS_OFF, run: false });
      town.step();
      each?.();
    }
  };
  return { all, town, jobs: town.systems.jobs as Jobs, run };
}
type Setup = ReturnType<typeof begin>;
/** The van of the job. */
const vanOf = ({ town, jobs }: Setup) => town.loose.find((c) => jobs.has(c)) as Loose;
/** Two in the crew, and the van on its way. */
function starts(many = 2): Setup & { van: Loose } {
  const t = begin(many);
  for (const w of t.all) expect(t.jobs.join(w, "slow-money")).toBe(true);
  return { ...t, van: vanOf(t) };
}
/** Everybody beside the back door. */
const toDoor = ({ all, van }: Setup & { van: Loose }) => {
  all.forEach((w, k) => {
    const back = van.long / 2 + 0.8;
    const [c, s] = [Math.cos(van.dir), Math.sin(van.dir)];
    const x = van.x - c * back - s * (k - 0.5) * 0.8;
    Object.assign(w.hero, { x, y: van.y - s * back + c * (k - 0.5) * 0.8, v: 0, down: 0, z: 0 });
    w.vitals.health = 100;
  });
};
/** It stands, with whoever plays behind it. */
function stopped(many = 2) {
  const t = starts(many);
  t.van.damage = 50;
  toDoor(t);
  t.run(0.3, () => toDoor(t));
  return t;
}
/** Its guards are out of it, and the door is open. */
function opened(many = 2) {
  const t = stopped(many);
  for (const w of t.town.flow.people.walkers) if (w.hired) Object.assign(w, { hurt: true });
  for (const w of t.all) t.jobs.does(w, "work", true);
  t.run(8.6, () => toDoor(t));
  return t;
}

describe("the crew", () => {
  test("a job begins once everybody is in, and there is more in the van for more of them", () => {
    const { all, jobs, town } = begin(3);
    const [a, b, c] = all as [World, World, World];
    expect(jobs.join(a, "slow-money")).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "asks", crew: ["p0"] });
    const two = jobs.now?.pay ?? 0;
    expect(jobs.join(a, "slow-money")).toBe(false);
    expect(jobs.join(b, "slow-money")).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "asks", crew: ["p0", "p1"], pay: two });
    expect(town.loose.some((o) => jobs.has(o))).toBe(false);
    expect(jobs.join(c, "slow-money")).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "on", total: 8, enough: 5 });
    // Who roams free gets what a first day asks of so many.
    expect(jobs.now?.pay).toBeGreaterThan(two);
    expect(jobs.sight(c)).not.toBeNull();
  });

  test("two of three do not have to wait for the last one, who can still join", () => {
    const { all, jobs, run } = begin(3);
    const [a, b, c] = all as [World, World, World];
    jobs.join(a, "slow-money");
    expect(jobs.go(a), "not alone").toBe(false);
    jobs.join(b, "slow-money");
    expect(jobs.go(c), "not in it").toBe(false);
    expect(jobs.go(b)).toBe(true);
    expect(jobs.now).toMatchObject({ phase: "on", total: 7, enough: 4 });
    expect(jobs.join(c, "slow-money")).toBe(true);
    expect(jobs.now?.crew).toHaveLength(3);
    for (const w of all) jobs.leave(w as World);
    run(140);
    // And without a word it begins by itself.
    jobs.join(a, "slow-money");
    jobs.join(b, "slow-money");
    run(ASKS + 1);
    expect(jobs.now).toMatchObject({ phase: "on", crew: ["p0", "p1"] });
  });

  test("at the end of the day it is over", () => {
    const t = starts();
    t.jobs.stop();
    expect(t.jobs.now?.phase).toBe("over");
    expect(t.jobs.has(t.van)).toBe(false);
  });

  test("when nobody comes along it is as if nothing happened", () => {
    const { all, jobs, run } = begin(1);
    jobs.join(all[0] as World, "slow-money");
    run(ASKS + 1);
    expect(jobs.now).toBeNull();
    expect(jobs.shut("slow-money")).toBeNull();
    expect(jobs.done).toEqual([]);
  });

  test("somebody leaves and it goes on, and when all of them do it is over", () => {
    const t = starts(3);
    const [a, b, c] = t.all as [World, World, World];
    t.jobs.leave(a);
    expect(t.jobs.now).toMatchObject({ phase: "on", crew: ["p1", "p2"] });
    expect(t.jobs.sight(a)).toBeNull();
    t.jobs.leave(b);
    t.jobs.leave(c);
    expect(t.jobs.now?.phase).toBe("over");
    // The van is a car like every other now.
    expect(t.jobs.has(t.van)).toBe(false);
    t.run(12);
    expect(t.jobs.now).toBeNull();
  });

  test("it pays a part of the quota, the second one less, and there are no more than two others a day", () => {
    const t = begin(2);
    const { jobs } = t;
    const [a] = t.all as [World];
    jobs.quota = 10_000;
    for (const [k, id] of JOB_IDS.slice(0, A_DAY).entries()) {
      for (const w of t.all) expect(jobs.join(w, id)).toBe(true);
      const { pay = 0, safe = 0, total = 1, enough = 0 } = jobs.now ?? {};
      // Close to the part that is on the card, and round for each of them.
      const part = JOBS[id].pays * (k === 0 ? 1 : 0.6);
      expect(Math.abs(pay / 10_000 - part)).toBeLessThan(0.02);
      expect((pay / total / 2) % 5).toBe(0);
      expect(safe / pay).toBeCloseTo(enough / total, 5);
      for (const w of t.all) jobs.leave(w);
      t.run(12);
      // Not the same one again.
      expect(jobs.join(a, id)).toBe(false);
      expect(jobs.shut(id)).toBe(k === 0 ? "done" : "today");
    }
    // Who roams free only waits a bit for the same one.
    Object.assign(jobs, { quota: null });
    expect(jobs.shut("snow-day")).toBe("rests");
    expect(jobs.shut("slow-money")).toBeNull();
    t.run(130);
    expect(jobs.shut("snow-day")).toBeNull();
  });
});

describe("the cash van", () => {
  test("drives round at 30, out of sight and close by, and stays in its part of the city", () => {
    const t = starts();
    const { van, run, all } = t;
    const from = { x: van.x, y: van.y };
    expect(Math.hypot(van.x - SPOT.x, van.y - SPOT.y)).toBeGreaterThan(140);
    expect(t.town.hasSeat(van)).toBe(false);
    let [far, most] = [0, 0];
    run(60, () => {
      far = Math.max(far, Math.hypot(van.x - from.x, van.y - from.y));
      most = Math.max(most, speedOf(van));
    });
    expect(far).toBeGreaterThan(60);
    expect(far).toBeLessThan(700);
    expect(most).toBeLessThan(9.5);
    // From somewhere beside its way it drives as every car does.
    let went = 0;
    let last = { x: van.x, y: van.y };
    for (const w of all) Object.assign(w.hero, { x: van.x + 45, y: van.y + 45 });
    run(12, () => {
      went += Math.hypot(van.x - last.x, van.y - last.y);
      last = { x: van.x, y: van.y };
    });
    expect(went).toBeGreaterThan(35);
    expect(t.jobs.now?.step).toBe("stop");
  });

  test("a car across the road stops it, and its guards get out and shoot at the crew", () => {
    const t = starts();
    const { van, run, town, jobs } = t;
    const [a] = t.all as [World];
    const [c, s] = [Math.cos(van.dir), Math.sin(van.dir)];
    const block = town.free(vehicleOf("goliard"), [200, 0, 0], 0.5, 0, 0, 0);
    block.driven = false;
    Object.assign(block, { x: van.x + c * 22, y: van.y + s * 22, dir: van.dir + Math.PI / 2 });
    const beside = { x: block.x + c * 3, y: block.y + s * 3 };
    run(5.5, () => Object.assign(a.hero, { ...beside, v: 0 }));
    expect(jobs.now?.step).toBe("open");
    // It never touched it: the driver is paid by the hour.
    expect(van.damage).toBeLessThan(3);
    const guards = town.flow.people.walkers.filter((w) => w.hired);
    expect(guards).toHaveLength(2);
    expect(guards.every((w) => w.look.kind.name === "courier")).toBe(true);
    const health = a.vitals.health;
    run(9, () => Object.assign(a.hero, { x: van.x + 5, y: van.y + 5, v: 0, down: 0, z: 0 }));
    expect(a.vitals.health).toBeLessThan(health);
  });

  test("the back door takes eight seconds alone and four with two, and then the police come", () => {
    const seconds = (many: number, work: number) => {
      const t = stopped(many);
      const reported = vi.spyOn(t.town.police, "reported");
      for (const w of t.town.flow.people.walkers) if (w.hired) w.hurt = true;
      expect(t.jobs.sight(t.all[0] as World)?.can).toBe("work");
      for (const w of t.all.slice(0, work)) t.jobs.does(w, "work", true);
      let took = 0;
      t.run(12, () => {
        toDoor(t);
        if (t.jobs.now?.step === "open") took += STEP;
      });
      // Nobody guards it any more, so they can also drive off with all of it.
      expect(t.jobs.now?.step).toBe("bring");
      expect(reported).toHaveBeenCalledTimes(1);
      return took;
    };
    expect(Math.abs(seconds(2, 1) - 8)).toBeLessThan(0.6);
    expect(Math.abs(seconds(2, 2) - 4)).toBeLessThan(0.6);
    // A third one does not help.
    expect(Math.abs(seconds(3, 3) - 4)).toBeLessThan(0.6);
  });

  test("a sack goes from the van into a car, falls when somebody goes down, and pays everybody at the chop shop", () => {
    const t = opened();
    const { all, jobs, town, run, van } = t;
    const [a, b] = all as [World, World];
    const sight = () => jobs.sight(a);
    expect(sight()?.can).toBe("take");
    jobs.does(a, "take");
    // Right behind the van they could put it back in.
    expect(sight()).toMatchObject({ carries: true, can: "load" });
    // Down with it: then it lies there, and somebody else takes it.
    a.hero.down = 1;
    run(0.2);
    expect(sight()?.carries).toBe(false);
    expect(jobs.sight(b)?.lies).toHaveLength(1);
    const [x, y] = jobs.sight(b)?.lies[0] ?? [0, 0];
    Object.assign(b.hero, { x, y, down: 0 });
    run(0.2);
    expect(jobs.sight(b)?.can).toBe("take");
    jobs.does(b, "take");
    const car = town.free(vehicleOf("merrow"), [0, 0, 200], 0.5, van.x + 40, van.y, 0);
    car.driven = false;
    Object.assign(b.hero, { x: car.x, y: car.y + car.wide / 2 + 0.6, down: 0 });
    run(0.2);
    expect(jobs.sight(b)?.can).toBe("load");
    jobs.does(b, "load");
    expect(jobs.sight(b)).toMatchObject({ carries: false, loaded: 1 });
    // The rest by hand too, as many as fit.
    for (let k = 0; k < 7; k++) {
      toDoor(t);
      run(0.15);
      jobs.does(a, "take");
      Object.assign(a.hero, { x: car.x, y: car.y + car.wide / 2 + 0.6, down: 0 });
      run(0.15);
      jobs.does(a, "load");
    }
    Object.assign(a.hero, { x: car.x, y: car.y + car.wide / 2 + 0.6, down: 0 });
    run(0.15);
    expect(sight()?.loaded).toBe(5);
    const [, px, py] = sight()?.marks.find(([what]) => what === "drop") ?? ["", 0, 0];
    const before = [a.score, b.score];
    b.hero.car = car;
    Object.assign(car, { x: px, y: py, vx: 0, vy: 0 });
    run(4, () => Object.assign(car, { x: px, y: py, vx: 0, vy: 0 }));
    expect(jobs.now).toMatchObject({ brought: 5, phase: "on" });
    const each = Math.floor((jobs.now?.pay ?? 0) / 7 / 2) * 5;
    expect([a.score - (before[0] ?? 0), b.score - (before[1] ?? 0)]).toEqual([each, each]);
    expect(jobs.now?.each).toBe(each);
  });

  test("with the guards gone the whole van is yours, and it loses sacks in sharp bends", () => {
    const t = opened();
    const { jobs, run, van, town } = t;
    const [a] = t.all as [World];
    expect(town.hasSeat(van)).toBe(true);
    a.hero.car = van;
    run(0.2);
    expect(jobs.sight(a)?.loaded).toBe(7);
    const { x, y } = van;
    run(5, () => {
      // Round and round on the same spot, or it would end up in a house.
      const [vx, vy] = [Math.cos(van.dir) * 12, Math.sin(van.dir) * 12];
      Object.assign(van, { x, y, vx, vy, spin: 1.2, damage: 0 });
    });
    const left = jobs.sight(a)?.loaded ?? 0;
    expect(left).toBeLessThan(7);
    expect(left).toBeGreaterThan(3);
    expect(jobs.sight(a)?.lies.length).toBe(7 - left);
    // Straight on nothing falls out.
    run(5, () => Object.assign(van, { x, y, spin: 0, damage: 0 }));
    expect(jobs.sight(a)?.loaded).toBe(left);
  });

  test("a van that blows up burns all that is in it, and then it is over", () => {
    const t = starts();
    t.van.damage = 100;
    t.run(1);
    expect(t.jobs.now).toMatchObject({ phase: "over", lost: 7, brought: 0 });
  });
});
