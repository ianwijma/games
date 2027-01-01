/**
 * Somebody and a big bin, on paper: from where they just reach it and just do not, where they come out, and when they are not in there any
 * more. There is no city and no town, only what a bin asks of them. In a real street, with the police: `hiding.test.ts`.
 */
import { describe, expect, test } from "vitest";
import type { Box } from "../../drive/car";
import { SPOT } from "../../map/types";
import type { Kerb } from "../../play/kerb";
import type { World } from "../../play/world";
import { Hideout } from "./player";

/** Two metres long along x and 1.2 wide, a bit above the street. */
const BIN: Kerb = {
  ...{ key: "bin", x: 10, y: 20, dx: 1, dy: 0, h: 3, size: [2, 1.2] },
  ...{ what: "block", front: SPOT.dumpster, dice: 0, zone: "downtown" },
};
/** The same one at a slant: its long side goes along (0.6, -0.8), and its short one along (0.8, 0.6). */
const SLANT: Kerb = { ...BIN, dx: 0.6, dy: -0.8 };
const STILL = { vx: 0, vy: 0, spin: 0, mass: 0 };
/** Something small at a spot, that somebody cannot stand in. */
const post = (x: number, y: number): Box => ({ x, y, dir: 0, long: 0.2, wide: 0.2, ...STILL });
/** What has a size is a wall too, also the bin itself: so it is in `Nearby`. */
const wallsOf = (kerbs: readonly Kerb[]): Box[] =>
  kerbs.flatMap(({ x, y, dx, dy, size }) =>
    size ? [{ x, y, dir: Math.atan2(dy, dx), long: size[0], wide: size[1], ...STILL }] : [],
  );

/** Somebody who stands still beside those bins, and walks nowhere by themselves. */
function begin(...kerbs: Kerb[]) {
  const hero = {
    ...{ x: 10, y: 21.2, h: 3, dx: 0, dy: -1, v: 0, vx: 0, vy: 0 },
    ...{ down: 0, z: 0, swims: false, car: null, rides: null },
  };
  const walls = wallsOf(kerbs);
  const panels: Box[] = [];
  const noises: unknown[][] = [];
  const taken = new Set<string>();
  const me = {
    ...{ hero, hauls: null, held: false, away: false, helpless: false },
    near: { kerbs, panels, wallsAt: (h: number) => (h === hero.h ? walls : []) },
    mess: { noise: (...all: unknown[]) => void noises.push(all) },
    town: { stands: { taken } },
  };
  const hideout = new Hideout(me as unknown as World);
  const at = (x: number, y: number, h = 3) => {
    Object.assign(hero, { x, y, h });
    return hideout.here()?.key ?? null;
  };
  return { hideout, hero, me, walls, panels, noises, taken, at };
}
/** In the bin, from that spot. What they heard of it is forgotten. */
function inside(x = 10, y = 21.2, bin = BIN) {
  const own = begin(bin);
  own.at(x, y);
  expect(own.hideout.climbsIn()).toBe(true);
  own.noises.length = 0;
  return own;
}
/** Where they come out, to the millimetre. */
function outOf({ hideout, hero }: ReturnType<typeof begin>) {
  expect(hideout.climbsOut()).toBe(true);
  return [hero.x, hero.y].map((n) => Math.round(n * 1000) / 1000);
}

