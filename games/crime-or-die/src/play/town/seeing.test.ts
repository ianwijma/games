/**
 * What you see happen in a town: a bang, blood, dogs that run off, and the blood under who lies there. The town is made up, with the real
 * blood and the real dogs. The ragdolls and how somebody slides along a wall only write down here what they were asked.
 */
import { beforeEach, expect, test, vi } from "vitest";
import { STEP } from "../../drive/car";
import { CREW, lookOf } from "../../people/folk";
import { Walker } from "../../traffic/walker";
import { STARS } from "../bang";
import type { Effect, Sight } from "../effects";
import type { Loose } from "../loose";
import { Mess } from "../mess";
import { Strays } from "../strays";
import { Town } from "../town";

const at = { x: 10, y: 20, h: 3 };

/** A town with only what somebody sees. Every method is that of the game. */
function start() {
  const mess = new Mess();
  const said: unknown[][] = [];
  const says = (name: string) => vi.fn((...given: unknown[]) => void said.push([name, ...given]));
  const pools = new Map<object, { x: number; y: number; size: number }>();
  const ragdolls = {
    ...{ blast: says("blast"), because: says("because"), flinch: says("flinch") },
    ...{ moves: says("moves"), pool: (w: object) => pools.get(w) ?? null },
  };
  const own = {
    ...{ mess, strays: new Strays(), effects: [] as Effect[], now: 7, depth: 0 },
    ...{ guests: [] as object[], loose: [] as Loose[], systems: { ragdolls } },
    flow: { people: { walkers: [] as Walker[] }, bodies: [] as object[] },
  };
  const town = Object.assign(Object.create(Town.prototype) as Town, own as unknown as Town);
  /** What the blood is told, and how high the floor was then. */
  for (const name of ["noise", "wreckage", "shatter", "splash", "nick", "topple"] as const) {
    const was = mess[name].bind(mess) as (...given: unknown[]) => void;
    Object.assign(mess, {
      [name]: (...given: unknown[]) => {
        said.push([`mess.${name}`, mess.floor, ...given]);
        was(...given);
      },
    });
  }
  const walker = (x: number, y: number, more: object = {}) => {
    const { walkers } = own.flow.people;
    const block = {} as never;
    const w = new Walker(walkers.length + 1, lookOf(CREW.driver, 7), block, 1, null, 0, block);
    walkers.push(Object.assign(w, { x, y, ...more }));
    return w;
  };
  return { town, mess, said, own, ragdolls, pools, walker };
}
let on: ReturnType<typeof start>;
beforeEach(() => {
  on = start();
});
const show = (s: Sight) => on.town.show(s);

test("something with a size is there from now on, where it was, and makes its own noise", () => {
  const { town, mess, said, own } = on;
  Object.assign(mess, { floor: -4, place: 55 });
  show({ kind: "money", ...at, size: 200 });
  own.now = 8;
  town.now = 8;
  show({ kind: "glass", x: 1, y: 2, h: 0, size: 2 });
  expect(town.effects).toEqual([
    { kind: "money", ...at, place: 55, since: 7, size: 200 },
    { kind: "glass", x: 1, y: 2, h: 0, place: 55, since: 8, size: 2 },
  ]);
  expect(said).toEqual([
    ["mess.noise", 3, "money", 10, 20, 200],
    ["mess.noise", 0, "glass", 1, 2, 2],
  ]);
  // And then the floor is that of who plays here again.
  expect(mess.floor).toBe(-4);
});

test("a bang throws whoever is within its reach, and shakes the picture of everybody", () => {
  const { walker, said, own } = on;
  const [near, edge, other, far] = [
    walker(12, 20),
    walker(10, 24.99),
    walker(10, 17),
    walker(10, 25),
  ];
  own.guests.push({ shake: 0.1 }, { shake: 0.85 });
  show({ kind: "blast", ...at, size: 5 });
  expect(said).toEqual([
    ["mess.noise", 3, "blast", 10, 20, 5],
    ["mess.wreckage", 3, 10, 20, 5],
    ["blast", 10, 20, 5, 3],
    ["because", near, "blast"],
    ["because", edge, "blast"],
    ["because", other, "blast"],
  ]);
  expect(said.flat()).not.toContain(far);
  // Never more than 0.9.
  expect(own.guests).toEqual([{ shake: 0.1 + 5 / 24 }, { shake: 0.9 }]);
});

test("pieces fly out of a big one only", () => {
  const { said } = on;
  const wreckage = () => said.filter(([what]) => what === "mess.wreckage");
  show({ kind: "blast", ...at, size: STARS - 0.01 });
  expect(wreckage()).toEqual([]);
  show({ kind: "blast", ...at, size: STARS });
  expect(wreckage()).toEqual([["mess.wreckage", 3, 10, 20, STARS]]);
  // Something else of that size is no bang.
  show({ kind: "party", ...at, size: STARS });
  expect(wreckage()).toHaveLength(1);
  expect(said.filter(([what]) => what === "blast")).toHaveLength(2);
});

