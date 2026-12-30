/** The walk through all that is alive: two things that are not the same never look the same, and what moved in the code does. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { type Shape, Snap, short } from "./snap";

const nothing = () => undefined;
const BARE: Shape = {
  ...{ named: nothing, titled: nothing, without: nothing },
  ...{ unordered: nothing, also: nothing },
};
function look(o: object, shape: Partial<Shape> = {}, names?: ReadonlyMap<object, string>) {
  const snap = new Snap({ ...BARE, ...shape }, names);
  const out = snap.whole(o, "it");
  snap.ends();
  return out;
}

describe("what is not the same does not look the same", () => {
  test("a thing that is met again says which one it is", () => {
    const [a, b] = [{ n: 1 }, { n: 1 }];
    expect(look({ a, b, c: a })).toEqual({ a: { n: 1 }, b: { n: 1 }, c: "@it.a" });
    expect(look({ a, b, c: b })).toMatchObject({ c: "@it.b" });
    const names = new Map([[a, "car 1"]]);
    expect(look({ list: [b, b, a] }, {}, names)).toEqual({
      list: [{ n: 1 }, "@it.list.0", "@car 1"],
    });
    // In itself too.
    const own: Record<string, unknown> = {};
    own.me = own;
    expect(look(own)).toEqual({ me: "@it" });
  });

  test("a few numbers are a value, so they are written out every time", () => {
    const [red, long] = [
      [214, 70, 58],
      [1, 2, 3, 4, 5],
    ];
    const all = { a: red, b: red, c: long, d: long };
    expect(look(all)).toEqual({ a: [214, 70, 58], b: [214, 70, 58], c: long, d: "@it.c" });
  });

  test("two with the same title each keep a name of their own", () => {
    const [a, b] = [{ shop: 7 }, { shop: 7 }];
    const titled = (o: object) => ("shop" in o ? `inside ${o.shop}` : undefined);
    expect(look({ a, b, c: a, d: b }, { titled })).toMatchObject({ c: "@inside 7", d: "@it.b" });
  });

  test("numbers that JSON does not know, texts, and what is no value at all", () => {
    const all = [
      ...[Number.NaN, "NaN", "#NaN", Infinity, -Infinity, 0, -0, "-0", "#-0", "'#NaN"],
      ...[null, "null", undefined, "undefined", "#undefined", () => 1, "@it", {}, []],
    ];
    const out = (look({ all }).all as unknown[]).map((v) => JSON.stringify(v));
    expect(new Set(out).size).toBe(all.length);
    expect(out.slice(0, 3)).toEqual(['"#NaN"', '"NaN"', '"\'#NaN"']);
    expect(look({ n: 0.00004, m: 0.1 + 0.2 })).toEqual({ n: 0.00004, m: 0.30000000000000004 });
  });

  test("bytes, however they are kept", () => {
    const { buffer } = new Uint8Array([1, 2, 3]);
    const all = { a: new DataView(buffer, 1), b: buffer, c: new Uint8Array([1]) };
    expect(look(all)).toEqual({ a: [2, 3], b: [1, 2, 3], c: [1] });
    expect(look({ d: new Float32Array([0.5, Number.NaN]) })).toEqual({ d: [0.5, "#NaN"] });
  });

  test("what weak maps and sets hold of everything that is met, whatever it is", () => {
    const [stain, dog, far] = [{ x: 1 }, { x: 2 }, { x: 3 }];
    const wet = new WeakMap([[stain, dog]]);
    // The key of this one is only known from the other.
    const barks = new WeakSet([dog]);
    const all = { barks, list: [stain], wet };
    expect(look(all)).toEqual({
      ...{ barks: { "it.wet.it.list.0": true }, list: [{ x: 1 }] },
      wet: { "it.list.0": { x: 2 } },
    });
    barks.add(stain);
    expect(look(all)).toMatchObject({ barks: { "it.list.0": true } });
    barks.add(far);
  });

  test("the order of a list, a map and a set, but not where it says nothing", () => {
    const one = {
      m: new Map([
        ["b", 1],
        ["a", 2],
      ]),
      s: new Set([2, 1]),
    };
    const two = {
      s: new Set([1, 2]),
      m: new Map([
        ["a", 2],
        ["b", 1],
      ]),
    };
    expect(look(one)).toEqual({
      m: [
        ["b", 1],
        ["a", 2],
      ],
      s: [2, 1],
    });
    expect(look(one)).not.toEqual(look(two));
    const unordered = () => new Set(["m", "s"]);
    expect(look(one, { unordered })).toEqual({ m: { a: 2, b: 1 }, s: { 1: true, 2: true } });
    expect(JSON.stringify(look(one, { unordered }))).toBe(JSON.stringify(look(two, { unordered })));
  });

  test("and what it cannot look into stops it", () => {
    function* work() {
      yield 1;
    }
    for (const v of [new Date(0), work(), Promise.resolve(), new WeakRef({})]) {
      expect(() => look({ v })).toThrow(/cannot look into \[object \w+\]\. Handle it/);
      expect(look({ v }, { without: () => new Set(["v"]) })).toEqual({});
    }
  });

  // Nothing outside of a class can see those. TypeScript's `private` is no problem.
  test("no class of the game has fields that begin with #", () => {
    const game = join(import.meta.dirname, "..");
    const packages = join(game, "../../../packages");
    const files = [game, packages].flatMap((root) =>
      readdirSync(root, { recursive: true, encoding: "utf8" })
        .filter((f) => /\.tsx?$/.test(f) && !/node_modules|\.test\./.test(f))
        .map((f) => join(root, f)),
    );
    expect(files.length).toBeGreaterThan(500);
    expect(files.filter((f) => /\bthis\.#[a-zA-Z_]/.test(readFileSync(f, "utf8")))).toEqual([]);
  });
});

describe("what moved in the code", () => {
  const seen = (o: object, moved: Record<string, string>) => {
    const snap = new Snap(BARE);
    const found = snap.before(o, moved);
    const out = snap.whole(o, "town");
    snap.ends();
    return { found, out };
  };

  test("looks as it did before, and so does everything that knows it", () => {
    const old = () => {
      const races = { wait: 1, by: [{ n: 2 }] };
      return { board: { of: races }, races, zoo: races.by[0] };
    };
    const { races, ...rest } = old();
    const now = { ...rest, all: { races } };
    expect(look(now)).not.toEqual(look(old()));
    const { found, out } = seen(now, { "all.races": "races" });
    expect(found).toEqual(["all.races"]);
    expect(out).toEqual(seen(old(), {}).out);
    // And a real change in it is still one.
    races.wait = 2;
    expect(seen(now, { "all.races": "races" }).out).not.toEqual(out);
  });

  test("goes deeper, out of a map or a list, and two can change places", () => {
    const now = { parts: new Map([["sea", { size: 3 }]]), list: [{ a: 1 }, { b: 2 }], x: 1, y: 2 };
    const { out } = seen(now, { "parts.sea": "old.sea", "list.1": "b", x: "y", y: "x" });
    expect(out).toEqual({ list: [{ a: 1 }], old: { sea: { size: 3 } }, b: { b: 2 }, x: 2, y: 1 });
  });

  test("never hides something else", () => {
    const both = { all: { races: 1 }, races: 2 };
    expect(() => seen(both, { "all.races": "races" })).toThrow(
      "MOVED puts all.races at races, but races is taken by something else",
    );
    expect(() => seen(both, { "all.races": "old", races: "old" })).toThrow("MOVED names old twice");
    // The caller hears that a rule found nothing.
    expect(seen({ a: 1 }, { "gone.long": "b" })).toEqual({ found: [], out: { a: 1 } });
  });

  test("only goes into a thing with fields that is written out there", () => {
    const into = (
      old: unknown,
      shape: Partial<Shape> = {},
      names?: ReadonlyMap<object, string>,
    ) => {
      const snap = new Snap({ ...BARE, ...shape }, names);
      snap.before({ all: { races: 1 }, old }, { "all.races": "old.races" });
      return snap.whole({}, "it");
    };
    // Not over a value, and not into something that is made of entries: that would lose what goes there.
    const map = new Map([["races", 3]]);
    for (const old of [
      2,
      0,
      "",
      false,
      null,
      () => 1,
      [5],
      [],
      map,
      new Set(),
      new Float32Array(2),
    ]) {
      expect(() => into(old), String(old)).toThrow(
        "MOVED puts all.races at old.races, but old is taken by something else",
      );
    }
    // Nor into something that is left out, or that has only its name there.
    const old = { n: 1 };
    const taken = /but old is taken/;
    expect(() => into(old, { without: () => new Set(["old"]) })).toThrow(taken);
    expect(() => into(old, { named: (o) => (o === old ? "road 4" : undefined) })).toThrow(taken);
    expect(() => into(old, {}, new Map([[old, "car 1"]]))).toThrow(taken);
    // And not over what the door works out.
    const also = (o: object) => (o === old ? { races: 9 } : undefined);
    expect(() => into(old, { also })).toThrow(/but races is taken/);
    expect(() => into(old)).not.toThrow();
    const { out } = seen({ all: { races: 1 }, old: { n: 1 } }, { "all.races": "old.races" });
    expect(out).toEqual({ old: { n: 1, races: 1 } });
  });
});

test("a long row of numbers is one number, that changes with every one of them", () => {
  const row = (n: number, last = 0) => [...Array(n).fill(1.5), last];
  const { a, b, c, d } = look({
    a: row(80),
    b: row(80, 1),
    c: new Float64Array(row(80)),
    d: row(60),
  });
  expect(a).toMatch(/^#81 numbers \w+$/);
  expect(b).toMatch(/^#81 numbers \w+$/);
  expect(a).not.toBe(b);
  expect(c).toBe(a);
  expect(d).toHaveLength(61);
  // Names stay readable, however many.
  expect(look({ all: Array(80).fill("road") }).all).toHaveLength(80);
  const known = (last: boolean) =>
    new Map(row(80).map((_, k): [number, boolean] => [k, k < 80 || last]));
  const unordered = () => new Set(["m"]);
  const [m, n] = [true, false].map((l) => look({ m: known(l) }, { unordered }).m);
  expect(m).toMatch(/^#81 numbers/);
  expect(m).not.toBe(n);
  expect(short("ab")).not.toBe(short("ba"));
});
