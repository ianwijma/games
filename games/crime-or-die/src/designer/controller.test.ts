import { describe, expect, test } from "vitest";
import { drive, HANDS_OFF, parked, STEP, turnTo } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import {
  type Box,
  type Button,
  brandOf,
  buttonFor,
  Controller,
  nextTo,
  type PadState,
  steerOf,
  writtenOn,
} from "./controller";

const ORDER = "a b x y lb rb lt rt view menu l3 r3 up down left right".split(" ") as Button[];
const pad = (
  down: Partial<Record<Button, number>> = {},
  axes = [0, 0, 0, 0],
  id = "",
): PadState => ({
  id,
  axes,
  buttons: ORDER.map((b) => ({ pressed: (down[b] ?? 0) > 0.5, value: down[b] ?? 0 })),
});

describe("a controller (feedback 252)", () => {
  test("tells once that a button went down, and once that it went up", () => {
    const c = new Controller();
    expect(c.read([null, null])).toBeNull();
    expect([...(c.read([pad({ a: 1 })])?.pressed ?? [])]).toEqual(["a"]);
    expect(c.read([pad({ a: 1 })])?.pressed.size).toBe(0);
    expect(c.on("a")).toBe(true);
    const up = c.read([pad()]);
    expect([[...(up?.released ?? [])], up?.pressed.size]).toEqual([["a"], 0]);
    expect(c.on("a")).toBe(false);
  });

  test("lets go of everything when it is pulled out", () => {
    const c = new Controller();
    c.read([pad({ rt: 1, y: 1 }, [1, 0, 0, 0])]);
    const gone = c.read([null]);
    expect(new Set(gone?.released)).toEqual(new Set(["y", "rt"]));
    expect([c.rt, c.left.far, c.on("y")]).toEqual([0, 0, false]);
    expect(c.read([null])).toBeNull();
  });

  test("a hand that rests on a stick does nothing, and all the way is all the way", () => {
    const c = new Controller();
    c.read([pad({}, [0.12, -0.1, 0, 0])]);
    expect(c.left.far).toBe(0);
    c.read([pad({}, [0, -0.93, 0.5, 0])]);
    expect(c.left.far).toBe(1);
    expect(c.left.way).toBeCloseTo(-Math.PI / 2);
    expect(c.right.far).toBeGreaterThan(0.3);
    expect(c.right.far).toBeLessThan(0.6);
    expect(c.left.y).toBeCloseTo(-1);
  });

  test("a trigger is more or less, and does not flutter as a button", () => {
    const c = new Controller();
    expect(c.read([pad({ rt: 0.3 })])?.pressed.size).toBe(0);
    expect(c.rt).toBeCloseTo(0.3);
    expect([...(c.read([pad({ rt: 0.4 })])?.pressed ?? [])]).toEqual(["rt"]);
    expect(c.read([pad({ rt: 0.3 })])?.released.size).toBe(0);
    expect([...(c.read([pad({ rt: 0.1 })])?.released ?? [])]).toEqual(["rt"]);
  });

  test("of two controllers the one that somebody uses counts", () => {
    const c = new Controller();
    expect(c.read([pad(), pad()])?.used).toBe(false);
    expect([...(c.read([pad(), pad({ x: 1 })])?.pressed ?? [])]).toEqual(["x"]);
    c.read([pad(), pad()]);
    expect([...(c.read([pad({ y: 1 }), pad()])?.pressed ?? [])]).toEqual(["y"]);
  });

  test("turns the wheel left and right, or towards where the stick points", () => {
    const c = new Controller();
    const steers = (x: number, y: number, dir: number | null) => {
      c.read([pad({}, [x, y, 0, 0])]);
      return steerOf(c.left, dir);
    };
    expect(steers(1, 0, null)).toBeCloseTo(1);
    expect(steers(-1, 0, null)).toBeCloseTo(-1);
    expect(steers(0.5, 0, null)).toBeLessThan(0.35);
    // A car that drives down the screen: right on the screen is its left.
    expect(steers(1, 0, Math.PI / 2)).toBe(-1);
    expect(steers(0, 1, Math.PI / 2)).toBeCloseTo(0);
    // The short way round, also past half a turn.
    expect(steers(-1, 0.1, -3)).toBeLessThan(0);
    // A stick at rest does not turn anything.
    expect(steers(0, 0, 2)).toBe(0);
  });

  test("pushing the stick where the car should go really brings it there, and keeps it straight", () => {
    const c = new Controller();
    for (const name of ["merrow", "fulmine", "citybus", "gravelgrin"]) {
      for (const way of [0.6, -2, 3]) {
        const car = parked(vehicleOf(name), 0, 0, 0);
        c.read([pad({}, [Math.cos(way), Math.sin(way), 0, 0])]);
        let most = 0;
        for (let t = 0; t < 12; t += STEP) {
          drive(car, { ...HANDS_OFF, gas: 0.5, turn: steerOf(c.left, car.dir) }, 1);
          // A bus needs its time to turn round.
          if (t > 9) most = Math.max(most, Math.abs(turnTo(car.dir, way)));
        }
        expect(most, `${name} to ${way}`).toBeLessThan(0.12);
      }
    }
  });

  test("shows what is written on it", () => {
    const sony = brandOf("DualSense Wireless Controller (STANDARD GAMEPAD Vendor: 054c)");
    expect(sony).toBe("sony");
    expect(brandOf("Xbox 360 Controller (XInput STANDARD GAMEPAD)")).toBe("xbox");
    expect(brandOf("Pro Controller (STANDARD GAMEPAD Vendor: 057e Product: 2009)")).toBe(
      "nintendo",
    );
    expect(buttonFor("use")).toBe("y");
    expect([buttonFor("leave"), buttonFor("special")]).toEqual(["b", "b"]);
    expect(buttonFor("apps")).toBe("menu");
    // Only at the wheel. On foot they do something else.
    expect([buttonFor("horn"), buttonFor("radio")]).toEqual(["l3", "up"]);
    expect(buttonFor("stats")).toBeNull();
    expect((["xbox", "sony", "nintendo"] as const).map((b) => writtenOn("y", b))).toEqual([
      "Y",
      "△",
      "X",
    ]);
  });
});