test("what breaks, blood, and a lamp: each at its own height, with the way it goes", () => {
  const { mess, said, town } = on;
  mess.floor = -4;
  show({ kind: "shatter", ...at, vx: 3, vy: 4, made: "hedge" });
  show({ kind: "splash", ...at, vx: 3, vy: 4 });
  show({ kind: "topple", ...at, vx: 3, vy: 4 });
  expect(said).toEqual([
    ["mess.shatter", 3, 10, 20, 3, 4, "hedge"],
    ["mess.noise", 3, "leaves", 10, 20],
    ["mess.splash", 3, 10, 20, 3, 4],
    // As loud as it was hard.
    ["mess.noise", 3, "hit", 10, 20, 5],
    ["mess.topple", 3, 10, 20, 3, 4],
    ["mess.noise", 3, "pole", 10, 20],
  ]);
  expect([mess.floor, town.effects]).toEqual([-4, []]);
});

test("a few drops: the one who stands closest flinches, on that same floor", () => {
  const { walker, mess, said } = on;
  const nick = () => {
    said.length = 0;
    show({ kind: "nick", ...at, vx: 3, vy: 4 });
    return said;
  };
  // The closest one is not the first one.
  const [far, close, wrong, same] = [
    walker(11.1, 20, { low: 3 }),
    walker(10.5, 20, { low: 3.99, dx: 0.6, dy: -0.8 }),
    walker(10, 20, { low: 4 }),
    walker(10, 20.5, { low: 3 }),
  ];
  expect(nick()).toEqual([
    ["mess.nick", 3, 10, 20, 3, 4],
    ["mess.noise", 3, "nick", 10, 20],
    ["flinch", close, 10.5, 20, 3.99, 0.6, -0.8, 3, 4],
  ]);
  expect([far, close, wrong, same].map((w) => mess.flinching(w))).toEqual([0, 1, 0, 0]);
  Object.assign(close, { x: 30 });
  Object.assign(same, { x: 30 });
  expect(nick()[2]?.[1]).toBe(far);
  // Further than 1.2 metres away it was nobody.
  Object.assign(far, { x: 11.21 });
  expect(nick()).toHaveLength(2);
});

test("who walks dogs lets go of them, once, and has nothing in their hand after that", () => {
  const { town, walker, said } = on;
  const [five, one, none] = ["dogs", "dog", "bag"].map((item, k) => {
    const w = walker(k, 2 * k, { low: 1 + k });
    Object.assign(w.look, { item, dice: 0.3 + k / 10 });
    return w;
  }) as [Walker, Walker, Walker];
  const seen = vi.spyOn(town, "show");
  for (const w of [five, one, none, five]) town.unleash(w, 3, -4);
  expect(seen.mock.calls).toEqual([
    [{ kind: "dogs", x: 0, y: 0, h: 1, vx: 3, vy: -4, many: 5, dice: five.look.dice }],
    [{ kind: "dogs", x: 1, y: 2, h: 2, vx: 3, vy: -4, many: 1, dice: one.look.dice }],
  ]);
  expect(one.look.dice).not.toBe(five.look.dice);
  expect([five, one, none].map((w) => w.look.item)).toEqual(["none", "none", "bag"]);
  expect(said).toEqual([
    ["mess.noise", 1, "dogs", 0, 0],
    ["mess.noise", 2, "dogs", 1, 2],
  ]);
  expect(town.strays.all.map(({ h, since }) => [h, since])).toEqual([
    ...Array.from({ length: 5 }, () => [1, 7]),
    [2, 7],
  ]);
});

test("a small one is as high as whoever does something now, and 1 when nobody says how big", () => {
  const { town } = on;
  const seen = vi.spyOn(town, "show").mockImplementation(() => {});
  town.flash("glass", 1, 2);
  town.depth = -6;
  town.flash("money", 3, 4, 50);
  town.splash(5, 6, 7, 8, 9);
  expect(seen.mock.calls).toEqual([
    [{ kind: "glass", x: 1, y: 2, h: 0, size: 1 }],
    [{ kind: "money", x: 3, y: 4, h: -6, size: 50 }],
    [{ kind: "splash", x: 5, y: 6, h: 9, vx: 7, vy: 8 }],
  ]);
});

// --- The blood of one step ---

/** Writes down what the blood is asked in a step, with the floor at that moment. */
function steps() {
  const { mess, said, own } = on;
  const hears = (o: object, name: string, word: string) => {
    const was = (o as Record<string, (...given: unknown[]) => unknown>)[name]?.bind(o);
    Object.assign(o, {
      [name]: (...given: unknown[]) => {
        said.push([word, mess.floor, ...given]);
        return was?.(...given);
      },
    });
  };
  hears(mess, "step", "step");
  for (const name of ["rests", "gotUp", "tread"]) hears(mess, name, name);
  own.strays.step = (dt, now) => void said.push(["dogs", dt, now]);
  return () => {
    said.length = 0;
    on.town.dirty();
    return said;
  };
}
/** Something to drive through, or nobody looks at wheels. */
const stained = () => on.mess.stains.push({} as never);

