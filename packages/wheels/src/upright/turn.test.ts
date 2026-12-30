import { describe, expect, test } from "vitest";
import { luck } from "../roulette/exact";
import { asideAt, LEATHER, PEGS, pegPlace } from "./leather";
import { loudOf } from "./sound";
import {
  drag,
  evenly,
  type Feel,
  feelOf,
  findSwing,
  letGo,
  pegAt,
  type Stand,
  type Swing,
  standIn,
  wedgeOf,
} from "./turn";

const PEGS_24 = evenly(24);
const FEEL = feelOf(24);
const swung = (speed: number, wedge = 0): Stand => ({ ...standIn(PEGS_24, wedge), speed });
const slips = (s: Swing) => s.ticks.filter((t) => t.what === "slip");
const gaps = (s: Swing) =>
  slips(s)
    .slice(1)
    .map((t, k) => t.at - (slips(s)[k]?.at ?? 0));

describe("a wheel that is let go", () => {
  test("ticks slower and slower, as the heavy real wheels", () => {
    const last = gaps(letGo(swung(0.9), PEGS_24, FEEL)).slice(-6);
    for (const [k, gap] of last.entries()) if (k > 0) expect(gap).toBeGreaterThan(last[k - 1] ?? 0);
    // Two real ones: 0.26 to 0.28 seconds for the sixth from the end, and 0.53 and 0.56 for the last.
    expect(last[0]).toBeGreaterThan(0.2);
    expect(last[0]).toBeLessThan(0.33);
    expect(last.at(-1)).toBeGreaterThan(0.42);
    expect(last.at(-1)).toBeLessThan(1.1);
  });

  test("turns as long to the left as to the right", () => {
    const [left, right] = [letGo(swung(0.9), PEGS_24, FEEL), letGo(swung(-0.9), PEGS_24, FEEL)];
    expect(left.turns).toBeCloseTo(right.turns, 6);
    expect(left.lasts).toBeCloseTo(right.lasts, 6);
  });

  test("a harder swing goes further, and none takes longer than a quarter of a minute", () => {
    const turns = [0.5, 0.8, 1.1, 1.5, 1.9].map((v) => {
      const s = letGo(swung(v), PEGS_24, FEEL);
      expect(s.lasts).toBeLessThan(15);
      return s.turns;
    });
    expect([...turns].sort((a, b) => a - b)).toEqual(turns);
    expect(turns[0]).toBeGreaterThan(1);
  });

  test("the leather is on the side of the wedge that it stops in", () => {
    const dice = luck(5);
    for (let k = 0; k < 40; k++) {
      const s = letGo(swung((0.6 + dice()) * (k % 2 ? 1 : -1), k % 24), PEGS_24, FEEL);
      expect(s.end.speed).toBe(0);
      // The tip hangs between the two pegs of that wedge.
      const x = asideAt(PEGS_24, s.end);
      expect(x).toBeGreaterThan(pegPlace(pegAt(PEGS_24, s.end.peg), s.end.at)[0]);
      expect(x).toBeLessThan(pegPlace(pegAt(PEGS_24, s.end.peg + 1), s.end.at)[0]);
      expect(Math.abs(x)).toBeLessThan(LEATHER.long * 0.6);
      expect(s.wedge).toBe(wedgeOf(PEGS_24, s.end.peg));
    }
  });

  test("goes by itself as the picture asks for it, in one line", () => {
    const s = letGo(swung(1.1), PEGS_24, FEEL);
    let before = s.at(0);
    for (let t = 1 / 60; t < s.lasts + 1; t += 1 / 60) {
      const now = s.at(t);
      expect(Math.abs(now.at - before.at)).toBeLessThan(0.03);
      expect(now.peg).toBeGreaterThanOrEqual(before.peg);
      before = now;
    }
    expect(before).toEqual(s.end);
  });

  test("works with pegs that do not stand at equal distances", () => {
    const pegs = [0, 0.1, 0.4, 0.45, 0.8];
    const s = letGo({ ...standIn(pegs, 1), speed: 1 }, pegs, feelOf(5));
    expect(s.end.at).toBeGreaterThan(pegAt(pegs, s.end.peg) - 0.05);
    expect(s.end.at).toBeLessThan(pegAt(pegs, s.end.peg + 1) + 0.05);
  });
});

