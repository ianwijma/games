import { describe, expect, test, vi } from "vitest";
import { codeOf } from "../map/code";
import { Assembly, generate, makeCity } from "../map/generate";
import { MAKER } from "../map/link";
import { PRESETS } from "../map/presets";
import { type Harbours, harboursOf, withQuays } from "../map/quays";
import { defaults, type Settings, ZONES } from "../map/settings";
import { FIELD_EDGE } from "../map/towngate";
import type { City, Island, Step } from "../map/types";
import { LevelError, type Trouble } from "./error";
import { type Level, levelFile, openLevel, packLevel, START } from "./level";
import { mapPart } from "./mapparts";
import { LIST_NAMES, NAMES, type Names, renumber } from "./names";
import { fromBytes, KINDS, type Kind, type Numbers, strideOf, toBytes } from "./numbers";
import { partsOf } from "./steps";
import { testCity } from "./testcity";
import { flatten, Restorer } from "./tree";

// Whole cities take a while on a slow machine, such as the one that runs the checks.
vi.setConfig({ testTimeout: 30_000 });

/** Where two things differ, or null. Quicker than `toEqual` on millions of numbers. */
function difference(a: unknown, b: unknown, at = "city"): string | null {
  if (Object.is(a, b)) return null;
  if (typeof a !== "object" || typeof b !== "object" || !a || !b) return at;
  if (a.constructor !== b.constructor) return at;
  if (ArrayBuffer.isView(a)) {
    const [one, two] = [a as Numbers, b as Numbers];
    const same = one.length === two.length && one.every((n, i) => Object.is(n, two[i]));
    return same ? null : at;
  }
  const [one, two] = [a, b] as Record<string, unknown>[] as [Record<string, unknown>, typeof a];
  const keys = Object.keys(one);
  if (keys.length !== Object.keys(two).length) return at;
  for (const key of keys) {
    const found = difference(one[key], (two as typeof one)[key], `${at}.${key}`);
    if (found) return found;
  }
  return null;
}

const settingsOf = (preset: string): Settings => {
  const found = PRESETS.find((p) => p.name === preset);
  if (!found) throw new Error(`No preset ${preset}`);
  return { ...defaults(), ...found.settings };
};

/** What is wrong with a file, or the level when nothing is. */
async function trouble(bytes: Uint8Array, names?: Names): Promise<Trouble | Level> {
  try {
    return await openLevel(bytes, { names });
  } catch (error) {
    if (error instanceof LevelError) return error.trouble;
    throw error;
  }
}

/** The default city: five islands, with every kind of transit. */
const dusk = makeCity(settingsOf("Dusk City"));

