/** The jobs "Reality Check" and "Compact Cars" on the town alone, and which cards are on the phone every day. */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { testSpot } from "../../play/testspot";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import { cardsOf, DEFS, goalOf, JOB_IDS, JOBS, listOf } from "./rules-list";
import type { JobId, JobSight } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity(defaults());
const rides = Rides.of(city);
const SPOT = testSpot(city);

function starts(id: JobId, many = 2, police: "normal" | "off" = "off") {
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
  town.police.strength = police;
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      town.begin();
      for (const w of all) {
        w.vitals.health = 100;
        w.move({ ...HANDS_OFF, run: false });
      }
      town.step();
      each?.();
    }
  };
  const { jobs } = town.systems;
  for (const w of all) expect(jobs.join(w, id)).toBe(true);
  const [a, b] = all as [World, World];
  const sight = (w = a) => jobs.sight(w) as JobSight;
  return { all, a, b, town, jobs, run, sight, flow };
}

describe("the goal of a job", () => {
  test("every one says what counts, where it goes, and has a list of what to do", () => {
    for (const id of JOB_IDS) {
      const { to, says } = JOBS[id];
      expect(to).toMatch(/^to the /);
      const all = listOf(id, null);
      expect(all.length, id).toBeGreaterThan(1);
      expect(all.every(({ is }) => is === "next")).toBe(true);
      const last = listOf(id, all.at(-1)?.step ?? null);
      expect(last.map(({ is }) => is)).toEqual([...all.slice(1).map(() => "done"), "now"]);
      for (const text of Object.values(says)) expect(text.split(" ").length, text).toBeLessThan(9);
      // A step that it does not have would leave the list without one for now, or the screen with only its name.
      const { aside = {}, alone = {} } = DEFS[id];
      for (const step of [aside, alone].flatMap((of) => Object.entries(of).flat())) {
        expect(Object.keys(says), id).toContain(step);
      }
    }
    // Whoever is the star does the same step as who films them.
    expect(listOf("reality-check", "act")).toEqual(listOf("reality-check", "film"));
  });

  test("on the way there, enough of it, passed, or too much is lost", () => {
    const now = { total: 12, enough: 7, brought: 0, got: 0, lost: 0 };
    expect(goalOf(now)).toBe("goes");
    expect(goalOf({ ...now, got: 6 })).toBe("goes");
    expect(goalOf({ ...now, got: 5, brought: 2 })).toBe("has");
    expect(goalOf({ ...now, brought: 7, got: 0, lost: 5 })).toBe("passed");
    expect(goalOf({ ...now, lost: 5 })).toBe("goes");
    expect(goalOf({ ...now, lost: 6 })).toBe("fails");
  });
});

describe("the cards on the phone", () => {
  test("three a day, other ones on other days, always with one that is bigger than quick", () => {
    const seen = new Set<string>();
    for (let day = 1; day <= 30; day++) {
      const cards = cardsOf(city.code, day, true);
      expect(cards).toHaveLength(3);
      expect(new Set(cards).size).toBe(3);
      expect(cards.some((id) => JOBS[id].size !== "quick")).toBe(true);
      expect(cardsOf(city.code, day, true)).toEqual(cards);
      seen.add(cards.join());
    }
    expect(seen.size).toBeGreaterThan(1);
  });

  test("who roams free can do all of them, and without the police there is nothing to film", () => {
    expect(cardsOf(city.code, null, true)).toEqual([...JOB_IDS]);
    expect(cardsOf(city.code, null, false)).not.toContain("reality-check");
    const t = starts("slow-money");
    t.jobs.stop();
    t.run(12);
    expect(t.jobs.join(t.a, "reality-check")).toBe(false);
  });
});

