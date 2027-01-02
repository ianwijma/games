/**
 * What is drawn, and in which order, without a picture of it: see `testcard.ts` for what counts. For each world there are two pins.
 *
 * - `frames.json`: what the graphics card is told. Which program, how it blends, what it does with the depth, what the shader is
 *   told, and how many points or copies of what. Whoever paints two layers of the ground the other way round is red here.
 * - `boxes.json`: every box and every pool of light near the player that is made again for each picture, in the order in which they are
 *   drawn: people, cars, fire, and all that a drawer of `drawers.ts` draws. Whoever swaps two drawers is red here.
 *
 * Code that only moved gives the same, byte for byte. When a change is meant, store them again as `map/testpins.ts` says, and read
 * the difference: `PINS=write npx vitest run src/draw/frames.test.ts`. What is in the worlds is in `testworlds.ts`.
 */
import { afterAll, beforeAll, describe, expect, test, vi } from "vitest";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import type { City } from "../map/types";
import type { World } from "../play/world";
import { NAMED } from "./drawers";
import { Life } from "./life";
import { drawLoose } from "./loose";
import type { Other } from "./other";
import type { Drawer } from "./part";
import { PASSES } from "./passes";
import { drawBelow, drawPlay } from "./play";
import { SOLID_BYTES, TILTED_BYTES } from "./solids";
import { codeOf, listens, type Picture, Studio } from "./testview";
import { friend, quay, VIEWS, WORLDS } from "./testworlds";
import { GROUND } from "./viewground";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 180_000 });
const calls = pinsIn(new URL("./frames.json", import.meta.url));
const boxes = pinsIn(new URL("./boxes.json", import.meta.url));

const ALL = { ...VIEWS, ...WORLDS };
/** All of them are made in the same order, in one city: making that and handing it to the card takes longer than the rest. */
const made = new Map<string, Picture>();
/** And the names of the passes that drew something in it. */
const passed = new Map<string, Set<string>>();
let studio: Studio | null = null;
let city: City;
beforeAll(() => {
  // Trams, elevated trains and metro on every island.
  city = makeCity({ ...defaults(), "transit-mix": "tram-and-express-and-metro" });
  studio = new Studio(city);
  const { drew, stops } = listens(PASSES);
  for (const [name, make] of Object.entries(ALL)) {
    made.set(name, make(studio, city));
    passed.set(name, new Set(drew));
  }
  stops();
});
afterAll(() => {
  studio?.close();
  made.clear();
});
const picture = (name: string) => made.get(name) as Picture;

describe("a picture", () => {
  test.each(Object.keys(ALL))("%s: the card is told the same", (name) => {
    calls(name, picture(name).calls);
  });
  test.each(Object.keys(WORLDS))("%s: the same boxes in the same order", (name) => {
    boxes(name, picture(name).boxes);
  });

  test("never counts on what the one before it left behind", () => {
    // What a picture does not say itself is odd, old or nothing on this card.
    for (const [name, { calls: all }] of made) {
      expect(
        all.filter((l) => /\bodd\b|\bODD\b|\bold\b|=nothing;/.test(l)),
        name,
      ).toEqual([]);
    }
  });
});

describe("the order of a picture", () => {
  const ground = [
    ...["sea", "banks", "coasts", "lands", "bays", "piers", "hills", "blocks", "lots", "paths"],
    ...["marks", "fences", "courts", "roads", "trails", "torn", "wakes", "bridges"],
  ];
  test("is written out here too, so nobody changes it without a word", () => {
    expect(GROUND.map((p) => p.name)).toEqual(ground);
    expect(PASSES.map((p) => p.name)).toEqual([
      ...["clears", ...ground, "deepens", "finds"],
      ...["shadows", "leafShades", "rails", "smallThings", "houses", "boxes", "life", "leaves"],
      ...["words", "through"],
      ...["glows", "above", "shop", "carPark", "rain", "below", "ends"],
    ]);
  });
  test("any two neighbours of the ground are in one picture, or nobody sees that they change places", () => {
    const apart = ground.slice(1).flatMap((next, k) => {
      const own = ground[k] as string;
      return [...passed.values()].some((d) => d.has(own) && d.has(next)) ? [] : [[own, next]];
    });
    // There is no dirt road close to a broken pier, so of those only the list above says it. Three pairs are in one picture only, so
    // that world has to stay: `marks` and `fences` in `painted`, `roads` and `trails` in `map`, `torn` and `wakes` in `bridge`.
    // And no other land ever comes near the city, so there its place in the list makes no difference.
    expect(apart).toEqual([
      ["coasts", "lands"],
      ["lands", "bays"],
      ["trails", "torn"],
    ]);
  });
});