describe("a level file", () => {
  test.each([
    // About 160 kB of each is the nature island and 320 kB the rich one, with thousands of trees and hedges.
    ["Dusk City", 3_100_000],
    ["Tower jungle", 1_100_000],
    ["Three river banks", 1_750_000],
    ["Old town", 1_050_000],
  ])("%s comes back exactly as it was", async (preset, most) => {
    const settings = settingsOf(preset);
    const city = preset === "Dusk City" ? dusk : makeCity(settings);
    const bytes = await packLevel(city, { name: preset, settings });
    expect(bytes.length).toBeLessThan(most);
    const level = await openLevel(bytes);
    expect(difference(city, level.city)).toBeNull();
    expect(codeOf(level.city)).toBe(city.code);
    const { name, code, maker } = level;
    expect({ name, code, maker }).toEqual({ name: preset, code: city.code, maker: MAKER });
    expect(level.settings).toEqual(settings);
  });

  test("it goes to another thread in the same parts as the map maker hands out", async () => {
    const level = await openLevel(await packLevel(dusk, { name: "x", settings: {} }));
    const inOrder = (steps: Iterable<Step>) =>
      [...steps].sort((a, b) => a.type.localeCompare(b.type));
    const [made, opened] = [generate(settingsOf("Dusk City")), partsOf(level.city)].map(inOrder);
    expect(difference(made, opened)).toBeNull();
    const parts = new Assembly();
    const city = [...partsOf(level.city)].reduce<City | null>((_, s) => parts.add(s), null);
    expect(difference(level.city, city)).toBeNull();
  });

  test("its harbours are those of the map that was made", async () => {
    const level = await openLevel(await packLevel(dusk, { name: "x", settings: {} }));
    const [made, opened] = [withQuays(dusk), withQuays(level.city)];
    expect(difference(made, opened)).toBeNull();
    const all = (city: City) => {
      const { added, ...rest } = harboursOf(city) as Harbours;
      // As a list: a `Map` has no keys that `difference` sees.
      return { ...rest, added: [...added] };
    };
    expect(all(made).quays.length).toBeGreaterThan(0);
    expect(all(made).added.length).toBeGreaterThan(0);
    expect(difference(all(made), all(opened))).toBeNull();
  });

  test("only the settings of the map decide which one it is", () => {
    const settings = settingsOf("Dusk City");
    const ofMap = mapPart(settings);
    const others = Object.entries(settings).filter(([name]) => !(name in ofMap));
    expect(others.length).toBeGreaterThan(5);
    const changed = others.map(([name, v]) => [
      name,
      typeof v === "number" ? v + 1 : typeof v === "boolean" ? !v : `not ${v}`,
    ]);
    const city = makeCity({ ...ofMap, ...Object.fromEntries(changed) });
    expect(difference(dusk, city)).toBeNull();
  });

  test("those maps have several islands and every kind of transit", () => {
    expect(dusk.islands.length).toBeGreaterThan(2);
    const systems = new Set(dusk.islands.flatMap((i) => i.transit.lines.map((l) => l.system)));
    expect(systems.size).toBeGreaterThan(2);
  });

  test("settings that are gone are left out, new ones get their default", async () => {
    const settings = { "island-count": 5, "flying-cars": true };
    const level = await openLevel(await packLevel(testCity(), { name: "Old", settings }));
    expect(level.settings["island-count"]).toBe(5);
    expect(level.settings).not.toHaveProperty("flying-cars");
    expect(level.settings["highway-width"]).toBe(defaults()["highway-width"]);
  });

  test("a map that something changed cannot be saved", async () => {
    const city = testCity();
    (city.islands[0] as Island).spots[0] = 99;
    await expect(packLevel(city, { name: "Changed", settings: {} })).rejects.toThrow(LevelError);
  });

  test("a town in the middle of a land cannot be saved, and says so", async () => {
    const city = testCity();
    const island = city.islands[0] as Island;
    island.gates = [{ kind: "road", x: 0, y: 900, road: 1 }];
    const about = { name: "Inland", settings: {} };
    await expect(packLevel(city, about)).rejects.toThrow("A town in the middle of a land");
    // Without that the edge alone is enough to stop it: no file has a name for that number.
    delete island.gates;
    island.shoreKind.fill(FIELD_EDGE);
    await expect(packLevel(city, about)).rejects.toThrow(LevelError);
  });

  test.each([
    ["a list with keys", new Map()],
    ["something of a class", new (class Tree {})()],
    ["something with a part that is not its own", Object.create({ __proto__: null, wide: 8 })],
    ["bytes that say no kind", new DataView(new ArrayBuffer(4))],
  ])("%s stops the saving, instead of getting lost", async (_, extra) => {
    const city = { ...testCity(), extra };
    await expect(packLevel(city, { name: "Extra", settings: {} })).rejects.toThrow(TypeError);
  });

  test("it does not matter which window or worker made the map (issue 558)", () => {
    // As it is there: with an `Object` of its own. The test of the page has a map that really comes from somewhere else.
    const other = Object.create(null, Object.getOwnPropertyDescriptors(Object.prototype));
    const theirs = Object.assign(Object.create(other), { wide: 8 });
    expect(theirs).not.toBeInstanceOf(Object);
    // A list is what it is, whatever it is called.
    const list = Uint32Array.of(1065353216);
    Object.defineProperty(list, Symbol.toStringTag, { value: "Float32Array" });
    const columns: Uint8Array<ArrayBuffer>[] = [];
    expect(flatten({ theirs, list }, columns)).toEqual({
      theirs: { wide: 8 },
      list: { "@": "u32", long: 1, by: 1 },
    });
  });

  test("a new field in a city is saved without a change here", async () => {
    const city = { ...testCity(), extra: { list: Uint16Array.of(7, 65535, 0), odd: -0 } };
    const level = await openLevel(await packLevel(city, { name: "Extra", settings: {} }));
    expect(level.city).toEqual(city);
  });

  test("its file gets the name of the level", () => {
    expect(levelFile("Dusk City")).toBe("Dusk City.codmap");
    expect(levelFile("a/b: c?")).toBe("a-b- c-.codmap");
    expect(levelFile("..")).toBe("level.codmap");
  });
});