describe("Reality Check", () => {
  /** Bob drives the camera van on an open road, and Ann stands so far before it, or behind it. */
  const films = (heat: number) => {
    const t = starts("reality-check", 2, "normal");
    const van = t.town.loose.find((c) => c.vehicle.name === "packhorse") as Loose;
    const place = (far: number, aside = 0) => {
      t.b.hero.car = van;
      Object.assign(van, { x: SPOT.x, y: SPOT.y, dir: 0, vx: 0, vy: 0, spin: 0, damage: 0 });
      Object.assign(t.a.hero, { x: SPOT.x + far, y: SPOT.y + aside, v: 0, down: 0, z: 0, h: 0 });
      Object.assign(t.town.police.fileOf(t.a), { heat });
    };
    place(15);
    t.run(0.3, () => place(15));
    return { ...t, van, place };
  };

  test("the first one is the star, and has another line than who films", () => {
    const t = starts("reality-check", 2, "normal");
    expect(t.jobs.now).toMatchObject({ step: "camera", total: 12, enough: 7 });
    // As long as nobody has the van all of them look for that. Trouble without a camera counts for nothing (feedback 269).
    expect([t.sight(t.a).step, t.sight(t.b).step]).toEqual([null, null]);
    const filmed = films(0);
    expect([filmed.sight(filmed.a).step, filmed.sight(filmed.b).step]).toEqual(["act", null]);
    const four = starts("reality-check", 4, "normal");
    const van = four.town.loose.find((c) => c.vehicle.name === "packhorse") as Loose;
    (four.all[3] as World).hero.car = van;
    four.run(0.3);
    expect(four.all.map((w) => four.sight(w).step)).toEqual(["act", "act", null, null]);
  });

  test("alone, as a test, it says that you have to drive the van yourself", () => {
    const t = starts("reality-check", 1, "normal");
    expect(t.jobs.go(t.a, true)).toBe(true);
    const van = t.town.loose.find((c) => c.vehicle.name === "packhorse") as Loose;
    const stays = () => {
      Object.assign(van, { x: SPOT.x, y: SPOT.y, vx: 0, vy: 0, spin: 0, damage: 0 });
      Object.assign(t.town.police.fileOf(t.a), { heat: 3 });
    };
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ phase: "on", step: "camera" });
    // Trouble on foot is not on the tape.
    t.run(9, stays);
    expect(t.jobs.now?.got).toBe(0);
    t.a.hero.car = van;
    t.run(9, stays);
    expect(t.sight().step).toBe("solo");
    expect(t.jobs.now?.got).toBe(1);
    t.a.hero.car = null;
    t.run(0.3, stays);
    expect(t.sight().step).toBe("camera");
  });

  test("only what is before the camera counts, and more with more police", () => {
    const wild = films(3);
    wild.run(8, () => wild.place(15));
    expect(wild.jobs.now).toMatchObject({ step: "film", got: 1, brought: 0 });
    expect(wild.sight().cone?.[3]).toBe(true);
    wild.run(8, () => wild.place(-15));
    expect(wild.jobs.now?.got).toBe(1);
    expect(wild.sight().cone?.[3]).toBe(false);
    wild.run(8, () => wild.place(60));
    expect(wild.jobs.now?.got).toBe(1);
    const calm = films(0);
    calm.run(8, () => calm.place(15));
    expect(calm.jobs.now?.got).toBe(0);
  });

  test("a full tape goes to the video shop, and only then everybody is paid", () => {
    // Not at heat 5: whoever lasts there earns something for that alone.
    const t = films(4);
    t.run(76, () => t.place(15));
    expect(t.jobs.now).toMatchObject({ step: "studio", got: 12, brought: 0 });
    const before = [t.a.score, t.b.score];
    const [, x, y] = t.sight().marks.find(([what]) => what === "drop") ?? ["", 0, 0];
    expect(Math.hypot(x - SPOT.x, y - SPOT.y)).toBeGreaterThan(200);
    const there = () => Object.assign(t.van, { x, y, vx: 0, vy: 0, spin: 0, damage: 0 });
    t.run(6, there);
    const { each = 0, brought = 0, phase } = t.jobs.now ?? {};
    expect([brought, phase]).toEqual([12, "over"]);
    expect(t.jobs.won).toEqual(["reality-check"]);
    expect([t.a.score, t.b.score].map((n, k) => n - (before[k] ?? 0))).toEqual([each, each]);
    expect(each).toBeGreaterThan(100);
  });

  test("a van that blows up takes the tape with it", () => {
    const t = films(5);
    t.run(20, () => t.place(15));
    expect(t.jobs.now?.got).toBeGreaterThan(2);
    t.b.hero.car = null;
    t.van.damage = 100;
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ phase: "over", brought: 0, lost: 12 });
    expect(t.jobs.won).toEqual([]);
  });
});

describe("Compact Cars", () => {
  const prizesOf = (t: ReturnType<typeof starts>) =>
    t.town.loose.filter((c) => t.jobs.keeps(c) && c.damage < 100);
  const guards = (t: ReturnType<typeof starts>) => t.flow.people.walkers.filter((w) => w.hired);

  test("a row of purple cars on a lot, with some of the gang who know of nothing", () => {
    const t = starts("compact-cars");
    expect(t.jobs.now).toMatchObject({ step: "yard", total: 6, enough: 4, lost: 0 });
    const cars = prizesOf(t);
    expect(cars).toHaveLength(6);
    for (const c of cars) expect(t.town.hasSeat(c)).toBe(true);
    const [first] = cars as [Loose];
    for (const c of cars) expect(Math.hypot(c.x - first.x, c.y - first.y)).toBeLessThan(70);
    expect(guards(t)).toHaveLength(2);
    expect(guards(t).every((w) => w.state === "work")).toBe(true);
  });

  test("one that is off the lot wakes them, and in the press it is a cube that pays", () => {
    const t = starts("compact-cars");
    const [car] = prizesOf(t) as [Loose];
    t.a.hero.car = car;
    t.run(0.3);
    expect(t.sight().step).toBe("press");
    expect(t.sight(t.b).step).toBeNull();
    const [, x, y] = t.sight().marks.find(([what]) => what === "place") ?? ["", 0, 0];
    Object.assign(car, { x: x + 40, y, vx: 0, vy: 0 });
    t.run(0.3);
    expect(t.jobs.now?.got).toBe(1);
    expect(guards(t)).toHaveLength(3);
    const [, px, py] = t.sight().marks.find(([what]) => what === "drop") ?? ["", 0, 0];
    Object.assign(car, { x: px, y: py, vx: 0, vy: 0, spin: 0 });
    t.run(0.3);
    const before = [t.a.score, t.b.score];
    const pad = t.town.systems.dealers.at(car);
    expect(pad?.what).toBe("press");
    if (pad) t.town.systems.dealers.sell(car, pad);
    t.a.hero.car = null;
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ brought: 1, got: 0, lost: 0 });
    const each = t.jobs.now?.each ?? 0;
    expect([t.a.score, t.b.score].map((n, k) => n - (before[k] ?? 0))).toEqual([each, each]);
  });

  test("one that burns is lost, and when nobody goes back after the first that was it", () => {
    const t = starts("compact-cars");
    const [one, two] = prizesOf(t) as [Loose, Loose];
    one.damage = 100;
    t.run(0.3);
    expect(t.jobs.now?.lost).toBe(1);
    const press = t.town.systems.dealers.all.find((p) => p.what === "press");
    if (press) Object.assign(two, { x: press.x, y: press.y });
    t.run(0.2);
    if (press) t.town.systems.dealers.sell(two, press);
    t.run(27);
    expect(t.jobs.now).toMatchObject({ phase: "over", brought: 1 });
  });
});