describe("a wedge that was drawn", () => {
  const dice = luck(11);
  const swings = Array.from({ length: 60 }, (_, k) => {
    const wedge = Math.floor(dice() * 24);
    const from = swung((0.7 + dice()) * (k % 2 ? 1 : -1), Math.floor(dice() * 24));
    return { from, wedge, s: findSwing(from, PEGS_24, FEEL, { wedge, seed: k + 1 }) };
  });

  test("is where it stops, whatever the swing", () => {
    for (const { wedge, s } of swings) expect(s.wedge).toBe(wedge);
  });

  test("nobody can see it before `sure`, and after that no peg lets go any more", () => {
    for (const { s } of swings) {
      expect(s.sure).toBeLessThanOrEqual(s.lasts);
      expect(slips(s).at(-1)?.at ?? 0).toBeLessThanOrEqual(s.sure);
      // Just before it, it still goes on.
      expect(s.at(s.sure - 0.1).speed).not.toBe(0);
    }
  });

  test("the last ticks are never touched: at the same slow speed every wheel is the same", () => {
    // As slow as the last peg but five. `loose` only counts at speed.
    const slow = swung(3.4 / 24);
    const [a, b] = [0.7, 1.3].map((loose) => letGo(slow, PEGS_24, FEEL, loose));
    expect(Math.abs((a?.turns ?? 0) - (b?.turns ?? 0)) * 24).toBeLessThan(2.5);
  });

  test("the same seed gives the same swing on every page", () => {
    const [one] = swings;
    if (!one) throw new Error("no swings");
    const again = findSwing(one.from, PEGS_24, FEEL, { wedge: one.wedge, seed: 1 });
    expect(again.end).toEqual(one.s.end);
    expect(again.tried).toBe(one.s.tried);
  });
});

describe("a hand on it", () => {
  /** A finger that goes so far in so many pictures of 1/60 s. */
  const pull = (feel: Feel, way: number, pictures: number) => {
    const it = standIn(PEGS_24, 0);
    const from = it.at;
    for (let k = 1; k <= pictures; k++) {
      drag(it, PEGS_24, feel, {
        ...{ to: from + (way * k) / pictures, speed: (way / pictures) * 60 },
        seconds: 1 / 60,
      });
    }
    return { ...it, behind: from + way - it.at };
  };

  test("it comes after the finger, and has the speed of the wheel when you let go", () => {
    const quick = pull(FEEL, 0.2, 9);
    expect(quick.behind).toBeGreaterThan(0.02);
    expect(quick.speed).toBeGreaterThan(0.5);
    expect(quick.speed).toBeLessThan(2.2);
  });

  test("a heavy wheel needs a longer pull", () => {
    expect(pull(feelOf(24, { hand: 5 }), 0.2, 9).speed).toBeLessThan(pull(FEEL, 0.2, 9).speed);
  });

  test("a hand that stands still holds it", () => {
    const it = { ...standIn(PEGS_24, 3), speed: 1 };
    for (let k = 0; k < 60; k++) drag(it, PEGS_24, FEEL, { to: it.at, speed: 0, seconds: 1 / 60 });
    expect(Math.abs(it.speed)).toBeLessThan(0.05);
  });
});

test("a tap gets softer when it slows down, and letting go does not", () => {
  const tick = { at: 0, peg: 0 };
  expect(loudOf({ ...tick, what: "tap", speed: 12 })).toBeGreaterThan(
    loudOf({ ...tick, what: "tap", speed: 6 }) * 2,
  );
  expect(loudOf({ ...tick, what: "slip", speed: 12 })).toBe(
    loudOf({ ...tick, what: "slip", speed: 1 }),
  );
  expect(PEGS.to).toBeGreaterThan(LEATHER.to);
});
