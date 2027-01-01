/** The walk through all that is alive: two things that are not the same never look the same, and what moved in the code does. */
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { digest, type Shape, Snap, short } from "./snap";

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

  test("a field with the name of something that is worked out stops it, unless it is left out by name", () => {
    class Page {
      constructor(readonly piers: unknown) {}
      get docks() {
        return 1;
      }
    }
    for (const also of [() => ({ piers: 2 }), () => ({ docks: 1, piers: undefined })]) {
      for (const field of [1, { floats: 1 }, undefined]) {
        expect(() => look(new Page(field), { also })).toThrow(
          "Page has a field piers, and the door works out something of that name for it.",
        );
      }
      const without = () => new Set(["piers"]);
      expect(() => look(new Page(1), { also, without })).not.toThrow();
    }
    // A method or a getter is no field.
    expect(look(new Page(1), { also: () => ({ docks: 3 }) })).toEqual({ piers: 1, docks: 3 });
    // And what moved away is seen where it moved to.
    const now = { piers: { floats: 1 } };
    const snap = new Snap({ ...BARE, also: (o) => (o === now ? { piers: 2 } : undefined) });
    snap.before(now, { piers: "jetties" });
    expect(snap.whole(now, "it")).toEqual({ piers: 2, jetties: { floats: 1 } });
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

  describe("only goes to a place that is free in every sense", () => {
    /** What can be at `old` already: in the thing itself, or because the door or another rule puts it there. */
    interface Kind {
      own?: object;
      shape?: (root: object) => Partial<Shape>;
      rule?: Record<string, string>;
    }
    const field = (old: unknown): Kind => ({ own: { old } });
    const computed = (old: unknown): Kind => ({
      shape: (root) => ({ also: (o) => (o === root ? { old } : undefined) }),
    });
    const without = { without: () => new Set(["old"]) };
    const taken: Record<string, Kind> = {
      ...{ "a number": field(2), zero: field(0), "a text": field("a"), "no text": field("") },
      ...{ false: field(false), null: field(null), undefined: field(undefined) },
      ...{ "a function": field(() => 1), "a list": field([5]), "an empty list": field([]) },
      ...{ "a map": field(new Map([["races", 3]])), "a set": field(new Set()) },
      ...{ bytes: field(new Float32Array(2)), "a weak map": field(new WeakMap()) },
      ...{ "a thing": field({ n: 1 }), "an empty thing": field({}), "a class": field(new Date(0)) },
      ...{ "a computed number": computed(9), "a computed thing": computed({ n: 1 }) },
      "a computed thing that is not there now": computed(undefined),
      "something that moved there": { own: { x: 1 }, rule: { x: "old" } },
      "something that moved into it": { own: { x: 1 }, rule: { x: "old.x" } },
      "something that is left out": { own: { old: { n: 1 } }, shape: () => without },
      "a name that is left out": { shape: () => without },
    };
    const places = ["old", "old.races", "old.deep.races"];
    const moves = ({ own = {}, shape, rule = {} }: Kind, to: string) => {
      const root = { ...own, all: { races: 1 } };
      const snap = new Snap({ ...BARE, ...shape?.(root) });
      snap.before(root, { ...rule, "all.races": to });
      return snap.whole(root, "it");
    };

    test.each(Object.entries(taken))("not when there is %s", (_, kind) => {
      for (const to of places) {
        const says = `MOVED puts all.races at ${to}, but old is taken by something else`;
        // The rule that is second to come is the one that finds it taken.
        const other = kind.rule ? /but old is taken by something else/ : says;
        if (to !== "old" || !kind.rule || !Object.values(kind.rule).includes(to)) {
          expect(() => moves(kind, to), to).toThrow(other);
        } else expect(() => moves(kind, to), to).toThrow("MOVED names old twice");
      }
    });

    test("but when there is nothing, or a method or a getter with that name", () => {
      const shown = [{ old: 1 }, { old: { races: 1 } }, { old: { deep: { races: 1 } } }];
      places.forEach((to, k) => {
        expect(moves({}, to)).toEqual(shown[k]);
      });
      // What moves out leaves a thin method behind.
      class Thin {
        all = { races: 1 };
        old() {}
        get older() {
          return this.all;
        }
      }
      expect(seen(new Thin(), { "all.races": "old" }).out).toEqual({ old: 1 });
      expect(seen(new Thin(), { "all.races": "older" }).out).toEqual({ older: 1 });
    });
  });

  describe("goes back into a thing that is still there, with a ! behind its name", () => {
    const parted = () => ({ all: { oil: { lit: 1 } }, spills: { drips: 2 } });
    const into = { "all.oil": "spills!.oil" };

    test("and looks as it did before, with whoever knows it", () => {
      const oil = { lit: 1 };
      const spills = { drips: 2 };
      const by = new WeakMap<object, number>([[oil, 7]]);
      const old = seen({ by, spills: { ...spills, oil }, who: oil }, {}).out;
      const now = { all: { oil }, by, spills, who: oil };
      const { found, out } = seen(now, into);
      expect(found).toEqual(["all.oil"]);
      expect(out).toEqual(old);
      expect(out).toEqual({
        ...{ by: { "town.spills.oil": 7 }, spills: { drips: 2, oil: { lit: 1 } } },
        who: "@town.spills.oil",
      });
      // A change in what moved is seen, and one in what stayed.
      oil.lit = 1 + 1e-9;
      expect(seen(now, into).out).not.toEqual(out);
      oil.lit = 1;
      spills.drips = 3;
      expect(seen(now, into).out).not.toEqual(out);
      // And nothing is changed in the thing itself.
      expect(spills).toEqual({ drips: 3 });
    });

    test("also deeper, more than one, and into what another rule put there", () => {
      const now = { a: { b: { c: 1 } }, x: 2, y: 3, z: { n: 4 } };
      expect(seen(now, { x: "a!.b!.x", y: "a!.new.y" }).out).toEqual({
        ...{ a: { b: { c: 1, x: 2 }, new: { y: 3 } }, z: { n: 4 } },
      });
      expect(seen(now, { z: "old", x: "old!.x", y: "old!.y" }).out).toEqual({
        ...{ a: { b: { c: 1 } }, old: { n: 4, x: 2, y: 3 } },
      });
      // Into what took the place of something that moved away itself.
      expect(seen(now, { a: "z", z: "a", x: "a!.x" }).out).toEqual({
        ...{ a: { n: 4, x: 2 }, y: 3, z: { b: { c: 1 } } },
      });
      // The door works out something else there.
      const snap = new Snap({ ...BARE, also: (o) => (o === now ? { more: 5 } : undefined) });
      snap.before(now, { x: "a!.x" });
      expect(snap.whole(now, "town")).toMatchObject({ a: { b: { c: 1 }, x: 2 }, more: 5 });
    });

    test("not when the name is taken in there, by whatever it is", () => {
      const says = "MOVED puts all.oil at spills!.oil, but oil is taken by something else";
      for (const oil of [{ lit: 1 }, {}, 0, null, undefined, [], () => 1]) {
        const now = { ...parted(), spills: { drips: 2, oil } };
        expect(() => seen(now, into)).toThrow(says);
      }
      const { all, spills } = parted();
      const look = (shape: Partial<Shape>, moved: Record<string, string> = into) => {
        const snap = new Snap({ ...BARE, ...shape });
        snap.before({ all, spills, x: 1 }, moved);
      };
      const only = <T>(v: T) => ({ of: (o: object) => (o === spills ? v : undefined) });
      expect(() => look({ also: only({ oil: 1 }).of })).toThrow(says);
      expect(() => look({ without: only(new Set(["oil"])).of })).toThrow(says);
      expect(() => look({}, { x: "spills!.oil.x", ...into })).toThrow(says);
      expect(() => look({}, { x: "spills!.oil", ...into })).toThrow(
        "MOVED names spills!.oil twice",
      );
      expect(() => look({})).not.toThrow();
    });

    test("not when there is no such thing, or the fingerprint does not write it out there", () => {
      const says = "MOVED puts all.oil at spills!.oil, but spills is no thing that is written out";
      const { all } = parted();
      expect(() => seen({ all }, into)).toThrow(says);
      for (const spills of [undefined, null, 0, "a", [1], [], new Map(), new Set(), () => 1]) {
        expect(() => seen({ all, spills }, into)).toThrow(says);
      }
      // It moved away itself. Also when another rule put something else at its place: what is hidden is no place to go to.
      expect(() => seen(parted(), { spills: "old", ...into })).toThrow(says);
      for (const put of [null, 0, "a", [1]]) {
        const moved = { spills: "old", put: "spills", ...into };
        expect(() => seen({ ...parted(), put }, moved)).toThrow(says);
      }
      expect(() => seen({ c: { n: 1 }, e: null }, { e: "c", c: "c!.c" })).toThrow(
        "MOVED puts c at c!.c, but c is no thing that is written out there",
      );
      const now = parted();
      const root = (v: object) => (o: object) => (o === now ? v : undefined) as never;
      const shapes: Partial<Shape>[] = [
        { without: root(new Set(["spills"])) },
        { also: root({ spills: { drips: 2 } }) },
        ...["a name", null].map((name) => ({
          named: (o: object) => (o === now.spills ? name : undefined),
        })),
      ];
      for (const shape of shapes) {
        expect(() => new Snap({ ...BARE, ...shape }).before(now, into)).toThrow(says);
      }
      // It is written out somewhere else: by its own name, or earlier.
      const names = new Map([[now.spills, "car 1"]]);
      expect(() => new Snap(BARE, names).before(now, into)).toThrow(says);
      const late = new Snap(BARE);
      late.whole(now.spills, "first");
      expect(() => late.before(now, into)).toThrow(says);
    });

    test("and never without a name in there, or the sign", () => {
      expect(() => seen(parted(), { "all.oil": "spills!" })).toThrow("it has no name in there");
      expect(() => seen(parted(), { "all.oil": "spills.oil" })).toThrow(
        "but spills is taken by something else",
      );
    });
  });
});

test("one number for a whole thing does not mind the order of its fields, at any depth, but that of a list", () => {
  const boat = { id: "a", start: 1, way: { x: 1, y: [{ p: 1, q: 2 }] }, loop: () => 1 };
  const moved = { way: { y: [{ q: 2, p: 1 }], x: 1 }, loop: () => 2, start: 1, id: "a" };
  expect(JSON.stringify(moved)).not.toBe(JSON.stringify(boat));
  expect(digest([moved, 2])).toBe(digest([boat, 2]));
  expect(digest([2, boat])).not.toBe(digest([boat, 2]));
  expect(digest({ ...boat, start: 1 + 1e-9 })).not.toBe(digest(boat));
  expect(digest({ ...boat, way: { x: 1, y: [{ p: 1, q: 3 }] } })).not.toBe(digest(boat));
  // JSON alone would write the same for these.
  expect(digest([Number.NaN])).not.toBe(digest([null]));
  expect(digest([-0])).not.toBe(digest([0]));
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