/** How many bytes there are in all of its layers by now. */
const sizeOf = ({ solids, inner, low, ghost, above, glows }: Life) =>
  [solids, inner, low, ghost, above].reduce((n, s) => n + s.out.size + s.tips.size, glows.size);

describe("what a drawer leaves to others", () => {
  /** Somebody in one of the worlds, and what is drawn of it now: on the street, or down in the metro. */
  const someoneIn = (world: "poles" | "metro" | "wheel" | "ship") => {
    const s = studio as Studio;
    WORLDS[world](s, city);
    const me = s.known;
    const drawn = (clock = s.now, others: readonly Other[] = []) => {
      const life = new Life(city.terrain);
      if (world === "metro") drawBelow(life, [], me, clock);
      else {
        const { camera, indoors, live } = s.view;
        const { x, y } = camera;
        const view = { x0: x - 40, y0: y - 25, x1: x + 40, y1: y + 25 };
        const looking = { life, clock, view, camera, indoors, level: () => 0 };
        // No time went by, so no drop moves.
        drawPlay({ ...looking, world: me, others, passed: 0, spray: live.spray });
      }
      return life;
    };
    return { me, drawn };
  };
  /** From here on they see this instead. */
  const sees = (me: World, name: keyof World, value: unknown) =>
    Object.defineProperty(me, name, { get: () => value });

  test("a car on fire is not a tree on fire", () => {
    const { me, drawn } = someoneIn("poles");
    const before = sizeOf(drawn());
    const { x, y } = me.hero;
    const fire = { x, y, h: 0, high: 2, size: 2, since: me.now, left: 9, water: 9, car: null };
    me.town.systems.fire.all.push({ ...fire, tree: null });
    expect(sizeOf(drawn())).toBe(before);
    me.town.systems.fire.all.push({ ...fire, tree: { x, y } as never });
    expect(sizeOf(drawn())).toBeGreaterThan(before);
  });

  test("in the metro there is nobody of an elevated station", () => {
    const { me, drawn } = someoneIn("metro");
    const before = sizeOf(drawn());
    const high = me.halls.map((hall) => Object.create(hall, { deep: { value: false } }));
    me.halls = [...me.halls, ...high];
    expect(sizeOf(drawn())).toBe(before);
  });

  /** Every box of people in a picture, as a few letters. */
  const looks = ({ solids, inner, low }: Life) =>
    [solids, inner, low]
      .flatMap(({ out, tips }) => [codeOf(out.done()), codeOf(tips.done())])
      .join();
  /** Makes one of them limp, and then somebody who is not in the picture. */
  const limp = (me: World, draws: () => Life, who: object, at: { x: number; y: number }) => {
    const { ragdolls } = me.town.systems;
    const before = looks(draws());
    ragdolls.flinch({}, at.x, at.y, me.hero.h, 1, 0, 5, 0);
    expect(looks(draws()), "somebody else").toBe(before);
    ragdolls.flinch(who, at.x, at.y, me.hero.h, 1, 0, 5, 0);
    expect(looks(draws()), "this one").not.toBe(before);
  };

  test("whoever is limp in a station is drawn like that, and nobody else there", () => {
    const { me, drawn } = someoneIn("metro");
    const near = me.hall?.people.filter(
      (p) => p.job !== "gone" && Math.hypot(p.a - me.hero.x, p.b - me.hero.y) < 50,
    );
    expect(near?.length).toBeGreaterThan(1);
    // The last one: then asking for the first, or for who plays, is another picture.
    const p = near?.at(-1);
    if (p) limp(me, () => drawn(), p, { x: p.a, y: p.b });
  });

  test("a friend on the street who is limp is drawn like that, and not the one beside them", () => {
    const { me, drawn } = someoneIn("poles");
    const { x, y } = me.hero;
    const two = [friend(1, x + 2, y), friend(2, x + 4, y)] as const;
    limp(me, () => drawn(undefined, two), two[1], two[1]);
  });

  test("an officer on a deeper floor is in the light of that floor", () => {
    const { me, drawn } = someoneIn("metro");
    const before = drawn();
    const [officer] = me.raiders;
    if (!officer) throw new Error("nobody came down");
    officer.low = me.hero.h - 4;
    const after = drawn();
    expect(after.low.out.size).toBeGreaterThan(before.low.out.size);
    expect(after.inner.out.size).toBeLessThan(before.inner.out.size);
  });

  test("officers only come down into a station that is deep", () => {
    const { me, drawn } = someoneIn("metro");
    const before = sizeOf(drawn());
    sees(me, "hall", Object.create(me.hall, { deep: { value: false } }));
    expect(sizeOf(drawn())).toBeLessThan(before);
  });

  test("nobody sees an officer further than sixty metres away", () => {
    const { me, drawn } = someoneIn("metro");
    const before = sizeOf(drawn());
    const [officer] = me.raiders;
    if (!officer) throw new Error("nobody came down");
    Object.assign(officer, { x: me.hero.x + 59, y: me.hero.y });
    expect(sizeOf(drawn())).toBe(before);
    officer.x = me.hero.x + 61;
    expect(sizeOf(drawn())).toBeLessThan(before);
  });

  test("who burns down in the metro is on fire there, however deep that is", () => {
    const { me, drawn } = someoneIn("metro");
    const before = drawn().glows.size;
    me.mess.ignite(me.hero, 5);
    expect(drawn().glows.size).toBeGreaterThan(before);
  });

  test("the arrow over a train under the ground goes up and down", () => {
    const { me, drawn } = someoneIn("metro");
    sees(me, "aboard", true);
    // They come after all others, so it is the end of the list.
    const arrow = (clock: number) => {
      const { out, tips } = drawn(clock).inner;
      return [out.done().slice(-SOLID_BYTES), tips.done().slice(-TILTED_BYTES)].join();
    };
    expect(arrow(1)).toBe(arrow(1));
    expect(arrow(1)).not.toBe(arrow(1.3));
  });

  test("who hits out of a car swings their arm", () => {
    const { me, drawn } = someoneIn("wheel");
    const arm = (t: number) => {
      me.fight.blow = { t, dir: 0.3, side: 1, landed: true };
      const { out, tips } = drawn().solids;
      return [codeOf(out.done()), codeOf(tips.done())].join();
    };
    expect(arm(0.01)).not.toBe(arm(0.1));
  });

  test("the containers that a ship lost do not come back when the job is over", () => {
    const { me } = someoneIn("ship");
    // Only the ship and the boats: the job has marks of its own on it, and those do go.
    const afloat = (ship: [car: number, gone: number] | null) => {
      Object.assign(me.job ?? {}, { ship });
      const life = new Life(city.terrain);
      drawLoose(life, [], me, me.now);
      return sizeOf(life);
    };
    const [car] = me.job?.ship ?? [];
    if (!car) throw new Error("no job on a ship");
    const whole = afloat([car, 0]);
    const less = afloat([car, 3]);
    expect(less).toBeLessThan(whole);
    expect(afloat(null)).toBe(less);
  });

  test("in a train under the ground there is nothing that lies on the street above it", () => {
    const { me, drawn } = someoneIn("metro");
    Object.defineProperty(me, "hall", { get: () => null });
    const before = sizeOf(drawn());
    me.town.systems.finds.drop("cash", me.hero, { much: 50 });
    expect(sizeOf(drawn())).toBe(before);
  });
});