describe("a bin that they can get into", () => {
  test("is at hand up to 1.1 metres from every side of it", () => {
    const { at } = begin(BIN);
    expect([at(10, 21.69), at(10, 18.31), at(12.09, 20), at(7.91, 20)]).toEqual([
      ...["bin", "bin", "bin", "bin"],
    ]);
    expect([at(10, 21.71), at(10, 18.29), at(12.11, 20), at(7.89, 20)]).toEqual([
      ...[null, null, null, null],
    ]);
  });

  test("is as long as it is turned", () => {
    const { at } = begin({ ...BIN, dx: 0, dy: 1 });
    expect([at(10, 22.09), at(11.69, 20)]).toEqual(["bin", "bin"]);
    expect([at(10, 22.11), at(11.71, 20)]).toEqual([null, null]);
  });

  test("is at hand along its own sides when it stands at a slant", () => {
    const { at } = begin(SLANT);
    const along = (long: number, wide: number) =>
      at(10 + 0.6 * long + 0.8 * wide, 20 - 0.8 * long + 0.6 * wide);
    expect([along(2.09, 0), along(-2.09, 0), along(0, 1.69), along(0, -1.69)]).toEqual([
      ...["bin", "bin", "bin", "bin"],
    ]);
    expect([along(2.11, 0), along(-2.11, 0), along(0, 1.71), along(0, -1.71)]).toEqual([
      ...[null, null, null, null],
    ]);
  });

  test("is a spot when nobody knows its size", () => {
    const { at } = begin({ ...BIN, size: undefined });
    expect([at(11.09, 20), at(10, 21.09)]).toEqual(["bin", "bin"]);
    expect([at(11.11, 20), at(10, 21.11)]).toEqual([null, null]);
  });

  test("stands at their height, less than a metre up or down", () => {
    const { at } = begin(BIN);
    expect([at(10, 21.2, 3.99), at(10, 21.2, 2.01)]).toEqual(["bin", "bin"]);
    expect([at(10, 21.2, 4.01), at(10, 21.2, 1.99)]).toEqual([null, null]);
  });

  test("is a big bin, and no other thing of that size", () => {
    const here = (more: Partial<Kerb>) => begin({ ...BIN, ...more }).hideout.here();
    expect(here({})).not.toBeNull();
    expect(here({ what: "loose" })).toBeNull();
    expect(here({ front: SPOT.kiosk })).toBeNull();
    expect(here({ front: undefined })).toBeNull();
    expect(begin().hideout.here()).toBeNull();
  });

  test("is the one that is closest, whichever comes first", () => {
    const east = { ...BIN, key: "east", x: 12 };
    const north = { ...BIN, key: "north", y: 22 };
    for (const all of [
      [BIN, east, north],
      [north, east, BIN],
      [east, BIN, north],
    ]) {
      const { at } = begin(...all);
      expect([at(10.9, 20.1), at(11.1, 20.1), at(10.1, 21.1)]).toEqual(["bin", "east", "north"]);
      expect(at(10.1, 20.9)).toBe("bin");
    }
  });

  test("is there for who stands on their feet with empty hands", () => {
    const without = (what: object, of: "me" | "hero" = "me") => {
      const own = begin(BIN);
      expect(own.hideout.here()).toBe(BIN);
      Object.assign(of === "me" ? own.me : own.hero, what);
      return own.hideout.here();
    };
    for (const what of [{ held: true }, { away: true }, { helpless: true }, { hauls: {} }]) {
      expect(without(what), JSON.stringify(what)).toBeNull();
    }
    for (const what of [{ car: {} }, { rides: {} }, { down: 0.5 }, { z: 0.5 }, { swims: true }]) {
      expect(without(what, "hero"), JSON.stringify(what)).toBeNull();
    }
  });
});

describe("climbing in", () => {
  test("puts them in the middle of it, as it stands, without any speed", () => {
    const { hideout, hero, noises, at } = begin({ ...BIN, dx: 0.6, dy: 0.8, h: 3.5 });
    at(10, 21);
    Object.assign(hero, { v: 4, vx: 3, vy: 2 });
    expect(hideout.climbsIn()).toBe(true);
    expect(hideout.bin?.key).toBe("bin");
    expect(hero).toMatchObject({ x: 10, y: 20, h: 3.5, dx: 0.6, dy: 0.8, v: 0, vx: 0, vy: 0 });
    expect(noises).toEqual([["pole", 10, 20, 0.5, 3.5]]);
  });

  test("goes once: in there no bin is at hand", () => {
    const { hideout, noises } = inside();
    expect(hideout.here()).toBeNull();
    expect(hideout.climbsIn()).toBe(false);
    expect(hideout.bin).toBe(BIN);
    expect(noises).toEqual([]);
  });

  test("does nothing without a bin", () => {
    const { hideout, hero, noises } = begin();
    const was = { ...hero };
    expect(hideout.climbsIn()).toBe(false);
    expect([hideout.bin, hero, noises]).toEqual([null, was, []]);
  });
});

