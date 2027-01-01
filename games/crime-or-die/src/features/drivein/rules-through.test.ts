/** An explosion before a front, over the low wall of an upper floor, through fences, and two cars in one step. See `rules.test.ts`. */
import { expect, test, vi } from "vitest";
import { type Box, harm } from "../../drive/car";
import type { FenceKind } from "../../drive/fencekind";
import { vehicleOf } from "../../drive/vehicles";
import type { Guest } from "../../play/guest";
import type { Panel } from "../../play/kerb";
import type { Loose } from "../../play/loose";
import { SORTS } from "../../shops/pieces";
import { onMapOf } from "../../shops/units";
import { RED, STILL, TURNS, NOW, type Front, put, close, near6, frontTown } from "./testfronts";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, SOLID, start, house } = frontTown();

// --- An explosion before a front ---

test("an explosion takes a bite too, from so far, and only on the street", () => {
  for (const turn of TURNS) {
    const all = start();
    const { town, me, torn, crime } = all;
    const blast = vi.spyOn(town.blows, "blast").mockImplementation(() => {});
    const { front } = house(all, turn);
    const goes = (a: number, b: number, size = 5, h = 0, place = 0) => {
      torn.mockClear();
      crime.mockClear();
      blast.mockClear();
      const [x, y] = onMapOf(front, a, b);
      town.systems.drivein.wrecks(x, y, h, place, size, me);
      return { x, y, names: torn.mock.calls.map(([key]) => key) };
    };
    const { x, y } = goes(5, -1.6);
    expect(torn.mock.calls).toEqual([["bite:0:1:0:0:1", x, y, 0, 0, "wall", me]]);
    expect(crime.mock.calls).toEqual([[me, "wreck", x, y]]);
    expect(blast.mock.calls).toEqual([[x, y, 0, 0, 5, me]]);
    // The front goes first, and then what is behind it.
    const [bite = 0, then = 0] = [torn, blast].map((o) => o.mock.invocationCallOrder[0]);
    expect(bite).toBeLessThan(then);
    // Half of its size and then two thirds, and never further than a big one.
    expect(goes(5, -1.65).names).toEqual([]);
    expect(goes(5, -2.5, 10).names).toHaveLength(1);
    expect(goes(5, -2.55, 10).names).toEqual([]);
    // At a corner it is both sides, and what is gone stays gone.
    expect(goes(0.1, 0.1).names).toEqual(["bite:0:1:0:0:0", "bite:0:1:0:3:2"]);
    expect(crime).toHaveBeenCalledTimes(2);
    town.stands.taken.add("bite:0:1:0:0:0");
    expect(goes(0.1, 0.1).names).toEqual(["bite:0:1:0:3:2"]);
    town.stands.taken.clear();
    // Up on a bridge the street does not notice, and in a shop it stays there.
    expect(goes(5, -1, 5, 1.45).names).toHaveLength(1);
    for (const h of [1.55, -1.55]) {
      expect(goes(5, -1, 5, h).names).toEqual([]);
      expect(blast).not.toHaveBeenCalled();
    }
    const place = 4e8;
    const inside = goes(5, -1, 5, 6, place);
    expect(inside.names).toEqual([]);
    expect(blast.mock.calls).toEqual([[inside.x, inside.y, 6, place, 5, me]]);
    town.systems.drivein.fronts = false;
    expect(goes(5, -1).names).toEqual([]);
    expect(blast).toHaveBeenCalledOnce();
  }
});

test("a station and a safehouse stay whole, whatever goes off in there", () => {
  const { town, me } = start();
  const blast = vi.spyOn(town.blows, "blast").mockImplementation(() => {});
  town.systems.drivein.wrecks(HERE.x, HERE.y, 0, 1, 9, me);
  const isDen = vi.spyOn(town.stands, "isDen").mockReturnValue(true);
  town.systems.drivein.wrecks(HERE.x, HERE.y, 0, 4e8, 9, me);
  expect(isDen).toHaveBeenCalledWith(4e8);
  expect(blast).not.toHaveBeenCalled();
});

