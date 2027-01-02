/**
 * What both maps look like: every kind of mark, the way, the wind, the circle of the police, and the names on the big one. Drawn on
 * paper, and `maps.json` has every line of it. Which marks there are, and where, is in `designer/marks.test.tsx`.
 */
import { describe, expect, test } from "vitest";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import { BigMap, type Pin } from "./bigmap";
import { areaOn, arrowOn, drawMinimap, huntOn, type Mark, markOn, wayOn, windOn } from "./minimap";
import type { Squares } from "./squares";
import { Paper } from "./testpaper";

const pinned = pinsIn(new URL("./maps.json", import.meta.url));
const drawn = (does: (c: CanvasRenderingContext2D) => void): string[] => {
  const paper = new Paper();
  does(paper.pen);
  return paper.read();
};
/** Says where the squares of the city would be. */
const SQUARES = {
  paint: (c: CanvasRenderingContext2D, [wide, high]: number[], x: number, y: number, k: number) => {
    c.drawImage(null as never, x, y, wide as number, high as number);
    c.fillText(`${k} pixels for a metre`, 0, 0);
    return true;
  },
} as unknown as Squares;

/** All of them by name, so a new kind that has no picture here does not compile. */
const KINDS: Record<Mark["kind"], true> = {
  ...{ mate: true, hurt: true, ring: true, bank: true, chop: true, law: true, goal: true },
  ...{ shut: true, spikes: true, bag: true, haul: true, drop: true, hall: true, ship: true },
  ...{ den: true, talk: true, aim: true, sail: true },
};
const markAt = (kind: Mark["kind"], x: number, y: number) =>
  drawn((c) => markOn(c, 100, 80, x, y, { x: 0, y: 0, colour: [1, 2, 3], kind }));

describe("a mark", () => {
  test.each(Object.keys(KINDS) as Mark["kind"][])("%s", (kind) => {
    pinned(kind, markAt(kind, 50, 40));
  });
  /** Where the middle of a ring is, or of the shoulders of a friend. */
  const middle = (kind: "ring" | "mate", x: number, y: number) =>
    markAt(kind, x, y)
      .find((line) => line.startsWith("fill rgb(1 2 3)") || line.includes("O"))
      ?.match(/O([^,]+),([^,]+)/)
      ?.slice(1)
      .map(Number);
  test("off the map it stays at the edge, on the way there from the middle", () => {
    expect(middle("ring", 94, 40)).toEqual([94, 40]);
    expect(middle("ring", 95, 40)).toEqual([94, 40]);
    expect(middle("ring", 50 + 440, 40 + 220)).toEqual([94, 62]);
    expect(middle("ring", 50 - 440, 40 - 220)).toEqual([6, 18]);
    expect(middle("ring", 50, 75)).toEqual([50, 74]);
    expect(middle("ring", 50 + 100, 40 + 340)).toEqual([60, 74]);
  });
  test("a friend is bigger, so they stay further from the edge", () => {
    expect(middle("mate", 500, 40)).toEqual([89, 35.4]);
    expect(middle("mate", 50, 500)).toEqual([50, 64.4]);
  });
  test("a pin hangs lower at the top, where there is no room above its point", () => {
    const tops = [6, 10, 16, 17].map((y) => markAt("goal", 50, y)[1]?.match(/O[^,]+,([^,]+)/)?.[1]);
    // From the top of the map: always at least 7, and 9 above its point when that fits.
    expect(tops).toEqual(["7", "7", "7", "8"]);
  });
});

