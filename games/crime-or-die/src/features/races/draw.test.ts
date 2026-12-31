/**
 * What is drawn of a boat race, box by box, and what both maps point out of it. On a sea of paper: nothing is drawn, it only says what
 * would be. `draw.json` has every box, by the centimetre.
 */
import { describe, expect, test } from "vitest";
import type { Life } from "../../draw/life";
import { pinsIn } from "../../map/testpins";
import type { World } from "../../play/world";
import { RACES } from "./draw";
import { race as raceMark, start } from "./marks";
import { RING } from "./rules-course";
import { LAP } from "./testrace";
import type { RaceSight } from "./types";

const pinned = pinsIn(new URL("./draw.json", import.meta.url));
const [startMark, raceMarks] = [start.spots, raceMark.spots];

const SIGHT: RaceSight = {
  ...{ phase: "on", kind: "race", mine: true, by: "ann", time: 12, lap: 1, laps: 2, next: 0 },
  ...{ place: 2, of: 3, medals: [42.5, 47, 54.5], best: 0, foes: [4, 5], end: null },
};
const NUMBERS = new Map([
  [4, { x: 60, y: 1 }],
  [6, { x: 61, y: 2 }],
]);

interface Now {
  x?: number;
  y?: number;
  h?: number;
  race?: Partial<RaceSight> | null;
  /** The number of the mark they have to pass next. */
  next?: number | null;
  /** How they are in a boat: at the wheel, along with somebody, or not. */
  boat?: "car" | "rides" | null;
  course?: typeof LAP | null;
}
function worldOf({
  x = 0,
  y = 0,
  h = -1.1,
  race = null,
  next = null,
  boat = "car",
  course = LAP,
}: Now) {
  const own = { x, y, long: 6 };
  const seats = { car: null, rides: null, ...(boat && { [boat]: own }) };
  return {
    hero: { x, y, h, ...seats },
    town: { systems: { races: { course } }, numbered: (id: number) => NUMBERS.get(id) ?? null },
    race: race && { ...SIGHT, ...race },
    nextMark: next === null ? null : course?.marks[next],
  } as unknown as World;
}
/** Every call of the drawer, one on a line. */
function drawn(now: Now, { clock = 2.3, dark = 0.5 } = {}) {
  const said: string[] = [];
  const text = (v: unknown): string =>
    Array.isArray(v) ? v.map(text).join(",") : String(Math.round(Number(v) * 100) / 100);
  const says =
    (what: string) =>
    (...given: unknown[]) => {
      said.push([what, ...given.map(text)].join(" "));
      return solids;
    };
  const solids = { at: says("at"), box: says("box"), beam: says("beam") };
  const life = { solids, glow: says("glow"), dark } as unknown as Life;
  RACES.street?.({ life, world: worldOf(now), others: [], clock });
  return said;
}
/** Of a long row that all look alike: how many there are, every seventh, and the last three. */
const some = (all: readonly string[]) => [
  `${all.length} in all`,
  ...all.slice(0, -3).filter((_, k) => k % 7 === 0),
  ...all.slice(-3),
];
/** Only what stands where, and how often something is made there. */
const places = (all: readonly string[]) => all.filter((l) => /^(at|glow)/.test(l));

describe("the ring and the line", () => {
  test("lie on the water for who comes by", () => {
    pinned("the ring and the line", some(drawn({})));
  });
  test("move with the clock, and the light is brighter at night", () => {
    pinned("a moment later", some(drawn({}, { clock: 2.8, dark: 1 }).slice(45)));
  });
  test("are there up to 120 metres away, and not for who is on a bridge above it", () => {
    expect(drawn({ x: 119.9 }).length).toBeGreaterThan(90);
    expect(drawn({ x: 120 })).toEqual([]);
    expect(drawn({ h: 3 }).length).toBeGreaterThan(90);
    expect(drawn({ h: 3.01 })).toEqual([]);
    expect(drawn({ h: -3.01 })).toEqual([]);
    expect(drawn({ course: null })).toEqual([]);
  });
  test("have no ring once their own race began. For a race of somebody else it stays", () => {
    const only = drawn({}).slice(0, 45);
    expect(only.at(0)).toBe("at 0 0 1 0");
    for (const phase of ["counts", "on", "over"] as const) {
      expect(drawn({ race: { phase } }), phase).toEqual(only);
    }
    const all = drawn({});
    expect(drawn({ race: { phase: "asks" } })).toEqual(all);
    expect(drawn({ race: { phase: "asks", mine: false } })).toEqual(all);
    expect(all.length).toBeGreaterThan(only.length);
  });
});