describe("numbers as bytes", () => {
  test.each(Object.keys(KINDS) as Kind[])("%s comes back the same, in rows of any size", (kind) => {
    const bits = Uint8Array.from({ length: 2520 }, (_, i) => Math.imul(i + 1, 0x9e3779b1) >>> 23);
    const list = new KINDS[kind](bits.buffer);
    for (let by = 1; by <= 9; by++) {
      const some = list.slice(0, list.length - (list.length % by));
      const back = fromBytes(kind, some.length, by, toBytes(some, by));
      // The bits, because a number that is no number is not equal to itself.
      expect(new Uint8Array(back.buffer)).toEqual(new Uint8Array(some.buffer));
    }
  });

  test("it finds out by itself how many numbers belong together", () => {
    const rows = Float32Array.from({ length: 900 }, (_, i) =>
      i % 3 === 0 ? 1000 + i : i % 3 === 1 ? -5 - i / 1000 : 0.25,
    );
    expect(strideOf(rows)).toBe(3);
  });
});

/** The same lists in another order, with something new at the start. */
const other = Object.fromEntries(
  LIST_NAMES.map((list) => [list, ["new 1", "new 2", "new 3", ...[...NAMES[list]].reverse()]]),
) as unknown as Names;

describe("names", () => {
  test("no list has the same name twice", () => {
    for (const list of LIST_NAMES) {
      const names = NAMES[list].filter((name) => name !== "");
      expect(new Set(names).size, list).toBe(names.length);
    }
  });

  test("when the lists have another order, every number still means the same", async () => {
    const was = testCity();
    const bytes = await packLevel(was, { name: "Old", settings: {} });
    const { city, code } = await openLevel(bytes, { names: other });
    // Still the same map, so still the same code.
    expect([code, city.code]).toEqual([was.code, was.code]);
    const [a, b] = [was.islands[0], city.islands[0]] as [Island, Island];
    const names = (list: keyof Names, before: ArrayLike<number>, after: ArrayLike<number>) => {
      expect(after).not.toEqual(before);
      expect(
        Array.from(after, (n) => other[list][n]),
        list,
      ).toEqual(Array.from(before, (n) => NAMES[list][n]));
    };
    names("design", a.buildingKind, b.buildingKind);
    names("spot", a.spotKind, b.spotKind);
    names("path", a.paths.kind, b.paths.kind);
    names("park", a.lotPark, b.lotPark);
    names("shore", a.shoreKind, b.shoreKind);
    for (const [before, after] of [
      [a.blocks.kind, b.blocks.kind],
      [a.lots.kind, b.lots.kind],
      [a.buildingZone, b.buildingZone],
      [a.districts.map((d) => d.zone), b.districts.map((d) => d.zone)],
      [a.transit.stops.map((s) => s.zone), b.transit.stops.map((s) => s.zone)],
      [[was.islands[1]?.theme ?? -1], [city.islands[1]?.theme ?? -1]],
    ] as [ArrayLike<number>, ArrayLike<number>][]) {
      names("zone", before, after);
    }
    for (const [before, after] of [
      [a.blocks.tag, b.blocks.tag],
      [a.lots.tag, b.lots.tag],
      [a.roads.edges.filter((_, i) => i % 3 === 2), b.roads.edges.filter((_, i) => i % 3 === 2)],
      [a.waters.map((w) => w.road), b.waters.map((w) => w.road)],
      [a.crossings.map((c) => c.road), b.crossings.map((c) => c.road)],
      [was.bridges.map((c) => c.road), city.bridges.map((c) => c.road)],
    ] as [ArrayLike<number>, ArrayLike<number>][]) {
      names("road", before, after);
    }
    names("theme", [a.districts[0]?.theme ?? -1], [b.districts[0]?.theme ?? -1]);
    // None stays none, and what is no name stays as it was.
    expect([b.theme, b.districts[1]?.theme]).toEqual([-1, -1]);
    expect(b.paths.tag).toEqual(a.paths.tag);
    expect(b.roads.edges.filter((_, i) => i % 3 < 2)).toEqual(Uint32Array.of(0, 1, 1, 2));
    names(
      "sport",
      [a.fields[6] as number, 0],
      [b.fields[6] as number, other.sport.indexOf("football")],
    );
    (["metroLook", "expressLook", "tramLook"] as const).forEach((list, i) => {
      names(list, [a.transit.stations[i]?.look ?? 0], [b.transit.stations[i]?.look ?? 0]);
    });
    // One number per name: they move along, and what is new gets 0.
    expect(city.widths).toEqual([0, 0, 0, 11, 16, 22, 26, 0]);
    expect(city.thingCounts[other.thing.indexOf("street-lamps")]).toBe(1200);
    expect(city.thingCounts).toHaveLength(NAMES.thing.length + 3);
    // And nothing got lost on the way.
    expect(renumber(city, other, NAMES)).toEqual(was);
  });

  test.each([
    { generator: 3, release: null },
    { generator: 19, release: "0.9.0-pr-7" },
  ])("a level of another day stays the same file when it is saved again: %o", async (maker) => {
    const then = renumber(testCity(), NAMES, other);
    const city = renumber({ ...then, code: codeOf(then) }, other, NAMES);
    const about = { name: "Old", settings: {}, maker, names: other };
    const bytes = await packLevel(city, about);
    const level = await openLevel(bytes);
    expect(level.city).toEqual(city);
    expect(level.maker).toEqual(maker);
    const again = await openLevel(await packLevel(level.city, level));
    expect(again).toEqual(level);
  });

  test("a name that is gone only matters when the level uses it", async () => {
    const bytes = await packLevel(testCity(), { name: "Old", settings: {} });
    const without = (list: keyof Names, name: string): Names => ({
      ...NAMES,
      [list]: NAMES[list].filter((n) => n !== name),
    });
    expect(await trouble(bytes, without("design", "bungalow"))).toBe("missing");
    expect(await trouble(bytes, without("spot", "tree"))).toBe("missing");
    expect(await trouble(bytes, without("zone", ZONES[0]))).toBe("missing");
    expect(await trouble(bytes, without("thing", "street-lamps"))).toBe("missing");
    await expect(openLevel(bytes, { names: without("design", "bungalow") })).rejects.toThrow(
      'uses the building "bungalow"',
    );
    const { city } = await openLevel(bytes, { names: without("design", "church") });
    expect(city.islands[0]?.buildingKind).toHaveLength(2);
    expect(await trouble(bytes, without("thing", "benches"))).toBeTypeOf("object");
  });

  test("so does a word this version does not know", async () => {
    const city = testCity();
    // It counts for the map code as one that is not there, just like in a version without it.
    city.bridges = city.bridges.map((b) => ({ ...b, kind: "rope" as "arch" }));
    const bytes = await packLevel({ ...city, code: codeOf(city) }, { name: "Rope", settings: {} });
    await expect(openLevel(bytes)).rejects.toThrow('uses the bridge "rope"');
  });
});