describe("walking over buttons with it", () => {
  const box = (left: number, top: number, wide = 60, high = 40): Box => ({
    ...{ left, top, right: left + wide, bottom: top + high },
  });
  /** Three by three, as the apps on the phone. */
  const grid = [0, 1, 2].flatMap((j) => [0, 1, 2].map((i) => box(i * 80, j * 60)));

  test("goes to the one beside it, and stops at the edge", () => {
    const from = grid[4] as Box;
    const ways = (["up", "down", "left", "right"] as const).map((w) => nextTo(from, grid, w));
    expect(ways).toEqual([1, 7, 3, 5]);
    expect(nextTo(grid[0] as Box, grid, "left")).toBeNull();
    expect(nextTo(grid[0] as Box, grid, "up")).toBeNull();
  });

  test("a wide one below is next from everywhere above it", () => {
    const all = [...grid, box(0, 190, 220)];
    for (const n of [6, 7, 8]) expect(nextTo(all[n] as Box, all, "down")).toBe(9);
    expect(nextTo(all[9] as Box, all, "up")).toBe(7);
  });

  test("in line goes before closer but aside", () => {
    // Two columns: a name with its two keys, row below row.
    const rows = [0, 1, 2].flatMap((j) => [box(160, j * 52), box(226, j * 52)]);
    expect(nextTo(rows[0] as Box, rows, "down")).toBe(2);
    expect(nextTo(rows[1] as Box, rows, "down")).toBe(3);
    expect(nextTo(rows[1] as Box, rows, "left")).toBe(0);
    // The foot of the lobby: Leave on the left, Start far on the right, and a wide switch right above them.
    const foot = [box(104, 812, 93, 48), box(1036, 814, 82, 46), box(120, 680, 500, 60)];
    expect(nextTo(foot[0] as Box, foot, "right")).toBe(1);
    expect(nextTo(foot[1] as Box, foot, "left")).toBe(0);
    expect(nextTo(foot[1] as Box, foot, "up")).toBe(2);
  });
});