test("an explosion within a metre of a shop is for that shop, on all of its sides", () => {
  const all = start();
  const { town, me, near, shop, torn } = all;
  vi.spyOn(town.blows, "blast").mockImplementation(() => {});
  const { front } = house(all, 0.6);
  const [x, y] = onMapOf(front, 5, -0.5);
  const at = { x, y };
  const breaks = (a: number, b: number) => {
    // The shop with its own spot `a, b` right there.
    const [px, py] = onMapOf({ ...front, x: 0, y: 0 }, a, b);
    near.doors = [];
    shop("a", 0.6, { pieces: [] }, { x: at.x - px, y: at.y - py });
    torn.mockClear();
    town.systems.drivein.wrecks(at.x, at.y, 0, 0, 5, me);
    return torn.mock.calls.length;
  };
  for (const [out, many] of [
    [0.95, 0],
    [1.05, 1],
  ] as const) {
    expect(breaks(-out, 6)).toBe(many);
    expect(breaks(10 + out, 6)).toBe(many);
    expect(breaks(5, -out)).toBe(many);
    expect(breaks(5, 12 + out)).toBe(many);
  }
});

test("nor does it break a car park, or a house that is further away than it reaches", () => {
  for (const turn of [0, Math.PI / 2]) {
    for (const [size, many] of [
      [11.6, 0],
      [11.9, 1],
    ] as const) {
      for (const [width, depth] of [
        [size - 1, 1],
        [1, size - 1],
      ] as const) {
        const all = start();
        vi.spyOn(all.town.blows, "blast").mockImplementation(() => {});
        const { h, front } = house(all, turn);
        Object.assign(h, { width, depth });
        // 7.5 metres from the middle, and it reaches 1.625 besides half of what the house measures.
        const [x, y] = onMapOf(front, 5, -1.5);
        all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
        expect(all.torn).toHaveBeenCalledTimes(many);
      }
    }
  }
  const all = start();
  vi.spyOn(all.town.blows, "blast").mockImplementation(() => {});
  const { h, front } = house(all, 0.6);
  house(all, 0.6, 2);
  vi.spyOn(all.town.stands.garages, "of").mockImplementation((o) => (o === h ? {} : null) as never);
  const [x, y] = onMapOf(front, 5, -1);
  all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
  const names = () => all.torn.mock.calls.map(([key]) => key);
  expect(names()).toEqual(["bite:0:2:0:0:1"]);
  // Of all houses that it does reach, and not of the first alone.
  vi.spyOn(all.town.stands.garages, "of").mockReturnValue(null as never);
  all.torn.mockClear();
  all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null);
  expect(names()).toEqual(["bite:0:1:0:0:1", "bite:0:2:0:0:1"]);
  vi.spyOn(all.town, "nearTo").mockReturnValue(null);
  expect(() => all.town.systems.drivein.wrecks(x, y, 0, 0, 5, null)).not.toThrow();
});

// --- Over the low wall of an upper floor, and through fences ---

/** A long thin thing that looks that way, with the nose of the car 0.1 in it. `off`: radians from straight at it. */
function against(car: Loose, dir: number, v: number, off = 0, long = 6): Box {
  const [c, s] = [Math.cos(dir + Math.PI / 2 + off), Math.sin(dir + Math.PI / 2 + off)];
  const deep = (car.long / 2) * Math.cos(off) + (car.wide / 2) * Math.abs(Math.sin(off));
  const far = deep + 0.15 - 0.1;
  Object.assign(car, { ...HERE, dir: dir + Math.PI / 2 + off, vx: c * v, vy: s * v });
  const [x, y] = [HERE.x - Math.sin(dir) * far, HERE.y + Math.cos(dir) * far];
  return { ...STILL, x, y, dir, long, wide: 0.3 };
}