describe("what else is on them", () => {
  test("the circle where the police search, and one round a car that somebody wants", () => {
    pinned("hunt", [
      ...drawn((c) => huntOn(c, 10, 20, 30, 1)),
      ...drawn((c) => huntOn(c, 10, 20, 30, 1.5)),
    ]);
    pinned(
      "area",
      drawn((c) => areaOn(c, 10, 20, 30)),
    );
  });
  test("the way, from two spots on", () => {
    const to = (x: number, y: number) => [x * 2, y * 2] as const;
    expect(drawn((c) => wayOn(c, [1, 2, 3], to, 3))).toEqual([]);
    pinned(
      "way",
      drawn((c) => wayOn(c, [1, 2, 3, 4, 5, 4], to, 3)),
    );
  });
  test("the wind: nothing when it is calm, and a longer arrow when it is hard", () => {
    const blows = (x: number, y: number) => drawn((c) => windOn(c, [100, 80], [x, y]));
    expect(blows(0.29, 0)).toEqual([]);
    expect(blows(0.3, 0)).toHaveLength(3);
    pinned("wind", [...blows(3, 0), ...blows(0, -9)]);
    expect(blows(0, -20)).toEqual(blows(0, -9));
  });
  test("whoever plays", () => {
    pinned(
      "me",
      drawn((c) => arrowOn(c, 10, 20, 0.5, 1.5)),
    );
  });
});

const ME = { x: 1000, y: 500, dir: 0 };
test("the small map: the city, the search, the way, the marks, and whoever plays on top", () => {
  const marks: Mark[] = [
    { x: 1020, y: 510, colour: [1, 2, 3], kind: "ring" },
    { x: 990, y: 500, colour: [4, 5, 6], kind: "law" },
  ];
  const hunt = { x: 1010, y: 500, r: 50 };
  pinned("the small map", [
    ...drawn((c) =>
      drawMinimap(c, SQUARES, [100, 80], ME, 200, marks, [1000, 500, 1010, 520], hunt),
    ),
    "-- with nothing on it",
    ...drawn((c) => drawMinimap(c, SQUARES, [100, 80], ME, 50, [])),
  ]);
});

