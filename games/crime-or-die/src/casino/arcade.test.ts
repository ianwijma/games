/** The machines of an arcade: the claw, what is in them, and whether somebody can get to them. */
import { describe, expect, test, vi } from "vitest";
import { defaults, Finder, makeCity, Rng } from "../map/index";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { doorOf, type Point } from "../shops/layout";
import { sortOf } from "../shops/sorts";
import { unitsOf } from "../shops/units";
import { ACROSS, AWAY, CLAWS, Claw, type ClawView, holdsAt, LIFTS, PLAY } from "./claw";
import { levelAt, levelOf } from "./house";
import { BAGS, type BagName, drawPrize, PRIZES, prizeOf } from "./prizes";
import { placesOf } from "./seats";

vi.setConfig({ testTimeout: 60_000 });
const RICH = 1_000_000;

/** One play that ends exactly there. What came out, or null. */
function play(c: Claw, x: number, y: number): number | null {
  const cost = (c.view(0) as ClawView).price;
  expect(c.ask(0, PLAY, cost, RICH)).toBe(cost);
  c.ask(0, ACROSS + x, 0, 0);
  c.ask(0, AWAY + y, 0, 0);
  for (let t = 0; t < LIFTS + 0.2; t += 0.1) {
    for (const { prize } of c.step(0.1)) if (prize !== undefined) return prize;
  }
  return null;
}

describe("a claw machine", () => {
  test("takes the money first, and then two taps", () => {
    const c = new Claw(CLAWS.bright, new Rng(1, 2, 3));
    c.sit(0);
    expect(c.view(0)).toMatchObject({ phase: "idle", price: 5, round: 0, got: null });
    expect(c.ask(0, PLAY, 5, 4)).toBe(0);
    expect(c.ask(0, PLAY, 1, RICH)).toBe(0);
    // Nothing moves before they paid.
    c.ask(0, ACROSS + 50, 0, 0);
    expect(c.view(0)).toMatchObject({ phase: "idle", x: null });
    expect(c.ask(0, PLAY, 5, RICH)).toBe(5);
    expect(c.ask(0, PLAY, 5, RICH)).toBe(0);
    expect(c.owed(0)).toBe(5);
    // The second tap says nothing before the first one.
    c.ask(0, AWAY + 50, 0, 0);
    expect(c.view(0)).toMatchObject({ phase: "aim", x: null, y: null });
    c.ask(0, ACROSS + 40, 0, 0);
    expect(c.view(0)).toMatchObject({ phase: "aim", x: 0.4, y: null });
    c.ask(0, AWAY + 60, 0, 0);
    expect(c.view(0)).toMatchObject({ phase: "lift", x: 0.4, y: 0.6 });
  });
  test("straight above it holds nearly everything, and only just it holds nearly nothing", () => {
    expect(holdsAt(1, 0.15)).toBeGreaterThan(0.9);
    for (const { slips } of PRIZES) {
      expect(holdsAt(1, slips)).toBeGreaterThan(0.6);
      expect(holdsAt(0, slips)).toBeLessThan(0.1);
      expect(holdsAt(0.7, slips)).toBeGreaterThan(holdsAt(0.4, slips));
    }
  });
  test("whoever aims well empties it, and then it stays empty", () => {
    for (let k = 0; k < 20; k++) {
      const c = new Claw(CLAWS.shady, new Rng(5, k, 3));
      c.sit(0);
      const had = c.view(0).toys.length;
      expect(had).toBeGreaterThan(6);
      let won = 0;
      for (let n = 0; n < 60; n++) {
        const [toy] = c.view(0).toys;
        if (!toy) break;
        const prize = play(c, toy[1], toy[2]);
        if (prize !== null) won++;
        expect(c.view(0).toys.length).toBe(had - won);
      }
      expect(won).toBe(had);
      expect(c.ask(0, PLAY, 5, RICH)).toBe(0);
      expect(c.worth).toBe(0);
    }
  });
  test("what slips lies closer to the hole, and never falls in", () => {
    let slipped = 0;
    for (let k = 0; k < 300; k++) {
      const c = new Claw(CLAWS.bright, new Rng(6, k, 3));
      c.sit(0);
      const [, x, y] = c.view(0).toys[0] as [number, number, number];
      if (play(c, Math.max(0, x - 7), y) !== null) continue;
      const [, u, v] = c.view(0).toys[0] as [number, number, number];
      if (u === x && v === y) continue;
      slipped++;
      expect(u + v).toBeLessThan(x + y + 8);
      expect(u >= 24 || v >= 24).toBe(true);
    }
    expect(slipped).toBeGreaterThan(50);
  });
  test("a miss moves nothing", () => {
    const c = new Claw(CLAWS.bright, new Rng(1, 1, 1));
    c.sit(0);
    const { toys } = c.view(0);
    // In the hole nothing ever lies.
    expect(play(c, 0, 0)).toBeNull();
    expect(c.view(0).toys).toEqual(toys);
  });
  test("whoever walks away gets what is theirs, and leaves the rest for the next one", () => {
    const c = new Claw(CLAWS.bright, new Rng(2, 1, 1));
    c.sit(0);
    const had = c.view(0).toys.length;
    c.ask(0, PLAY, 5, RICH);
    expect(c.leave(0)).toBe(5);
    expect(c.view(0)).toMatchObject({ phase: "idle", got: null });
    expect(c.view(0).toys.length).toBe(had);
    for (let k = 0; k < 50 && c.view(0).phase === "idle"; k++) {
      const [prize, x, y] = c.view(0).toys[0] as [number, number, number];
      c.ask(0, PLAY, 5, RICH);
      c.ask(0, ACROSS + x, 0, 0);
      c.ask(0, AWAY + y, 0, 0);
      if (!c.view(0).lift?.holds) {
        c.step(LIFTS + 1);
        continue;
      }
      const left = c.view(0).toys.length;
      expect(c.leave(0)).toBe(prizeOf(prize).pays);
      expect(c.view(0).toys.length).toBe(left - 1);
      return;
    }
    throw new Error("It never held anything");
  });
  test("what is in the bags goes to nobody's page", () => {
    const c = new Claw(CLAWS.evidence, new Rng(1, 9, 1));
    c.sit(0);
    expect(c.view(0).bags).toBe(true);
    expect(c.view(0).toys.every(([prize]) => prize === -1)).toBe(true);
    expect(c.view(0).toys.length).toBeGreaterThan(4);
  });
});

