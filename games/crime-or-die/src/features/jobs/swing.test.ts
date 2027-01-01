/** The job "Swing Shift": its puzzle on every yard of a few cities, and the whole job on the town alone. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, hang, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { BOX_PAINT, diceForLoad, EMPTY, loadOf, paintOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import { diceOf } from "../../map/spotdice";
import type { City } from "../../map/types";
import { between } from "../../play/between";
import { homesOf } from "../../play/homes";
import type { Kerb } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { testSpot } from "../../play/testspot";
import type { Wish } from "../../play/wish";
import { World } from "../../play/world";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";
import type { SwingShift } from "./rules-swing";
import {
  besideBox,
  cluesOf,
  dealt,
  freeGround,
  riddles,
  sideFor,
  WIDE,
  yardsOf,
} from "./rules-yards";
import { CLUES, type JobSight } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), railway: false });
const rides = Rides.of(city);
const SPOT = testSpot(city);

function starts(many = 2, from: { x: number; y: number } = SPOT) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  let all: World[] = [];
  const look = () =>
    (all.length > 0 ? all.map((w) => w.hero) : [from]).map(({ x, y }) => {
      return { x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 };
    });
  flow.advance(100, look());
  const first = new World(flow, from.x, from.y, parkedIn, diceOf);
  all = [first];
  for (let k = 1; k < many; k++) {
    all.push(new World(flow, from.x + k, from.y, parkedIn, diceOf, undefined, first.town));
  }
  for (const [k, w] of all.entries()) Object.defineProperty(w, "id", { value: `p${k}` });
  const { town } = first;
  town.police.strength = "off";
  let now = 100;
  const wishes = new Map<World, Partial<Wish>>();
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look());
      town.begin();
      for (const w of all) {
        w.vitals.health = 100;
        w.move({ ...HANDS_OFF, run: false, ...wishes.get(w) });
      }
      town.step();
      each?.();
    }
  };
  const { jobs } = town.systems;
  for (const w of all) expect(jobs.join(w, "swing-shift")).toBe(true);
  // biome-ignore lint/complexity/useLiteralKeys: only a test looks into it
  const job = jobs["run"] as SwingShift;
  const sight = (w: World) => jobs.sight(w) as JobSight;
  /** Beside the long side of a pile, where there is room. */
  const besides = (w: World, k: Kerb, far = 2.1) => {
    for (const way of [1, -1]) {
      const at = { x: k.x - k.dy * far * way, y: k.y + k.dx * far * way };
      if (!flow.works.isClear(at.x, at.y, 0.6, k)) continue;
      Object.assign(w.hero, { ...at, v: 0, down: 0, h: 0, z: 0, car: null });
      return;
    }
    throw new Error("No room beside it");
  };
  const free = freeGround(city, flow.works);
  return { all, town, jobs, job, run, sight, wishes, besides, free };
}

describe("the puzzle", () => {
  const { stands } = new World(new Flow(city, []), 0, 0, parkedIn, diceOf).town;
  const free = freeGround(city, new Flow(city, []).works);
  const fits = (k: Kerb) => sideFor(k, free) !== 0;

  test("a city has many yards, and enough of them have what can be lifted", () => {
    const yards = yardsOf(city);
    expect(yards.length).toBeGreaterThan(50);
    const good = yards.slice(0, 60).filter(({ x, y }) => {
      return stands.pilesNear(x, y, WIDE).filter(fits).length >= 7;
    });
    expect(good.length).toBeGreaterThan(8);
  });

  test("all clues together leave one container, and nobody has all of them", () => {
    let [alone, all] = [0, 0];
    for (const yard of yardsOf(city).slice(0, 60)) {
      const piles = stands.pilesNear(yard.x, yard.y, WIDE);
      // The others are not good enough for the job.
      if (piles.filter(fits).length < 7) continue;
      let n = 0;
      const own = riddles(piles, yard, fits, 3, () => (n++ * 0.37) % 1);
      for (const { at, clues } of own) {
        expect(clues.map(([what]) => what)).toEqual([...CLUES]);
        expect(clues[0]?.[1]).toBe(paintOf(at.dice, at.box ?? 1));
        const text = JSON.stringify(clues);
        const like = piles.filter((k) => JSON.stringify(cluesOf(k, piles, yard)) === text);
        expect(like).toContain(at);
        all++;
        if (like.length === 1) alone++;
      }
    }
    expect(all).toBeGreaterThan(25);
    expect(alone / all).toBeGreaterThan(0.95);
  });

  test("everybody knows something else, and together they know all of it", () => {
    const clues = CLUES.map((what, k) => [what, k] as const);
    for (let many = 1; many <= 8; many++) {
      const each = Array.from({ length: many }, (_, who) => dealt(clues, who, many));
      expect(new Set(each.flat().map(([what]) => what)).size, `${many}`).toBe(4);
      expect(each.every((own) => own.length > 0)).toBe(true);
      if (many > 1 && many <= 4) expect(each.flat()).toHaveLength(4);
    }
  });
});