test("over the low wall of an upper floor only at speed, straight at it", () => {
  // Along the map too: then it is pushed back along one side of that only.
  for (const dir of [...TURNS, 0, Math.PI / 2]) {
    for (const off of [0, 0.7, -0.7]) {
      const { town, me, car, show } = start();
      const least = 9 / Math.cos(off);
      car.h = 7;
      expect(town.systems.drivein.over(car, against(car, dir, least - 0.05, off), me)).toBe(false);
      expect([car.broke, car.damage, me.shake, show.mock.calls]).toEqual([0, 0, 0, []]);
      const w = against(car, dir, least + 0.05, off);
      const { x, y, vx, vy } = car;
      expect(town.systems.drivein.over(car, w, me)).toBe(true);
      expect(show.mock.calls).toEqual([[{ kind: "shatter", x, y, h: 7, vx, vy, made: "wall" }]]);
      expect([car.vx, car.vy]).toEqual(close(vx * 0.82, vy * 0.82));
      expect([car.x, car.y, car.broke, car.damage, me.shake]).toEqual([x, y, NOW, 9, 0.3]);
    }
  }
});

test("a moment later it is still in the wall it broke, and one that it does not touch is nothing", () => {
  const { town, me, car, show } = start();
  const w = against(car, 0.6, 12);
  Object.assign(car, { broke: NOW - 0.75 });
  expect(town.systems.drivein.over(car, w, me)).toBe(true);
  expect([car.damage, show.mock.calls]).toEqual([0, []]);
  expect(town.systems.drivein.over(car, { ...w, x: w.x + 9 }, me)).toBe(false);
  Object.assign(car, { broke: NOW - 0.85, damage: 80 });
  me.shake = 0.5;
  expect(town.systems.drivein.over(car, w, me)).toBe(true);
  expect([car.damage, me.shake, show.mock.calls.length]).toEqual([84, 0.5, 1]);
  Object.assign(car, { broke: 0 });
  expect(town.systems.drivein.over(car, against(car, 0.6, 12), null)).toBe(true);
  expect(me.shake).toBe(0.5);
});

/** A fence that goes at five metres per second, and keeps eight tenths. */
const BOARDS: FenceKind = { name: "boards", high: 1, half: 0.15, breaks: 5, keeps: 0.8, climb: 0 };
function fenced() {
  const all = start();
  const { town, me, car, near, nearby, torn } = all;
  const hurt = vi.fn();
  /** Against one or more of them, all on the same spot. Gives back the names of those that went. */
  const meets = (
    kinds: readonly (Partial<Panel> & { kind: FenceKind })[],
    { v, off = 0, dir = 0.6, long = 6 }: { v: number; off?: number; dir?: number; long?: number },
    by: typeof me | null = me,
  ) => {
    const box = against(car, dir, v, off, long);
    near.panels = kinds.map((k, n) => ({ ...box, key: `fence:${n}`, ...k }));
    torn.mockClear();
    hurt.mockClear();
    town.systems.drivein.ram(car, nearby, by, hurt);
    return torn.mock.calls.map(([key]) => key);
  };
  return { ...all, hurt, meets };
}

test("a fence goes from its own speed on, straight at it, and for something heavy from half of that", () => {
  const { car, hurt, meets } = fenced();
  for (const dir of TURNS) {
    for (const [mass, off, least] of [
      [4900, 0, 5],
      [4900, 0.8, 5 / Math.cos(0.8)],
      [4900, -0.8, 5 / Math.cos(0.8)],
      [5500, 0, 2.5],
    ] as const) {
      car.mass = mass;
      expect(meets([{ kind: BOARDS }], { dir, off, v: least - 0.05 })).toEqual([]);
      // It stops there, and that is a crash.
      expect(hurt.mock.calls).toEqual([[expect.any(Number), 0]]);
      expect(hurt.mock.calls[0]?.[0]).toBeGreaterThan(0);
      expect(Math.hypot(car.vx, car.vy)).toBeLessThan(least - 0.1);
      expect(meets([{ kind: BOARDS }], { dir, off, v: least + 0.05 })).toEqual(["fence:0"]);
      expect(hurt).not.toHaveBeenCalled();
    }
  }
});