test("first the blood that flies, then the bodies, the dogs, and who lies there", () => {
  const { walker, pools } = on;
  const [doll, hurt, fell, flies, walks] = [
    walker(1, 1, { state: "lie", low: 2 }),
    walker(2, 2, { state: "lie", hurt: true }),
    walker(3, 3, { state: "lie", low: 1 }),
    walker(4, 4, { state: "fly" }),
    walker(5, 5, { low: 5 }),
  ];
  pools.set(doll, { x: 11, y: 12, size: 0.8 });
  const dirty = steps();
  expect(dirty()).toEqual([
    ["step", 0, STEP],
    ["moves"],
    ["dogs", STEP, 7],
    // Where their body is. Without one where they fell: an ambulance has to come for who is hurt.
    ["rests", 2, doll, 11, 12, 0.8],
    ["rests", 0, hurt, 2, 2, 1.1],
    ["rests", 1, fell, 3, 3, 0.3],
    ["gotUp", 5, walks],
  ]);
  expect(on.said.flat()).not.toContain(flies);
});

test("a dog that runs bounces off what stands around it there, and one that is higher runs over it", () => {
  const { town, own } = on;
  Object.assign(town, { trailers: [] });
  /** Somebody who sees a low wall right before the spot where they stand, or nothing. */
  const sees = (x: number, walls: object[]) => ({
    focus: () => ({ x, y: 0 }),
    near: { walls, panels: [], kerbs: [], carts: [], doors: [], rails: [] },
  });
  const wall = (x: number) => ({
    ...{ x: x + 1, y: 0, dir: 0, long: 0.2, wide: 20, vx: 0, vy: 0, low: true, h: 0 },
  });
  // The first one sees no wall, so who looks by way of the first player runs through that of the second.
  own.guests.push(sees(0, []), sees(500, [wall(500)]));
  for (const [x, h] of [
    [500, 0],
    [500, 1],
    [0, 0],
  ] as const) {
    town.strays.loosen({ x, y: 0, h, vx: 1, vy: 0, many: 1, dice: 0.5 }, 7);
  }
  const all = town.strays.all;
  for (const s of all) Object.assign(s, { y: 0, x: Math.round(s.x / 500) * 500, vx: 7, vy: 0 });
  for (let k = 0; k < 15; k++) town.dirty();
  const [stopped, above, free] = all;
  expect([stopped?.vx, above?.vx, free?.vx].map((v) => Math.sign(v ?? 0))).toEqual([-1, 1, 1]);
  expect(stopped?.x).toBeLessThan(501);
  expect(above?.x).toBeGreaterThan(501);
  expect(free?.x).toBeGreaterThan(1);
});

const moves = (more: object) =>
  ({ x: 1, y: 2, h: 0, vx: 3, vy: 4, long: 4, wide: 2, ...more }) as never;

test("wheels draw lines of blood as soon as there is any, each at its own height", () => {
  const { own } = on;
  const [a, b, slow] = [
    moves({ h: 3 }),
    moves({ x: 5, vx: -6, vy: 8, wide: 2.5 }),
    moves({ vx: 1, vy: 0 }),
  ];
  own.loose.push(slow, a, b);
  const dirty = steps();
  expect(dirty().filter(([what]) => what === "tread")).toEqual([]);
  stained();
  expect(dirty().filter(([what]) => what === "tread")).toEqual([
    ["tread", 3, a, 1, 2, 0.6, 0.8, 4, 0.75],
    ["tread", 0, b, 5, 2, -0.6, 0.8, 4, 1],
  ]);
  // Just faster than one metre per second is enough.
  Object.assign(own.loose[0] as object, { vx: 1.01 });
  expect(dirty().filter(([what]) => what === "tread")).toHaveLength(3);
});

test("the traffic too, when it drives on the street and somebody is close enough to see it", () => {
  const { own, town, mess } = on;
  const body = (more: object) => ({
    ...{ x: 1, y: 2, h: 0, v: 9, dx: 0, dy: 1, long: 12, wide: 2.5, ...more },
  });
  const [stands, high, far, edge, second] = [
    body({ v: 1 }),
    body({ h: 1 }),
    body({ x: 51.01, y: 0 }),
    body({ x: 51, y: 0 }),
    body({ h: 0.99, v: 1.01 }),
  ];
  own.flow.bodies.push(stands, high, far, edge, second);
  const dirty = steps();
  stained();
  // Nobody plays here.
  expect(dirty().filter(([what]) => what === "tread")).toEqual([]);
  // Of two it is the closest one that counts.
  for (const x of [400, 1]) own.guests.push({ focus: () => ({ x, y: 0 }) });
  // The floor is that of the street again after the last loose car.
  own.loose.push(moves({ h: 3, vx: 0, vy: 0 }));
  expect(dirty().filter(([what]) => what === "tread")).toEqual([
    ["tread", 0, edge, 51, 0, 0, 1, 12, 1],
    ["tread", 0, second, 1, 2, 0, 1, 12, 1],
  ]);
  expect(mess.floor).toBe(0);
  expect(town.loose).toHaveLength(1);
});