describe("the next buoy", () => {
  const race = { next: 0 };
  test("has arrows round it and a light above, and one arrow lies before their bow", () => {
    pinned("the next buoy", drawn({ x: 170, y: 4, race, next: 0 }));
    pinned("another way round", drawn({ x: 200, y: 150, race, next: 1 }, { clock: 3.9, dark: 1 }));
  });
  test("is drawn from 120 metres on. The arrow is there from any distance, also for who sails along", () => {
    const far = drawn({ x: 79.9, y: 130, race, next: 0 });
    expect(places(far)).toHaveLength(1);
    const along = drawn({ x: 79.9, y: 130, race, next: 0, boat: "rides" });
    expect(along).toEqual(far);
    expect(places(drawn({ x: 100, y: 65, race, next: 0 })).length).toBeGreaterThan(5);
    expect(drawn({ x: 79.9, y: 130, race, next: 0, boat: null })).toEqual([]);
    expect(drawn({ x: 79.9, y: 130, race, next: null })).toEqual([]);
  });
  test("needs no arrow from close by: 26 metres from where they should pass", () => {
    const goal = { x: 200 + 9 * Math.SQRT1_2, y: -9 * Math.SQRT1_2 };
    const from = (metres: number) => drawn({ x: goal.x, y: goal.y + metres, race, next: 0 });
    // The arrow before the bow is one place more.
    expect(places(from(26.1)).length - places(from(25.9)).length).toBe(1);
  });
  test("the line at the end of a lap only has the arrow, straight to its middle", () => {
    pinned("back to the line", drawn({ x: 30, y: 130, race, next: 3 }).slice(-3));
    expect(places(drawn({ x: 0, y: 30, race, next: 3 }))).toHaveLength(2);
  });
});

describe("on both maps", () => {
  test("the place where races begin has a ring", () => {
    expect(startMark(worldOf({}))).toEqual([
      { x: 0, y: 0, colour: [120, 220, 255], kind: "ring", name: "Boat races" },
    ]);
    expect(startMark(worldOf({ course: null }))).toEqual([]);
  });
  test("somebody who asks for a race shows where, and who is in it sees nothing yet", () => {
    const asks = { phase: "asks", mine: false } as const;
    expect(raceMarks(worldOf({ race: asks }))).toEqual([
      { x: 0, y: 0, colour: [255, 224, 80], kind: "goal", name: "Boat race" },
    ]);
    expect(raceMarks(worldOf({ race: asks, course: null }))).toEqual([]);
    expect(raceMarks(worldOf({}))).toEqual([]);
    expect(raceMarks(worldOf({ race: { mine: false } }))).toEqual([]);
    expect(raceMarks(worldOf({ race: { phase: "over" }, next: 1 }))).toEqual([]);
  });
  test("while they race: the boats of the others that are there, and the next buoy on top", () => {
    const rival = { x: 60, y: 1, colour: [255, 122, 74], kind: "ship", name: "Rival" };
    const buoy = { x: 200, y: 200, colour: [255, 224, 80], kind: "goal", name: "Next buoy" };
    for (const phase of ["asks", "counts", "on"] as const) {
      expect(raceMarks(worldOf({ race: { phase }, next: 1 })), phase).toEqual([rival, buoy]);
    }
    expect(raceMarks(worldOf({ race: {}, next: null }))).toEqual([rival]);
  });
  test("the ring lies where a boat waits", () => {
    expect(RING).toBe(15);
  });
});