test("what a fence costs, and who hears of it", () => {
  const { me, car, bumped, torn, meets } = fenced();
  for (const [mass, keep, much] of [
    [4900, 0.8, 1.6],
    [5500, Math.sqrt(0.8), 0.3],
  ] as const) {
    Object.assign(car, { mass, damage: 10, broke: 0, walled: 0 });
    me.shake = 0.1;
    bumped.mockClear();
    meets([{ kind: BOARDS }], { v: 10 });
    const left = [Math.cos(car.dir) * 10 * keep, Math.sin(car.dir) * 10 * keep] as const;
    expect([car.vx, car.vy]).toEqual(close(...left));
    const [box] = torn.mock.calls;
    const at = [expect.any(Number), expect.any(Number)];
    expect(box).toEqual(["fence:0", ...at, ...close(...left), "boards", me]);
    // The spot of the fence, and not that of the car.
    expect(Math.hypot((box?.[1] ?? 0) - car.x, (box?.[2] ?? 0) - car.y)).toBeCloseTo(2.4);
    expect(car.damage).toBeCloseTo(10 + much);
    expect([car.broke, car.walled]).toEqual([0, 0]);
    expect(bumped.mock.calls).toEqual([[near6((1 - 0.8) * 14)]]);
    expect(me.shake).toBeCloseTo(0.2);
  }
  Object.assign(car, { mass: 1400, damage: 83.5 });
  me.shake = 0.3;
  meets([{ kind: BOARDS }, { kind: BOARDS }], { v: 10 });
  expect([car.damage, me.shake]).toEqual([84, 0.35]);
  me.shake = 0;
  bumped.mockClear();
  expect(meets([{ kind: BOARDS }], { v: 10 }, null)).toEqual(["fence:0"]);
  expect([me.shake, bumped.mock.calls]).toEqual([0, []]);
  expect(torn.mock.calls[0]?.at(-1)).toBeNull();
});

test("over a low one, or down below it, it does not touch a fence", () => {
  const { car, hurt, meets } = fenced();
  for (const [h, many] of [
    [0.75, 1],
    [0.85, 0],
    [-0.95, 1],
    [-1.05, 0],
  ] as const) {
    car.h = h;
    expect(meets([{ kind: BOARDS }], { v: 10 })).toHaveLength(many);
  }
  car.h = 0;
  // Far away or right behind the car, and after that one which it does hit.
  const behind = { x: HERE.x + Math.sin(0.6) * 3, y: HERE.y - Math.cos(0.6) * 3 };
  for (const other of [{ x: HERE.x + 40, y: HERE.y }, behind]) {
    const both = [{ kind: BOARDS, ...other }, { kind: BOARDS }];
    expect(meets(both, { v: 10, dir: 0.6 })).toEqual(["fence:1"]);
  }
  car.h = 0.85;
  const high = { ...BOARDS, high: 3 };
  expect(meets([{ kind: BOARDS }, { kind: high }], { v: 10 })).toEqual(["fence:1"]);
  expect(hurt).not.toHaveBeenCalled();
});

test("only something heavy gets through a thick one, and what comes after it is still asked", () => {
  const { car, hurt, meets } = fenced();
  const thick = { ...BOARDS, heavy: true };
  car.mass = 4900;
  expect(meets([{ kind: thick }], { v: 20 })).toEqual([]);
  expect(hurt).toHaveBeenCalledOnce();
  car.mass = 5500;
  expect(meets([{ kind: thick }], { v: 20 })).toEqual(["fence:0"]);
  // Pushed back a bit by the first, and still in the second.
  car.mass = 1400;
  const thin = { kind: { ...BOARDS, breaks: 0 }, ...HERE };
  expect(meets([{ kind: thick }, thin], { v: 6 })).toEqual(["fence:1"]);
});

test("along the map a fence is hit as well: it is pushed back along one side only", () => {
  const { meets } = fenced();
  for (const dir of [0, Math.PI / 2]) {
    expect(meets([{ kind: BOARDS }], { dir, v: 10 })).toEqual(["fence:0"]);
  }
});

