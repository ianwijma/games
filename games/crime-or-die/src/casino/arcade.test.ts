/** The machines of an arcade: what falls out of them, and whether somebody can get to them. */
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { Rng } from "../map/num";
import { defaults } from "../map/settings";
import { roomOf } from "../shops/floors";
import { PLAYED } from "../shops/games/played";
import { Inside } from "../shops/inside";
import { SHOP_KINDS } from "../shops/kinds";
import { doorOf, layoutOf } from "../shops/layout";
import { floorsOf, mallOf, mallRoom } from "../shops/mall";
import type { Room } from "../shops/room";
import { sortOf } from "../shops/sorts";
import type { Point } from "../shops/spots";
import { unitsOf } from "../shops/units";
import { BOOTH_AT } from "./cans";
import { levelAt, levelOf } from "./house";
import { BAGS, type BagName, drawPrize, prizeOf } from "./prizes";
import { placesOf } from "./seats";

vi.setConfig({ testTimeout: 60_000 });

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
  /** The games nobody can play in there. */
  const missing = (room: Room) => {
    const there = placesOf(room).map((p) => p.thing.thing);
    return PLAYED.filter((game) => !game.some((t) => there.includes(t))).map(([small]) => small);
  };
  test("each has at least one machine of every game (feedback 331)", () => {
    expect(arcades.length).toBeGreaterThan(20);
    for (const u of arcades) {
      expect(missing(roomOf(u)), `${u.kind.id} of ${u.wide} by ${u.deep}`).toEqual([]);
    }
  });
  test("so has each in a mall", () => {
    const malls = [...new Finder(city).everyHouse()].flatMap((h) => mallOf(city, h) ?? []);
    const stalls = malls.flatMap(floorsOf).flatMap((floor) => mallRoom(floor).halls?.stalls ?? []);
    const own = stalls.filter((s) => sortOf(s.unit) === "Arcade");
    expect(own.length).toBeGreaterThan(3);
    for (const { unit, room } of own) {
      expect(missing(room), `${unit.kind.id} of ${unit.wide} by ${unit.deep}`).toEqual([]);
    }
  });
  test("the booth of Uncanny is a rare find, and where the light gun says it is", () => {
    const has = (u: (typeof arcades)[number], what: string) =>
      placesOf(roomOf(u)).some((p) => p.thing.thing === what);
    const booths = arcades.filter((u) => has(u, "gunbooth"));
    expect(booths.length).toBeGreaterThan(0);
    expect(booths.length / arcades.length).toBeLessThan(0.1);
    for (const u of booths) expect(u.title.name).toBe(BOOTH_AT);
    for (const u of arcades) expect(has(u, "lightgun"), u.kind.id).toBe(true);
  });
  test("a big one has more than one of most games (row 492)", () => {
    const big = arcades.filter((u) => u.wide * u.deep > 400);
    expect(big.length).toBeGreaterThan(5);
    for (const u of big) {
      const there = placesOf(roomOf(u)).map((p) => p.thing.thing);
      const twice = PLAYED.filter((game) => there.filter((t) => game.includes(t)).length > 1);
      expect(twice.length, `${u.kind.id} of ${u.wide} by ${u.deep}`).toBeGreaterThan(4);
    }
  });
  test("so has the smallest room there is, however the dice fall", () => {
    const kinds = SHOP_KINDS.filter((kind) => sortOf({ kind }) === "Arcade");
    expect(kinds.length).toBe(12);
    for (const kind of kinds) {
      for (let seed = 0; seed < 100; seed++) {
        const room = layoutOf(kind, kind.wide[0], kind.deep[0], seed * 7919 + 13);
        expect(missing(room), `${kind.id}, seed ${seed}`).toEqual([]);
      }
    }
  });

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
    const own = ["claw", "pusher", "slots", "cans", "brakes", "bonk"];
    for (const game of games) expect([...own, "race"]).toContain(game);
    for (const game of own) expect(games.has(game), game).toBe(true);
    expect(far / all, `${far} of ${all}`).toBeLessThan(0.06);
  });
});