const encoder = new TextEncoder();
/** A level file around anything: a header, and the bytes after it. */
async function fileOf(header: string, after = new Uint8Array(0), long?: number) {
  const text = encoder.encode(header);
  const size = new Uint8Array(4);
  new DataView(size.buffer).setUint32(0, long ?? text.length, true);
  const stream = new Blob([size, text, after]).stream();
  const packed = await new Response(
    stream.pipeThrough(new CompressionStream("gzip")),
  ).arrayBuffer();
  return new Uint8Array([...encoder.encode("CODMAP"), 1, ...new Uint8Array(packed)]);
}

describe("a file that is not right", () => {
  const good = packLevel(testCity(), { name: "Small", settings: {} });

  test("something else is no level", async () => {
    for (const text of ["", "COD", "CODMAP", '{"kind":"crime-or-die-preset"}']) {
      expect(await trouble(encoder.encode(text)), text).toBe("other");
    }
    expect(await trouble(new Uint8Array(500))).toBe("other");
  });

  test("a level of a later version says so", async () => {
    const bytes = (await good).slice();
    bytes[START - 1] = 2;
    expect(await trouble(bytes)).toBe("newer");
    bytes[START - 1] = 0;
    expect(await trouble(bytes)).toBe("damaged");
  });

  test("a file that stops halfway is damaged, wherever it stops", async () => {
    const bytes = await good;
    for (let end = START; end < bytes.length; end += 37) {
      expect(await trouble(bytes.slice(0, end)), `${end}`).toBe("damaged");
    }
    expect(await trouble(bytes.slice(0, -1))).toBe("damaged");
  });

  test("a wrong byte never gives another map", async () => {
    const bytes = await good;
    const whole = await openLevel(bytes);
    let found = 0;
    for (let i = START; i < bytes.length; i += 11) {
      const wrong = bytes.slice();
      wrong[i] = (wrong[i] as number) ^ (1 << (i % 8));
      const result = await trouble(wrong);
      // Some bytes say nothing about the map, such as the date that the packer puts in front.
      if (result === "damaged") found++;
      else expect(difference(whole, result), `byte ${i}`).toBeNull();
    }
    expect(found).toBeGreaterThan(100);
  });

  test("more than it says it has gets no memory", async () => {
    const lists = [1e15, 2 ** 53, 4_000_000_000, -1, 1.5, "9", null].map((long) => ({
      "@": "f32",
      long,
      by: 1,
    }));
    const notes = [
      ...lists,
      { "@": "f32", long: 4, by: 0 },
      { "@": "f32", long: 4, by: 3 },
      { "@": "f32", long: 4, by: -1 },
      { "@": "constructor", long: 4, by: 1 },
      { "@": 5 },
    ];
    const read = (note: unknown) => new Restorer(new Uint8Array(16)).restore(note);
    expect(read({ "@": "f32", long: 4, by: 2 })).toEqual(new Float32Array(4));
    for (const note of notes) {
      expect(() => read(note), JSON.stringify(note)).toThrow(LevelError);
    }
    expect(await trouble(await fileOf("{}", undefined, 0xffffffff))).toBe("damaged");
  });

  test("a header that makes no sense is damaged", async () => {
    const city = { islands: 5 };
    const about = { name: "x", generator: 9, code: "AAAAAA", settings: {}, names: NAMES };
    for (const header of [
      "",
      "null",
      "[]",
      "{}",
      '{"name":',
      "[".repeat(200_000),
      JSON.stringify({ ...about, city }),
      JSON.stringify({ ...about, names: {}, city }),
      JSON.stringify({ ...about, names: { ...NAMES, spot: 5 }, city }),
      JSON.stringify({ ...about, settings: 5, city }),
      JSON.stringify({ ...about, city: null }),
      JSON.stringify(about),
    ]) {
      expect(await trouble(await fileOf(header)), header.slice(0, 40)).toBe("damaged");
    }
  });

  test("a small file that unpacks to something huge stops in time", async () => {
    const file = await fileOf("{}", new Uint8Array(4_000_000));
    expect(file.length).toBeLessThan(10_000);
    await expect(openLevel(file, { most: 1_000_000 })).rejects.toThrow("too big");
  });

  test("numbers that point at nothing are damaged, also when the map code is right", async () => {
    const changes: ((island: Island, city: City) => void)[] = [
      (i) => i.lotBuilding.fill(2),
      (i) => i.lotPaths.fill(4_000_000_000),
      (i) => i.blocks.start.fill(4_000_000_000, 1),
      (i) => i.blockDistrict.fill(9),
      (i) => i.streets.edges.fill(7),
      (i) => i.spotKind.fill(250),
      (i) => i.buildingKind.fill(250),
      (i) => i.fields.fill(99),
      (i) => i.transit.lines[0]?.stops.push(50),
      (_, city) => city.widths.pop(),
      (_, city) => {
        city.terrain.wide = 1e9;
      },
    ];
    /** The file somebody would make by hand, because `packLevel` does not write it. */
    const byHand = async (city: City) => {
      const columns: Uint8Array<ArrayBuffer>[] = [];
      const about = { name: "x", generator: 9, code: city.code, settings: {}, names: NAMES };
      const header = JSON.stringify({ ...about, city: flatten(city, columns) });
      return fileOf(header, Uint8Array.from(columns.flatMap((c) => [...c])));
    };
    expect(await trouble(await byHand(testCity()))).toBeTypeOf("object");
    for (const change of changes) {
      const changed = testCity();
      change(changed.islands[0] as Island, changed);
      const city = { ...changed, code: codeOf(changed) };
      expect(await trouble(await byHand(city)), String(change)).toBe("damaged");
      await expect(packLevel(city, { name: "x", settings: {} })).rejects.toThrow(LevelError);
    }
  });
});