test("a table goes on its short side too, and a fence does not", () => {
  const { town, car, near, nearby, torn, hurt } = fenced();
  for (const dir of TURNS) {
    const [c, s] = [Math.cos(dir), Math.sin(dir)];
    for (const [piece, v, end, many] of [
      [true, 5.05, 1, 1],
      [true, 4.95, 1, 0],
      [true, 5.05, -1, 1],
      [false, 20, 1, 0],
    ] as const) {
      // It drives along the table, against the end of that.
      const far = car.long / 2 + 1.5 - 0.1;
      const at = { x: HERE.x + c * far * end, y: HERE.y + s * far * end };
      Object.assign(car, HERE, { dir, vx: c * v * end, vy: s * v * end });
      near.panels = [{ ...STILL, ...at, dir, long: 3, wide: 0.6, key: "t", kind: BOARDS, piece }];
      torn.mockClear();
      hurt.mockClear();
      town.systems.drivein.ram(car, nearby, null, hurt);
      expect(torn).toHaveBeenCalledTimes(many);
      expect(hurt).toHaveBeenCalledTimes(1 - many);
    }
    // Fast along it, and slowly against its long side. That is 0.825 metres from its edge, so further than that past its end it is the end.
    for (const [on, many] of [
      [1.4, 0],
      [1.5 + 0.7, 0],
      [1.5 + 0.85, 1],
    ] as const) {
      const deep = car.wide / 2 + 0.3 - 0.1;
      const at = { x: HERE.x + c * on - s * deep, y: HERE.y + s * on + c * deep };
      Object.assign(car, HERE, { dir, vx: c * 20 - s * 2, vy: s * 20 + c * 2, broke: 0 });
      const table = { long: 3, wide: 0.6, key: "t", kind: BOARDS, piece: true };
      near.panels = [{ ...STILL, ...at, ...table, dir }];
      torn.mockClear();
      town.systems.drivein.ram(car, nearby, null, hurt);
      expect(torn).toHaveBeenCalledTimes(many);
    }
  }
});

test("a small thing at the nose of a car that goes slanted over the map is close enough", () => {
  const { town, car, near, nearby, torn } = fenced();
  const dir = Math.PI / 4;
  const far = car.long / 2 + 0.25 - 0.1;
  const at = { x: HERE.x + Math.cos(dir) * far, y: HERE.y + Math.sin(dir) * far };
  Object.assign(car, HERE, { dir, vx: Math.cos(dir) * 10, vy: Math.sin(dir) * 10 });
  const stool = { long: 0.5, wide: 0.5, key: "t", kind: BOARDS, piece: true };
  near.panels = [{ ...STILL, ...at, ...stool, dir }];
  town.systems.drivein.ram(car, nearby, null, () => {});
  expect(torn).toHaveBeenCalledOnce();
});

test("a wall of an open building is a crash, and what stands in there is not", () => {
  const { me, car, bumped, meets } = fenced();
  const { wall, stock } = SORTS;
  for (const [kind, mass, keep, much, walled] of [
    [wall, 1400, 0.66, harm(14, 1400, 0), NOW],
    [wall, 5500, Math.sqrt(0.66), harm(14, 5500, 0), NOW],
    [stock, 1400, 0.92, 0.08 * 8, 0],
  ] as const) {
    Object.assign(car, { mass, damage: 10, broke: 0, walled: 0 });
    bumped.mockClear();
    expect(meets([{ kind, piece: true }], { v: 14 })).toHaveLength(1);
    expect(Math.hypot(car.vx, car.vy)).toBeCloseTo(14 * keep);
    expect(car.damage).toBeCloseTo(10 + much);
    expect([car.broke, car.walled]).toEqual([NOW, walled]);
    expect(bumped.mock.calls).toEqual([[near6((1 - kind.keeps) * 14)]]);
  }
  Object.assign(car, { mass: 1400, damage: 90, walled: 0 });
  meets([{ kind: wall, piece: true }], { v: 14 }, me);
  expect(car.damage).toBe(100);
});