describe("what falls out", () => {
  test("a shady place has more that a child should not win", () => {
    const shady = (bag: BagName) => {
      const rng = new Rng(3, 3, 3);
      let n = 0;
      for (let k = 0; k < 4000; k++) if ("find" in prizeOf(drawPrize(rng, bag))) n++;
      return n / 4000;
    };
    expect(shady("bright")).toBeLessThan(0.08);
    expect(shady("bright")).toBeGreaterThan(0.01);
    expect(shady("shady")).toBeGreaterThan(0.35);
    // And one thing in every machine goes off, or shoots.
    const bad = (bag: object) =>
      Object.keys(bag).filter((id) => /^(grenades|teddy|pistol)$/.test(id));
    for (const bag of Object.values(BAGS)) expect(bad(bag).length).toBeGreaterThan(0);
  });
  test("a bear that ticks is in a claw machine, and behind all the lamps of a dark coin pusher", () => {
    expect(BAGS.bright).toHaveProperty("teddy");
    expect(BAGS.shady).toHaveProperty("teddy");
    expect(BAGS.darkfull).toHaveProperty("teddy");
    for (const bag of [BAGS.coins, BAGS.full]) expect(bag).not.toHaveProperty("teddy");
  });
});

describe("the arcades of a city", () => {
  const city = makeCity({ ...defaults(), railway: false });
  const arcades = [...new Finder(city).everyHouse()]
    .flatMap((h) => unitsOf(city, h))
    .filter((u) => sortOf(u) === "Arcade");
  const STEP = 0.25;
  /** Everywhere somebody gets on foot from the door. */
  function floorOf(inside: Inside): Point[] {
    const { door } = doorOf(inside.unit.kind, inside.unit.wide, inside.unit.seed);
    const queue: Point[] = [{ a: door, b: 1 }];
    const seen = new Set<string>();
    for (let head = 0; head < queue.length; head++) {
      const p = queue[head] as Point;
      for (const [da, db] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const q = { a: p.a + da * STEP, b: p.b + db * STEP };
        const key = `${Math.round(q.a / STEP)},${Math.round(q.b / STEP)}`;
        if (seen.has(key) || !inside.holds(q)) continue;
        const pushed = inside.push(q, 0.3);
        if (Math.hypot(pushed.a - q.a, pushed.b - q.b) > 0.12) continue;
        seen.add(key);
        queue.push(q);
      }
    }
    return queue;
  }
  test("have machines that somebody can walk to, and no casino watches them", () => {
    expect(arcades.length).toBeGreaterThan(8);
    const games = new Set<string>();
    let [all, far] = [0, 0];
    for (const unit of arcades) {
      expect(levelOf(unit)).toBeNull();
      expect(levelAt(unit)).toBe(0);
      const inside = new Inside(unit, roomOf(unit));
      const spots = floorOf(inside);
      for (const { game, stools, thing } of placesOf(inside.room)) {
        games.add(game);
        for (const s of stools) {
          all++;
          if (!spots.some((p) => Math.hypot(p.a - s.a, p.b - s.b) < 1.2)) far++;
          // Before the machine, and not in it.
          const [da, db] = [
            Math.max(thing.a0 - s.a, 0, s.a - thing.a1),
            Math.max(thing.b0 - s.b, 0, s.b - thing.b1),
          ];
          // Round ones stand on a square, and there you stand in its corners.
          const round = thing.thing === "roundpusher" || thing.thing === "pennycarousel";
          if ((game !== "claw" && game !== "pusher") || round) continue;
          expect(Math.hypot(da, db), thing.thing).toBeGreaterThan(0.1);
        }
      }
    }
    // The race of tin crooks stands at the seaside too.
    const own = ["claw", "pusher", "slots", "cabinet"];
    for (const game of games) expect([...own, "race"]).toContain(game);
    for (const game of own) expect(games.has(game), game).toBe(true);
    expect(far / all, `${far} of ${all}`).toBeLessThan(0.06);
  });
});
