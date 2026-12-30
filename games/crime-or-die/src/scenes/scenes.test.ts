/** The kit itself: a scene is the same twice, a difference has a name, and only the door knows the game. */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { describe, expect, test, vi } from "vitest";
import { ALL } from "./all";
import { compare, compareAll, type Field, fieldsOf, tell } from "./compare";
import { defaults, makeCity, PLAIN } from "./door";
import { EXAMPLE } from "./example";
import { INDOORS } from "./indoors";
import { cityOf, EMPTY, type Film, play, type Scene, twice } from "./kit";
import { LAW } from "./law";
import { type Plain, plain, short } from "./print";
import { ROAD } from "./road";
import { WATER } from "./water";

vi.setConfig({ testTimeout: 60_000 });

/** In the same city as the example, so whatever the one leaves behind the other would find. */
const WALK: Scene = {
  name: "example/walk",
  players: 1,
  world: { ...PLAIN, ...EMPTY },
  play(on) {
    on.wish(0, { toward: 0, push: 0.6 });
    on.run(1.5);
    on.sure("further down the road", on.me(0).hero.x > on.spot.x + 2);
  },
};

describe("a scene", () => {
  test("gives the same fingerprints again, also in another order", () => {
    expect(twice([EXAMPLE, WALK]).map(tell)).toEqual([
      expect.stringMatching(/^example\/crash: the same/),
      "example/walk: the same, 3 seconds",
    ]);
  });

  test("keeps what is in the town, who plays, and what every page hears and shows", () => {
    const { seconds, failed } = play(EXAMPLE);
    expect(failed).toBeUndefined();
    const last = seconds.at(-1) as Record<string, Record<string, Record<string, Plain[]>>>;
    expect(Object.keys(last)).toEqual(["city", "save", "town", "players", "hears", "sees"]);
    for (const what of ["cars", "traffic", "walkers"]) {
      expect(last.town?.[what]?.length, what).toBeGreaterThan(0);
      expect(last.sees?.p1?.[what]?.length, what).toBeGreaterThan(0);
    }
    expect(last.players?.p1?.actions).toContain("Get out");
    const events = seconds.flatMap((s) => {
      const { p0 } = s.hears as Record<string, { events: { k: string }[] }>;
      return p0?.events.map((e) => e.k) ?? [];
    });
    expect(events).toContain("gain");
  });

  test("in which something does not happen says so, and keeps what it has until then", () => {
    const film = play({
      ...WALK,
      play(on) {
        on.run(1);
        on.does(0, "Fly away");
      },
    });
    expect(film.failed).toMatch(/^After 2\.0 seconds this is not so: player 0 can do "Fly away"/);
    expect(film.seconds).toHaveLength(2);
  });

  test("goes on with what the first page hears after it loads again", () => {
    const { failed, seconds } = play({
      ...WALK,
      players: 2,
      play(on) {
        on.reload();
        on.run(1);
      },
    });
    expect(failed).toBeUndefined();
    for (const id of ["p0", "p1"]) {
      const all = seconds.map((s) => (s.hears as Record<string, { messages: number }>)[id]);
      expect(all[1]?.messages, id).toBeGreaterThan(5);
    }
  });
});

describe("a difference", () => {
  const film = (...seconds: Plain[]): Film => ({
    scene: "a/b",
    seconds: seconds.map((s) => ({ s })),
  });
  const all = (was: Plain, is: Plain): Field[] => [...fieldsOf(was, is)];

  test("has the first second and the first field, and says how many more there are", () => {
    const [was, is] = [
      film({ x: 1, y: [2, 3] }, { x: 1, y: [2, 3] }),
      film({ x: 1, y: [2, 3] }, { x: 1, y: [4, 5] }),
    ];
    const verdict = compare(was, is);
    const first = { field: "s.y.0", was: 2, is: 4 };
    expect(verdict).toEqual({ scene: "a/b", says: "differs", second: 2, first, more: 1 });
    expect(tell(verdict)).toBe(
      "a/b: DIFFERENT in second 2, at s.y.0\n  was 2\n  is  4\n  and 1 more fields in that second",
    );
    expect(compare(was, was)).toMatchObject({ says: "same", seconds: 2 });
  });

  test("is also something that is not there, another kind of thing, or a scene that takes longer", () => {
    expect(all({ a: 1 }, { a: 1, b: null })).toEqual([{ field: "b", was: undefined, is: null }]);
    expect(all({ a: [] }, { a: {} })).toHaveLength(1);
    expect(all([1, 2], [1])).toEqual([{ field: "1", was: 2, is: undefined }]);
    expect(compare(film(1), film(1, 1))).toMatchObject({ says: "differs", second: 2 });
  });

  test("a scene that the base cannot play is new, but only when its door is smaller", () => {
    const stopped = { scene: "a/b", seconds: [], failed: "tankOf is not a function" };
    const [here, more] = [["carOf"], ["carOf", "tankOf"]];
    const is = { door: more, films: [film(1)] };
    const says = (was: Parameters<typeof compareAll>[0]) => compareAll(was, is)[0];
    expect(says({ door: here, films: [stopped] })).toMatchObject({
      says: "new",
      lacks: ["tankOf"],
    });
    expect(says({ door: more, films: [] })).toMatchObject({ says: "new" });
    expect(says({ door: more, films: [stopped] })).toMatchObject({ says: "differs", second: 1 });
    expect(compareAll(is, { door: more, films: [stopped] })[0]).toMatchObject({ says: "broken" });
  });

  test("broken numbers are not all the same, and the ones close together are", () => {
    expect(plain([Number.NaN, Infinity, -Infinity, -0, 0.123456])).toEqual([
      ...["NaN", "Infinity", "-Infinity"],
      ...[0, 0.1235],
    ]);
    expect(JSON.stringify(plain({ a: undefined, b: new Map([[1, 2]]) }))).toBe('{"b":[[1,2]]}');
    expect(short("ab")).not.toBe(short("ba"));
  });
});

test("the hour, the weather, the traffic and the people change nothing about the map", () => {
  const moment = { traffic: 3, walkers: 5, "time-of-day": 2, "day-length": 9 };
  const sky = { weather: "rain", "weather-strength": 40 };
  const own = makeCity({ ...defaults(), ...PLAIN, ...moment, ...sky });
  expect(own.code).toBe(cityOf(PLAIN).code);
});

describe("the lists", () => {
  test("every scene has a name of its own, that begins with its list", () => {
    const names = ALL.map((s) => s.name);
    expect(new Set(names).size).toBe(names.length);
    for (const [list, all] of Object.entries({
      road: ROAD,
      water: WATER,
      law: LAW,
      indoors: INDOORS,
    })) {
      for (const { name } of all) expect(name.startsWith(`${list}/`), name).toBe(true);
    }
  });

  test("only the door imports the game", () => {
    const root = import.meta.dirname;
    const files = readdirSync(root, { recursive: true, encoding: "utf8" }).filter(
      (f) => /\.tsx?$/.test(f) && f !== "door.ts",
    );
    expect(files).toContain("kit.ts");
    for (const file of files) {
      const text = readFileSync(join(root, file), "utf8");
      for (const [, path = ""] of text.matchAll(/(?:from|import)\s*\(?\s*"(\.[^"]*)"/g)) {
        const to = relative(root, join(root, dirname(file), path));
        expect(to.startsWith(".."), `${file} imports ${path}: take it from the door`).toBe(false);
      }
    }
  });
});