test("what holds when the world says so: walls, and with nothing at all the door of a warehouse too", () => {
  const { town, car, meets } = fenced();
  const { wall, glass, gate } = SORTS;
  const of = { piece: true };
  for (const [breaks, gone] of [
    ["walls", [1, 1, 1, 1, 1]],
    ["windows", [0, 1, 1, 1, 1]],
    ["nothing", [0, 0, 1, 1, 1]],
  ] as const) {
    town.breaks = breaks;
    const many = [
      { kind: wall, ...of },
      { kind: gate, ...of },
      { kind: glass, ...of },
      { kind: BOARDS },
      // The wall round a garden is no wall of a building.
      { kind: { ...BOARDS, solid: true } },
    ].map((one) => {
      Object.assign(car, { broke: 0, walled: 0, damage: 0 });
      return meets([one], { v: 20 }).length;
    });
    expect(many).toEqual(gone);
  }
});

test("two pieces of one wall are one blow, and a chair before it is not a part of that", () => {
  const { car, meets } = fenced();
  const { wall, stock } = SORTS;
  const after = (kind: FenceKind, when: Partial<Loose>, v: number, piece = true) => {
    Object.assign(car, { broke: 0, walled: 0, damage: 0 }, when);
    const many = meets([{ kind, piece }], { v }).length;
    return { many, damage: car.damage, left: Math.hypot(car.vx, car.vy) };
  };
  const once = { many: 1, damage: near6(harm(20, car.mass, 0)), left: near6(20 * 0.66) };
  const again = { many: 1, damage: 0, left: near6(20 * 0.66 ** 0.3) };
  expect(after(wall, { walled: NOW - 0.14 }, 20)).toEqual(again);
  expect(after(wall, { walled: NOW - 0.16 }, 20)).toEqual(once);
  expect(after(wall, { broke: NOW - 0.01 }, 20)).toEqual(once);
  // Slowly it takes longer to the next one, and that one needs less.
  const least = 11 * 0.55;
  expect(after(wall, { walled: NOW - 1.9 / 6.1 + 0.01 }, least + 0.05).many).toBe(1);
  expect(after(wall, { walled: NOW - 1.9 / 6.1 + 0.01 }, least - 0.05).many).toBe(0);
  expect(after(wall, { walled: NOW - 1.9 / 6.1 - 0.01 }, least + 0.05).many).toBe(0);
  // What stands in there goes by the moment alone, and needs as much as the first.
  const { keeps } = stock;
  const light = (keep: number) => ({ many: 1, damage: near6((1 - keeps) * 8), left: near6(keep) });
  expect(after(stock, { broke: NOW - 0.14 }, 5)).toEqual(light(5 * keeps ** 0.3));
  expect(after(stock, { broke: NOW - 0.16 }, 5)).toEqual(light(5 * keeps));
  expect(after(stock, { walled: NOW - 0.01 }, 5)).toEqual(light(5 * keeps));
  expect(after(stock, { broke: NOW - 0.14 }, 3.4).many).toBe(0);
  expect(after(stock, { broke: NOW - 0.14 }, 5, false)).toEqual(light(5 * keeps));
});

// --- Two cars in one step, and what is said first ---