describe("the big map", () => {
  const label = (text: string, x: number, y: number, big: boolean) => ({ text, x, y, big });
  const system = (name: string) => ({ lines: [{ system: name }], stops: [{ system: name }] });
  /** Two islands without trams. The names of the first are in the wrong order. */
  const CITY = {
    islands: [
      {
        shore: [-1000, -500, 1000, -400, 900, 500],
        labels: [label("Mint Row", 0, 100, false), label("Hub Island", 0, -100, true)],
        transit: { lines: [], stops: [] },
        places: [],
      },
      {
        ...{ shore: [1200, 0, 3000, 100], transit: { lines: [], stops: [] }, places: [] },
        labels: [label("Vesper", 10, 105, false)],
      },
    ],
  } as unknown as City;
  const mapOf = (city = CITY) => {
    const map = new BigMap(city, SQUARES);
    drawn((c) => map.draw(c, [400, 200], 1, null, [], false));
    return map;
  };

  test("it has all land and 4% of sea round it, and the middle never leaves that", () => {
    const map = mapOf();
    expect(map.bounds).toEqual({ x0: -1160, y0: -660, x1: 3160, y1: 660 });
    // As wide as 4320 metres on a map that is twice as wide as high.
    expect(map.furthest).toBe(2160);
    Object.assign(map.camera, { x: -9999, y: 9999, height: 9999 });
    map.stay();
    expect(map.camera).toEqual({ x: -1160, y: 660, height: 2160 });
    Object.assign(map.camera, { x: 9999, y: -9999, height: 100 });
    map.stay();
    expect(map.camera).toEqual({ x: 3160, y: -660, height: 100 });
  });
  test("a high map shows all of it from top to bottom", () => {
    const map = new BigMap(CITY, SQUARES);
    drawn((c) => map.draw(c, [4400, 200], 1, null, [], false));
    expect(map.furthest).toBe(1320);
  });
  test("from the screen to the map and back", () => {
    const map = mapOf();
    Object.assign(map.camera, { x: 100, y: 50, height: 400 });
    expect(map.toMap(200, 100)).toEqual([100, 50]);
    expect(map.toMap(0, 200)).toEqual([-300, 250]);
    expect(map.toScreen(-300, 250)).toEqual([0, 200]);
  });
  test("a finger points at the closest pin, up to 24 pixels away. Of two the first one", () => {
    const map = mapOf();
    Object.assign(map.camera, { x: 0, y: 0, height: 200 });
    const pin = (name: string, x: number): Pin => ({
      x,
      y: 0,
      colour: [1, 2, 3],
      kind: "ring",
      name,
    });
    const pins = [pin("a", 0), pin("b", 30), pin("c", 60), pin("d", 60)];
    const at = (px: number, py = 100) => map.pinAt(200 + px, py, pins)?.name ?? null;
    expect([at(14), at(16), at(61), at(83), at(84), at(0, 123), at(0, 124)]).toEqual([
      ...["a", "b", "c", "c", null, "a", null],
    ]);
  });

  const PINS: Pin[] = [
    { x: 100, y: 50, colour: [1, 2, 3], kind: "ring", name: "A bank" },
    { x: 104, y: 50, colour: [4, 5, 6], kind: "ring", name: "Beside it" },
    { x: -100, y: 0, colour: [7, 8, 9], kind: "goal" },
    { x: 900, y: 0, colour: [7, 8, 9], kind: "ring", name: "Off the map" },
  ];
  const HUNT = { x: 10, y: 0, r: 20 };
  test("in its order: the city, circles, the way, pins with their names, the city's own names, and whoever plays", () => {
    const map = mapOf();
    Object.assign(map.camera, { x: 0, y: 0, height: 400 });
    let more = false;
    const lines = drawn((c) => {
      const [way, areas] = [[0, 0, 10, 20], [{ x: -50, y: 0, r: 90 }]];
      const me = { x: 0, y: 0, dir: 1 };
      more = map.draw(c, [400, 200], 2, me, PINS, true, way, [], HUNT, areas);
    });
    expect(more).toBe(true);
    pinned("the big map", lines);
  });
  /** Which names it writes. */
  const names = (
    height: number,
    more: Partial<{ x: number; y: number; me: boolean; pins: Pin[]; city: City }> = {},
  ) => {
    const { x = 0, y = 0, me = false, pins = [], city } = more;
    const map = mapOf(city);
    Object.assign(map.camera, { x, y, height });
    const own = me ? { x: 0, y: 105, dir: 0 } : null;
    return drawn((c) => map.draw(c, [400, 200], 1, own, pins, false))
      .filter((line) => line.startsWith("text rgb") || line.startsWith("text #f"))
      .map((line) => line.match(/“(.*)”/)?.[1]);
  };
  test("from close by the names of districts, and from far away that of the island", () => {
    // Only one of two names that lie over each other, the first in the list.
    expect(names(400)).toEqual(["Mint Row"]);
    expect(names(1599)).toEqual(["Mint Row"]);
    expect(names(1600)).toEqual(["Hub Island"]);
    // In a big city, with room for both. From more than 5200 metres a district is too small to name.
    const labels = [label("Hub Island", 0, -900, true), label("Mint Row", 0, 900, false)];
    const shore = [-9000, -9000, 9000, 9000];
    const big = { islands: [{ ...CITY.islands[0], shore, labels }] } as unknown as City;
    expect(names(5200, { city: big })).toEqual(["Hub Island", "Mint Row"]);
    expect(names(5201, { city: big })).toEqual(["Hub Island"]);
  });
  test("no name off the map, over another one, or over whoever plays", () => {
    expect(names(200, { y: 201 })).toEqual(["Vesper"]);
    expect(names(200, { y: 206 })).toEqual([]);
    expect(names(200, { y: 199 })).toEqual(["Mint Row"]);
    expect(names(400, { me: true })).toEqual([]);
    const own: Pin = { x: 0, y: 130, colour: [1, 2, 3], kind: "ring", name: "A pin" };
    expect(names(400, { pins: [own] })).toEqual(["A pin"]);
  });
  test("a pin off the map on any side has no name, and one on the edge does", () => {
    const pin = (x: number, y: number): Pin => ({
      ...{ x, y, colour: [1, 2, 3], kind: "ring", name: "x" },
    });
    // 400 metres from left to right, and 200 from top to bottom.
    const has = (x: number, y: number) => names(200, { y: 300, pins: [pin(x, y)] }).length;
    expect([has(-200, 300), has(200, 300), has(0, 200), has(0, 400)]).toEqual([1, 1, 1, 1]);
    expect([has(-201, 300), has(201, 300), has(0, 199), has(0, 401)]).toEqual([0, 0, 0, 0]);
  });
  /** What the map says and where, for somebody who plays there. 400 pixels wide and 200 high, and a metre is a pixel. */
  const saysTo = (me: { x: number; y: number }, pins: Pin[], camera = { x: 0, y: 300 }) => {
    const map = mapOf();
    Object.assign(map.camera, camera, { height: 200 });
    const lines = drawn((c) => map.draw(c, [400, 200], 1, { ...me, dir: 0 }, pins, false));
    const names = lines.flatMap((line) => {
      const [, text, at] = line.match(/^text rgb\(1 2 3\) “(.*)” (\S+)/) ?? [];
      return text === undefined ? [] : [`${text} ${at}`];
    });
    return { lines, names };
  };
  const mate = (name: string, x: number, y: number): Pin => ({
    ...{ x, y, colour: [1, 2, 3], kind: "mate", name, friend: name },
  });
  test("a friend off the map has their name at its edge, and how far away they are", () => {
    const me = { x: 0, y: 300 };
    // Two letters are 14 wide, so "Al, 13.2 km" is 77, and it stays 6 from the edge.
    expect(saysTo(me, [mate("Al", 13_200, 300)]).names).toEqual(["Al, 13.2 km 355.5,83"]);
    expect(saysTo(me, [mate("Al", -500, 300)]).names).toEqual(["Al, 500 m 37.5,83"]);
    // At the top there is no room above them.
    expect(saysTo(me, [mate("Al", 0, -700)]).names).toEqual(["Al, 1.0 km 200,33"]);
    expect(saysTo(me, [mate("Al", 0, 1300)]).names).toEqual(["Al, 1.0 km 200,172"]);
    // On the map it is only their name, as always.
    expect(saysTo(me, [mate("Al", 50, 320)]).names).toEqual(["Al 250,103"]);
  });
  test("four friends on one spot off the map all have a name there, each on a line of its own", () => {
    const pins = ["Al", "Bo", "Cy", "Di"].map((name) => mate(name, 13_200, 300));
    const { names } = saysTo({ x: 0, y: 300 }, pins);
    expect(names.map((line) => line.slice(0, 2))).toEqual(["Al", "Bo", "Cy", "Di"]);
    expect(names.map((line) => Number(line.split(",").at(-1)))).toEqual([83, 122, 57, 148]);
  });
  test("whoever plays on another land stands at the edge, and who is in the city does not", () => {
    const at = (x: number, y: number, camera?: { x: number; y: number }) =>
      saysTo({ x, y }, [], camera).lines.find((line) => line.startsWith("moves "));
    expect(at(13_200, 300, { x: 13_200, y: 300 })).toBe("moves 386,100");
    // From the city somebody drags the map away: then they are off it.
    expect(at(-900, 300)).toBe("moves -700,100");
  });
  test("the same for the names of the city", () => {
    const has = (x: number, y: number) => {
      const islands = [{ ...CITY.islands[0], labels: [label("x", x, y, false)] }];
      return names(200, { y: 300, city: { islands } as unknown as City }).length;
    };
    expect([has(-200, 300), has(200, 300), has(0, 200), has(0, 400)]).toEqual([1, 1, 1, 1]);
    expect([has(-201, 300), has(201, 300), has(0, 199), has(0, 401)]).toEqual([0, 0, 0, 0]);
  });
  test("two names stay 12 pixels apart, to all sides", () => {
    const pin = (name: string, x: number, y: number): Pin => ({
      ...{ x, y, colour: [1, 2, 3], kind: "ring", name },
    });
    // Two letters are 14 wide, and 14 high. With 6 on every side that is 26 from middle to middle.
    const both = (x: number, y: number) =>
      names(200, { y: 300, pins: [pin("ab", 0, 300), pin("cd", x, 300 + y)] }).length === 2;
    expect([both(26, 0), both(-26, 0), both(0, 26), both(0, -26)]).toEqual([
      ...[true, true, true, true],
    ]);
    expect([both(25, 0), both(-25, 0), both(0, 25), both(0, -25)]).toEqual([
      ...[false, false, false, false],
    ]);
  });
  test("round whoever plays there is no name either: 11 pixels to all sides", () => {
    const pin = (x: number, y: number): Pin => ({
      ...{ x, y, colour: [1, 2, 3], kind: "ring", name: "ab" },
    });
    // The name stands 17 pixels above its pin.
    const has = (x: number, y: number) => {
      const map = mapOf();
      Object.assign(map.camera, { x: 0, y: 0, height: 200 });
      const me = { x: 0, y: 0, dir: 0 };
      return drawn((c) => map.draw(c, [400, 200], 1, me, [pin(x, y + 17)], false)).some((line) =>
        line.includes("“ab”"),
      );
    };
    expect([has(24, 0), has(-24, 0), has(0, 24), has(0, -24)]).toEqual([true, true, true, true]);
    expect([has(23, 0), has(-23, 0), has(0, 23), has(0, -23)]).toEqual([
      ...[false, false, false, false],
    ]);
  });
  test("the name of an island is big and yellow", () => {
    const map = mapOf();
    Object.assign(map.camera, { x: 0, y: 0, height: 1600 });
    const lines = drawn((c) => map.draw(c, [400, 200], 1, null, [], false));
    expect(lines.slice(-2)).toEqual([
      "text 4 round rgb(18 12 28 / 0.9) “Hub Island” 200,87.5 800 19px system-ui center middle",
      "text #ffd76a “Hub Island” 200,87.5 800 19px system-ui center middle",
    ]);
  });
  test("it is never drawn outside of the city, and its squares are always soft", () => {
    const map = mapOf();
    Object.assign(map.camera, { x: 99_999, y: 0, height: 200 });
    const [, squares] = drawn((c) => {
      c.imageSmoothingEnabled = false;
      map.draw(c, [400, 200], 1, null, [], false);
    });
    expect(squares).toBe("picture 2960,-100,400,200 soft");
  });
  test("ferries and trams only with the lines on, and a trip always", () => {
    const tram = {
      ...{ system: "tram", name: "T1", layer: 0, stops: [], parts: new Float32Array() },
      path: new Float32Array([0, 0, 50, 0]),
    };
    const islands = [{ ...CITY.islands[0], labels: [], transit: { lines: [tram], stops: [] } }];
    const map = mapOf({ islands } as unknown as City);
    Object.assign(map, {
      ferries: [
        [
          [0, 10],
          [50, 10],
        ],
      ],
    });
    Object.assign(map.camera, { x: 0, y: 0, height: 200 });
    const walk = { kind: "walk", path: new Float32Array([0, 20, 50, 20]) } as never;
    const has = (lines: boolean, later: never[]) => {
      const all = drawn((c) => map.draw(c, [400, 200], 1, null, [], lines, [], later));
      return ["M200,110L250,110", "M200,100L250,100", "M200,120L250,120"].map((way) =>
        all.some((line) => line.startsWith("line") && line.includes(way)),
      );
    };
    expect(has(true, [])).toEqual([true, true, false]);
    expect(has(false, [])).toEqual([false, false, false]);
    expect(has(false, [walk])).toEqual([false, false, true]);
  });
  test("the lines of buses are not on it: they go nearly everywhere", () => {
    const islands = [{ ...CITY.islands[0], transit: system("bus") }];
    const map = new BigMap({ ...CITY, islands } as unknown as City, SQUARES);
    const own = map as unknown as { lines: { lines: unknown[]; stops: unknown[] }[] };
    expect(own.lines[0]).toMatchObject({ lines: [], stops: [] });
    const tram = [{ ...CITY.islands[0], transit: system("tram") }];
    const other = new BigMap({ ...CITY, islands: tram } as unknown as City, SQUARES);
    expect((other as unknown as typeof own).lines[0]).toMatchObject(system("tram"));
  });
});