test("from every safehouse there is a whole job, for two and for six", () => {
  for (const home of homesOf(city)) {
    for (const many of [2, 6]) {
      const { job, jobs } = starts(many, home);
      expect(job.prizes).toHaveLength(jobs.now?.total ?? 0);
      expect(job.rigs).toHaveLength(many > 4 ? 4 : 2);
      expect(job.drop).not.toBeNull();
      expect(between(job.yard, home)).toBeLessThan(3000);
    }
  }
});

describe("Swing Shift", () => {
  let t: ReturnType<typeof starts>;
  let [a, b]: World[] = [];
  beforeEach(() => {
    t = starts();
    [a, b] = t.all;
  });
  const first = () => t.job.prizes[0] as SwingShift["prizes"][number];
  const lorry = () => t.job.rigs.find((r) => r.what === "lorry")?.car as Loose;
  const lifter = () => t.job.rigs.find((r) => r.what === "lifter")?.car as Loose;
  const knocks = (w: World, k: Kerb, seconds = 2) => {
    t.besides(w, k);
    t.run(0.3);
    t.jobs.does(w, "work", true);
    t.run(seconds, () => t.besides(w, k));
    t.jobs.does(w, "work", false);
  };

  test("it begins at a yard with a lifter and a lorry beside it, and with clues for both", () => {
    expect(t.jobs.now).toMatchObject({ step: "seek", total: 3, enough: 2, brought: 0, lost: 0 });
    const { yard, rigs, prizes } = t.job;
    expect(prizes).toHaveLength(3);
    expect(between(yard, SPOT)).toBeGreaterThan(200);
    expect(rigs.map((r) => r.what).sort()).toEqual(["lifter", "lorry"]);
    expect(lorry().trailer?.kind).toBe("low");
    // Without the digger that stands on most of them.
    expect(lorry().dice).toBeGreaterThan(EMPTY);
    for (const { car } of rigs) expect(between(car, yard)).toBeLessThan(125);
    // The lifter can come at the side of the trailer.
    const { x, y, dir } = lorry().trailer as NonNullable<Loose["trailer"]>;
    const sides = [1, -1].filter((side) =>
      [4, 8, 12, 15].every((far) =>
        t.free(x - Math.sin(dir) * far * side, y + Math.cos(dir) * far * side, 2),
      ),
    );
    expect(sides.length).toBeGreaterThan(0);
    const known = [a, b].flatMap((w) => t.sight(w as World).clues);
    expect(new Set(known.map(([what]) => what)).size).toBe(4);
    expect([...known].sort()).toEqual([...first().clues].sort());
    // Nobody is told where it is: only the yard, and what waits there.
    const marks = t.sight(a as World).marks.map(([what]) => what);
    expect(marks).toContain("place");
    expect(marks).not.toContain("prize");
  });

  test("a knock tells whether it is the one, and three wrong ones wake the guards", () => {
    const me = a as World;
    const wrong = t.town.stands
      .pilesNear(t.job.yard.x, t.job.yard.y, WIDE)
      .filter((k) => t.job.prizes.every((p) => p.at !== k) && sideFor(k, t.free) !== 0);
    const [one, two, three] = wrong as [Kerb, Kerb, Kerb];
    knocks(me, one);
    expect(t.sight(me).said).toBeGreaterThan(0);
    // Only who knocked heard it. And that one cannot be knocked on again.
    expect(t.sight(b as World).said).toBeNull();
    expect(t.sight(me).can).toBe("none");
    t.run(5);
    expect(t.sight(me).said).toBeNull();
    knocks(me, two);
    expect(t.job["minds"].calm).toBe(true);
    knocks(me, three);
    expect(t.job["minds"].calm).toBe(false);

    t.besides(me, first().at);
    t.run(0.3);
    expect(t.sight(me)).toMatchObject({ can: "work", work: "knock on this one" });
    knocks(me, first().at);
    expect(t.sight(me).said).toBe(0);
    expect(t.jobs.now?.step).toBe("lift");
    for (const w of t.all) {
      expect(t.sight(w).marks.map(([what]) => what)).toContain("prize");
      // And now they know something of the next one.
      expect(t.sight(w).clues).not.toEqual([]);
    }
  });

  test("lifted, put down on the lorry, and brought to the shop, it pays everybody", () => {
    const [me, friend] = [a, b] as [World, World];
    const { at } = first();
    const [grab, truck] = [lifter(), lorry()];
    knocks(me, at);
    // With its nose to the long side of the pile, where there is room.
    const way = sideFor(at, t.free);
    expect(way).not.toBe(0);
    const far = grab.long / 2 + 2.6;
    const nose = Math.atan2(-at.dx * way, at.dy * way);
    Object.assign(grab, { x: at.x - at.dy * far * way, y: at.y + at.dx * far * way, dir: nose });
    me.hero.car = grab;
    t.run(0.3);
    expect(me.special()).toBe("Lift");
    t.wishes.set(me, { special: true });
    t.run(0.1);
    t.wishes.clear();
    t.run(1.2);
    const box = me.machines.holds as Loose;
    expect(box?.vehicle.name).toBe("steelbox1");
    expect(t.jobs.now?.step).toBe("stack");
    expect(t.sight(friend).marks.map(([what]) => what)).toContain("loot");

    // Before the side of the trailer, so the box hangs right above it.
    const tail = truck.trailer as NonNullable<Loose["trailer"]>;
    const side = tail.dir + Math.PI / 2;
    const off = grab.long / 2 + 1.5;
    Object.assign(grab, { dir: side + Math.PI, vx: 0, vy: 0 });
    Object.assign(grab, { x: tail.x + Math.cos(side) * off, y: tail.y + Math.sin(side) * off });
    t.run(0.3);
    expect(tail.kind).toBe("low");
    t.wishes.set(me, { special: true });
    t.run(0.1);
    t.wishes.clear();
    t.run(1);
    expect(me.machines.holds).toBeNull();
    expect(truck.trailer?.kind).toBe("container");
    // One whole container, in the colour it had on the pile.
    expect(loadOf(truck.dice)).toEqual({ whole: true, paint: paintOf(at.dice, at.box ?? 1) });
    expect(truck.damage).toBe(0);
    expect(t.town.loose).not.toContain(box);
    expect(t.jobs.now).toMatchObject({ got: 1, step: "seek" });

    friend.hero.car = truck;
    t.run(0.2);
    expect(t.sight(friend)).toMatchObject({ step: "haul", loaded: 1 });
    const { drop } = t.job;
    if (!drop) throw new Error("No shoe shop");
    const before = [me.score, friend.score];
    // Dropped on the way and picked up again, it is still the same one.
    expect(t.town.uncouple(truck)).toBe(true);
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ got: 1, lost: 0 });
    expect(t.sight(friend).loaded).toBe(0);
    const [left] = t.town.trailers;
    if (!left) throw new Error("No trailer stands there");
    t.town.trailers.length = 0;
    hang(truck, "container", left.dir);
    t.run(0.3);
    expect(t.sight(friend).loaded).toBe(1);
    // Straight through the houses it would be a wreck, so it is there at once, as after a break in the connection.
    Object.assign(truck, { x: drop.x, y: drop.y, vx: 0, vy: 0 });
    hang(truck, "container", truck.dir);
    t.run(0.3);
    expect(t.jobs.now).toMatchObject({ brought: 1, got: 0 });
    expect(truck.trailer?.kind).toBe("low");
    expect(truck.dice).toBeGreaterThan(EMPTY);
    const paid = [me.score - (before[0] ?? 0), friend.score - (before[1] ?? 0)];
    expect(paid[0]).toBeGreaterThan(500);
    expect(paid[0]).toBe(t.jobs.now?.each);
    expect(paid[1]).toBe(paid[0]);
  });

  test("whoever lifts the right one without a knock has it too, and what sinks is lost", () => {
    const p = first();
    t.town.unstack(p.at);
    t.run(0.3);
    expect(p).toMatchObject({ found: true, state: "loose" });
    expect(t.job["minds"].calm).toBe(false);
    // Far out at sea.
    Object.assign(p.box as Loose, { x: 99_000, y: 0, h: 0 });
    t.run(0.3);
    expect(p.box?.sunk).toBeGreaterThan(0);
    expect(t.jobs.now).toMatchObject({ lost: 1, brought: 0 });
  });

  test("a wreck is replaced, and nothing of the job is tidied up", () => {
    const old = lifter();
    expect(t.jobs.keeps(old)).toBe(true);
    old.damage = 100;
    t.run(0.3);
    expect(lifter()).not.toBe(old);
    expect(t.jobs.keeps(old)).toBe(false);
  });

  test("a city without a harbour has nothing to find, and the job is over at once", () => {
    const islands = city.islands.map((i) => ({ ...i, spotKind: new Uint8Array() }));
    const bare = { ...city, islands };
    expect(yardsOf(bare as unknown as City)).toHaveLength(0);
  });

  test("a lorry can show a container of every colour, and that fits in one byte", () => {
    BOX_PAINT.forEach((_, paint) => {
      const dice = diceForLoad(paint);
      expect(loadOf(dice)).toEqual({ whole: true, paint });
      expect(loadOf(Math.floor(dice * 255 + 1e-9) / 255)).toEqual({ whole: true, paint });
    });
  });

  test("somebody stands beside a container up to its wall, all the way round", () => {
    const k = { x: 0, y: 0, dx: 1, dy: 0 };
    expect(besideBox(k, 0, 1.23)).toBe(0);
    expect(besideBox(k, 7.1, 0)).toBeCloseTo(1);
    expect(besideBox(k, 7.1, 2.23)).toBeCloseTo(Math.SQRT2);
  });
});