test("two cars in one step have a blow each, whatever they go through, and each driver feels their own", () => {
  const all = fenced();
  const { town, me, car, nearby, near, shop, bumped, torn, show } = all;
  const friend = { shake: 0, bumped: vi.fn() };
  const other = town.free(vehicleOf("merrow"), RED, 0.5, HERE.x, HERE.y, 0);
  const [v, { wall, stock }] = [14, SORTS];
  const u = shop("a", 0.6, SOLID);
  const { front } = house(all, 0.6);
  const meets = (kind: FenceKind) => (one: Loose, by: Guest) => {
    near.panels = [{ ...against(one, 0.6, v), key: "piece", kind, piece: true }];
    town.systems.drivein.ram(one, nearby, by, () => {});
  };
  const enters = (at: Front) => (one: Loose, by: Guest) => {
    near.doors = at === u ? [u] : [];
    put(one, at, { a: 5, v });
    town.systems.drivein.breakIn(one, nearby, by);
  };
  const jumps = (one: Loose, by: Guest) => town.systems.drivein.over(one, against(one, 0.6, v), by);
  for (const [goes, keep, much, walled] of [
    [enters(u), 0.66, harm(v, car.mass, 0), NOW],
    [enters(front), 0.6, harm(v, car.mass, 0), 0],
    [meets(wall), 0.66, harm(v, car.mass, 0), NOW],
    [meets(stock), 0.92, 0.08 * 8, 0],
    [jumps, 0.82, 9, 0],
  ] as const) {
    for (const spy of [bumped, friend.bumped, torn, show]) spy.mockClear();
    Object.assign(me, { shake: 0 });
    friend.shake = 0;
    for (const one of [car, other]) {
      Object.assign(one, { driven: false, broke: 0, walled: 0, damage: 0 });
    }
    goes(car, me);
    goes(other, friend as unknown as Guest);
    for (const one of [car, other]) {
      expect(Math.hypot(one.vx, one.vy)).toBeCloseTo(v * keep);
      expect(one.damage).toBeCloseTo(much);
      expect([one.broke, one.walled]).toEqual([NOW, walled]);
    }
    expect(friend.bumped.mock.calls).toEqual(bumped.mock.calls);
    expect([friend.shake, me.shake > 0]).toEqual([me.shake, true]);
    const by = torn.mock.calls.map((call) => call.at(-1));
    const half = by.length / 2;
    expect(by.slice(0, half).every((who) => who === me)).toBe(true);
    expect(by.slice(half).every((who) => who === (friend as unknown))).toBe(true);
    expect(by.length + show.mock.calls.length).toBeGreaterThan(1);
  }
});

test("what is said first: the front, the police, its pieces, and at the end the blow", () => {
  /** All that the town and the driver heard, in the order they did. What broke by its own name. */
  const said = ({ torn, crime, bumped, look, show }: ReturnType<typeof start>) =>
    Object.entries({ torn, crime, bumped, look, show })
      .flatMap(([name, { mock }]) =>
        mock.calls.map((call, k) => ({
          name: name === "torn" ? String(call[0]) : name,
          at: mock.invocationCallOrder[k] ?? 0,
        })),
      )
      .sort((a, b) => a.at - b.at)
      .map(({ name }) => name);

  // Two shops at once: all of the first one, and then the next.
  const seam = start();
  const u = seam.shop("a", 0.6, SOLID);
  seam.beside(u, "b");
  seam.goes(u, { a: 10.5, v: 14 });
  expect(said(seam)).toEqual([
    ...["front:a", "crime", "wall:all"],
    ...["front:b", "crime", "wall:left", "glass:front"],
    ...["bumped", "look"],
  ]);

  // Of a house all that goes is one crime.
  const plain = start();
  plain.goes(house(plain, 0.6).front, { a: 3.33, v: 14 });
  expect(said(plain)).toEqual([...["bite:0:1:0:0:1", "bite:0:1:0:0:0"], "crime", "bumped", "look"]);

  // And for an explosion each bite is one, before what the blast does behind it.
  const blown = start();
  const blast = vi.spyOn(blown.town.blows, "blast").mockImplementation(() => {});
  const { front } = house(blown, 0.6);
  const [x, y] = onMapOf(front, 0.1, 0.1);
  blown.town.systems.drivein.wrecks(x, y, 0, 0, 5, blown.me);
  expect(said({ ...blown, show: blast as never })).toEqual([
    ...["bite:0:1:0:0:0", "crime", "bite:0:1:0:3:2", "crime", "show"],
  ]);

  // Of a fence the driver feels it before it is gone.
  const boards = fenced();
  boards.meets([{ kind: BOARDS }, { kind: BOARDS }], { v: 20 });
  expect(said(boards)).toEqual(["bumped", "fence:0", "bumped", "fence:1"]);
});