describe("climbing out", () => {
  test("brings them back to where they stood, and it makes the same noise", () => {
    const own = inside(10.5, 21.3);
    Object.assign(own.hero, { v: 4, vx: 3, vy: 2 });
    expect(outOf(own)).toEqual([10.5, 21.3]);
    expect(own.hero).toMatchObject({ h: 3, v: 0, vx: 0, vy: 0 });
    expect(own.hideout.bin).toBeNull();
    expect(own.noises).toEqual([["pole", 10, 20, 0.5, 3]]);
  });

  test("leaves 40 centimetres between them and the bin, when they stood a bit closer", () => {
    expect(outOf(inside(10.2, 20.99))).toEqual([10.2, 21]);
    expect(outOf(inside(10.2, 21.01))).toEqual([10.2, 21.01]);
    // At a slant: 38 centimetres from its long side.
    expect(outOf(inside(10.784, 20.588, SLANT))).toEqual([10.8, 20.6]);
  });

  test("brings who was pressed against it to its end, because the bin is a wall itself", () => {
    expect(outOf(inside(10.2, 20.7))).toEqual([11.5, 20]);
  });

  test("brings each of two back to where they stood themselves", () => {
    const [one, two] = [inside(10.5, 21.3), inside(9.5, 18.7)];
    expect([outOf(one), outOf(two)]).toEqual([
      [10.5, 21.3],
      [9.5, 18.7],
    ]);
  });

  /** What stands in the way, and the spot that it leaves: the front, a side, the back, the other side, and then the first one after all. */
  const SPOTS = [
    [10, 21.2],
    [11.5, 20],
    [10, 21.1],
    [8.5, 20],
    [10, 18.9],
  ] as const;

  test.each(["walls", "panels"] as const)("goes round it when %s stand there by now", (what) => {
    // So far apart that one thing is never in the way of two spots, but for the first and the third.
    const past = (...blocked: number[]) => {
      const own = inside();
      for (const k of blocked) own[what].push(post(...(SPOTS[k] as [number, number])));
      return outOf(own);
    };
    expect(past(0)).toEqual(SPOTS[1]);
    expect(past(0, 1)).toEqual(SPOTS[3]);
    expect(past(0, 1, 3)).toEqual(SPOTS[4]);
    expect(past(0, 1, 3, 4)).toEqual(SPOTS[0]);
  });

  test("tries the sides in the order in which the bin is turned", () => {
    // From its end, so that no side is where they stood.
    const past = (bin: Kerb, from: [number, number], ...blocked: [number, number][]) => {
      const own = inside(...from, bin);
      own.walls.push(post(...from), ...blocked.map((spot) => post(...spot)));
      return outOf(own);
    };
    const end: [number, number] = [8, 20.6];
    expect(past(BIN, end)).toEqual([11.5, 20]);
    expect(past(BIN, end, [11.5, 20])).toEqual([10, 21.1]);
    const turned = { ...BIN, dx: 0, dy: 1 };
    const side: [number, number] = [10.6, 18];
    expect(past(turned, side)).toEqual([10, 21.5]);
    expect(past(turned, side, [10, 21.5])).toEqual([8.9, 20]);
    expect(past(turned, side, [10, 21.5], [8.9, 20])).toEqual([10, 18.5]);
    const corner: [number, number] = [9.64, 21.98];
    const round: [number, number][] = [
      [10.9, 18.8],
      [10.88, 20.66],
      [9.1, 21.2],
      [9.12, 19.34],
    ];
    for (const k of [0, 1, 2, 3]) {
      expect(past(SLANT, corner, ...round.slice(0, k))).toEqual(round[k]);
    }
  });

  test("does nothing for who is in none", () => {
    const { hideout, hero, noises } = begin(BIN);
    const was = { ...hero };
    expect(hideout.climbsOut()).toBe(false);
    expect([hero, noises]).toEqual([was, []]);
  });
});

describe("a step", () => {
  test("keeps them where they are, whatever pushes them", () => {
    const { hideout, hero } = inside();
    Object.assign(hero, { x: 11.05, y: 21.05, h: 9, dx: 0, dy: 1, v: 4, vx: 3, vy: 2 });
    expect(hideout.step()).toBe(true);
    expect(hero).toMatchObject({ x: 10, y: 20, h: 3, dx: 1, dy: 0, v: 0, vx: 0, vy: 0 });
    expect(hideout.bin).toBe(BIN);
  });

  test("lets go of who is more than a metre and a half away, and leaves them there", () => {
    const { hideout, hero, noises } = inside();
    hero.x = 11.49;
    expect(hideout.step()).toBe(true);
    Object.assign(hero, { x: 11.51, v: 4 });
    expect(hideout.step()).toBe(false);
    expect([hideout.bin, hero.x, hero.y, hero.v]).toEqual([null, 11.51, 20, 4]);
    expect(noises).toEqual([]);
  });

  test.each([{ down: 0.5 }, { z: 0.5 }])("lets go of who lies or flies: %j", (what) => {
    const { hideout, hero } = inside();
    Object.assign(hero, what, { v: 4 });
    expect(hideout.step()).toBe(false);
    expect([hideout.bin, hero.v]).toEqual([null, 4]);
  });

  test("puts them back on the street when the bin is gone", () => {
    const { hideout, hero, taken, noises } = inside();
    taken.add("another");
    expect(hideout.step()).toBe(true);
    taken.add("bin");
    expect(hideout.step()).toBe(false);
    expect([hideout.bin, hero.x, hero.y]).toEqual([null, 10, 21.2]);
    expect(noises).toHaveLength(1);
  });

  test("does that too for who is thrown down in the same step", () => {
    const { hideout, hero, taken, noises } = inside();
    taken.add("bin");
    Object.assign(hero, { down: 0.5, z: 0.5 });
    expect(hideout.step()).toBe(false);
    expect([hideout.bin, hero.x, hero.y]).toEqual([null, 10, 21.2]);
    expect(noises).toHaveLength(1);
  });

  test("does nothing for who is in none, also after somebody took them out", () => {
    const { hideout, hero, noises } = inside();
    hideout.forgets();
    expect(hideout.bin).toBeNull();
    hero.v = 4;
    expect(hideout.step()).toBe(false);
    expect([hero.x, hero.y, hero.v, noises]).toEqual([10, 20, 4, []]);
  });
});
