/** In every casino of the city: that people can really get to the machines and the tables, and that all games are there. */
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { SHOP_KINDS } from "../shops/kinds";
import { doorOf, layoutOf } from "../shops/layout";
import type { Room } from "../shops/room";
import type { Point } from "../shops/spots";
import type { Unit } from "../shops/unit";
import { unitsOf } from "../shops/units";
import type { GameName } from "./games";
import { levelOf } from "./house";
import { besideStool, dealersOf, placesOf } from "./seats";

vi.setConfig({ testTimeout: 60_000 });
const CASINO: readonly GameName[] = [
  ...(["slots", "blackjack", "roulette", "baccarat", "poker"] as const),
  ...(["craps", "dice", "moneywheel", "race", "pusher"] as const),
];
// A map with casinos of every size.
const city = makeCity({ ...defaults(), railway: false });
const casinos: Unit[] = [...new Finder(city).everyHouse()]
  .flatMap((h) => unitsOf(city, h))
  .filter((u) => !u.mall && levelOf(u) !== null);
/** Metres from a stool from which somebody can sit down on it: see `STOOL` in `play/indoors.ts`. */
const NEAR = 1.25;

/** Everywhere somebody gets on foot from the door, in steps of a quarter of a metre. */
function floorOf(inside: Inside): Point[] {
  const STEP = 0.25;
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

describe("the stools of every casino", () => {
  test("can be reached, and whoever gets up stands on a free spot", () => {
    expect(casinos.length).toBeGreaterThan(20);
    const [all, far] = [new Map<string, number>(), new Map<string, number>()];
    for (const unit of casinos) {
      const inside = new Inside(unit, roomOf(unit));
      // Only who works there or plays there moves, and nobody is in the way for ever.
      const spots = floorOf(inside);
      for (const { game, stools } of placesOf(inside.room)) {
        const free = stools.filter((s) =>
          spots.some((p) => Math.hypot(p.a - s.a, p.b - s.b) < NEAR - 0.05),
        );
        all.set(game, (all.get(game) ?? 0) + stools.length);
        far.set(game, (far.get(game) ?? 0) + stools.length - free.length);
        expect(free.length, `${unit.title.name}: ${game}`).toBeGreaterThan(0);
        for (const s of free) {
          const up = inside.push(besideStool(s), 0.3);
          expect(inside.holds(up), `${unit.title.name}: ${game}`).toBe(true);
        }
      }
    }
    // Here and there a stool stands with its back to another table.
    for (const [game, many] of all) {
      expect((far.get(game) ?? 0) / many, `${game}, ${many} stools`).toBeLessThan(0.1);
    }
  });

  test("somebody can step over the rope and get behind nearly every dealer of blackjack", () => {
    let [all, closed] = [0, 0];
    for (const unit of casinos) {
      const inside = new Inside(unit, roomOf(unit));
      const deals = dealersOf(inside.room).filter((d) => d.place.game === "blackjack");
      const spots = deals.length > 0 ? floorOf(inside) : [];
      for (const d of deals) {
        all++;
        // Close enough to see the cards: see `BEHIND` in `features/casino/rules.ts`.
        if (!spots.some((p) => Math.hypot(p.a - d.a, p.b - d.b) < 1.1)) closed++;
      }
    }
    expect(all).toBeGreaterThan(20);
    expect(closed / all).toBeLessThan(0.05);
  });

  /** The games of a casino that nobody can play in there. */
  const missing = (room: Room) => {
    const there = placesOf(room).map((p) => p.game);
    return CASINO.filter((game) => !there.includes(game));
  };
  test("are there for every game, in every house (row 492)", () => {
    for (const u of casinos) {
      expect(missing(roomOf(u)), `${u.kind.id} of ${u.wide} by ${u.deep}`).toEqual([]);
    }
    // And more than one of most games where there is room.
    for (const u of casinos.filter((o) => levelOf(o) === 3)) {
      const places = placesOf(roomOf(u)).map((p) => p.game);
      const twice = CASINO.filter((game) => places.filter((g) => g === game).length > 1);
      expect(twice.length, u.kind.id).toBeGreaterThan(6);
    }
  });
  test("are there however big the house is, and however the dice fall", () => {
    const kinds = SHOP_KINDS.filter((k) => k.casino);
    expect(kinds.length).toBe(12);
    for (const kind of kinds) {
      const [[w0, w1], [d0, d1]] = [kind.wide, kind.deep];
      for (let k = 0; k < 96; k++) {
        // The very smallest forty times, and then all sizes up to the biggest.
        const [i, j] = k < 40 ? [0, 0] : [k % 8, Math.floor((k - 40) / 8)];
        const [wide, deep] = [w0 + ((w1 - w0) * i) / 7, d0 + ((d1 - d0) * j) / 6];
        const room = layoutOf(kind, wide, deep, k * 7919 + 13);
        const name = `${kind.id} of ${wide} by ${deep}, ${k}`;
        expect(missing(room), name).toEqual([]);
        // It stays a place full of slot machines.
        expect(placesOf(room).filter((p) => p.game === "slots").length, name).toBeGreaterThan(5);
      }
    }
  });
});