describe("the order of the drawers", () => {
  test("is written out here too, so nobody changes it without a word", () => {
    expect(Object.keys(NAMED)).toEqual([
      ...["rooms", "kept", "wayOut", "fronts", "bites", "spray", "oil", "stumps", "rafts"],
      ...["mess", "dealers", "waterDoors", "job", "givers", "wanted", "hits", "races", "loose"],
      ...["treeFires", "jets", "trailers", "effects", "halls", "raiders", "finds", "pools"],
      ...["hoses", "till", "strips", "lasers", "chopper", "shells", "shots", "me", "others"],
    ]);
  });

  /** The lists for the card that a drawer can add to, and how much there is in each. */
  const listsOf = ({ solids, inner, low, ghost, above, glows }: Life) =>
    Object.entries({ solids, inner, low, ghost, above })
      .flatMap(([name, { out, tips }]) => [[name, out.size] as const, [`${name} tips`, tips.size]])
      .concat([["glows", glows.size]]) as [string, number][];
  /** For each drawer the pictures and lists that it adds something to, such as `den inner`. */
  const drawsIn = (way: keyof Drawer, worlds: Record<string, (s: Studio, c: City) => unknown>) => {
    const drew = new Map<string, Set<string>>();
    let world = "";
    const spies = Object.entries<Drawer>(NAMED).flatMap(([name, d]) => {
      const draw = d[way] as ((at: { life: Life }) => void) | undefined;
      if (!draw) return [];
      const own = new Set<string>();
      drew.set(name, own);
      const looks = (at: { life: Life }) => {
        const before = new Map(listsOf(at.life));
        draw(at);
        for (const [list, size] of listsOf(at.life)) {
          if (size > (before.get(list) ?? 0)) own.add(`${world} ${list}`);
        }
      };
      return [vi.spyOn(d as Required<Drawer>, way).mockImplementation(looks)];
    });
    for (const [name, make] of Object.entries(worlds)) {
      world = name;
      make(studio as Studio, city);
    }
    for (const spy of spies) spy.mockRestore();
    return [...drew];
  };
  const { everything, den, metro } = WORLDS;
  test.each([
    // The door in a safehouse is in the light of a room, and a broken front is on the street. They are never in one list.
    ["street", { everything, quay, den }, [["wayOut", "fronts"]]],
    ["below", { metro }, []],
    ["peek", { peek: VIEWS.peek }, []],
  ] as const)(
    "%s: any two neighbours are in one list of one picture, or nobody sees that they change places",
    (way, worlds, apart) => {
      const all = drawsIn(way, worlds);
      expect(all.filter(([, own]) => own.size === 0).map(([name]) => name)).toEqual([]);
      const pairs = all.slice(1).flatMap(([next, theirs], k) => {
        const [name, own] = all[k] as (typeof all)[0];
        return [...own].some((list) => theirs.has(list)) ? [] : [[name, next]];
      });
      expect(pairs).toEqual(apart);
    },
  );
});

describe("what a drawer may leave for whoever comes after it", () => {
  test("is gone when the next picture begins, and the last one is still whole", () => {
    const life = new Life(city.terrain);
    life.glow(0, 0, 3, [1, 2, 3, 4]);
    const bite = { key: "here:1", x: 0, y: 0, dir: 0, long: 1, wide: 1, high: 1, walls: 1 };
    life.bites.push({ ...bite, through: false });
    const { bites } = life;
    life.clear();
    expect([life.glows.size, life.bites.length]).toEqual([0, 0]);
    // The houses are drawn with this one.
    expect(bites).toHaveLength(1);
  });
});
