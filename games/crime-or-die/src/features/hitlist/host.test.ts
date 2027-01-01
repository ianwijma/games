/**
 * Where the jobs of a hit list are, and what became of one. All of it in a real city, with the town and the shops of the game: that city is
 * made once, and a list takes milliseconds. Where something has to count exactly, a test says which houses, piers or roads there are, and
 * every rule stays that of the game. A round around it: `round.test.ts`. The long way, with two pages: `room/workday.test.ts`.
 *
 * `host.json` has where the jobs are for a row of dice. Another map gives other ones: then look whether they still make sense.
 */
// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
import { afterEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { drivable } from "../../map/farislands";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { Rng } from "../../map/num";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { numberOfArm } from "../../people/arms";
import { aimOf, MOST_AIMS } from "../../play/aimed";
import type { Loose } from "../../play/loose";
import { MODELS } from "../../play/models";
import { PLAIN } from "../../play/testspot";
import { hasTill } from "../../play/tills";
import { LiveCity } from "../../room/city";
import type { Visitor } from "../../room/visitor";
import { sortOf } from "../../shops/sorts";
import { unitsOf } from "../../shops/units";
import PINS from "./host.json";
import { paysOf, timeFor } from "./rules";
import { type Hit, type HitKind, KINDS } from "./types";

const SETTINGS = { ...defaults(), ...PLAIN };
let known: City | null = null;
const cityOf = () => {
  known ??= makeCity(SETTINGS);
  return known;
};
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

/** A city in which nothing happened yet, and two who play. They stand where the day begins. */
function town() {
  const live = new LiveCity(cityOf(), SETTINGS, 100);
  const [ann, bo] = [live.join("ann"), live.join("bo")];
  return { live, aims: live.aims, ann, bo };
}
type Town = ReturnType<typeof town>;
/** Dice with a number, and how often they were thrown. */
function diceOf(seed: number) {
  const rng = new Rng(seed, 1);
  const dice = Object.assign(
    () => {
      dice.times++;
      return rng.next();
    },
    { times: 0 },
  );
  return dice;
}
/** Dice that throw these one after the other, and then the last one again and again. */
const throws = (...list: number[]) => {
  let n = 0;
  return () => must(list[Math.min(n++, list.length - 1)]);
};
const hitOf = (kind: HitKind, more: Partial<Hit> = {}): Hit => ({
  ...{ kind, text: 0, pays: 600, x: 0, y: 0, state: "open", until: 0 },
  ...more,
});
interface At {
  x: number;
  y: number;
}
const stands = (v: Visitor, { x, y }: At) => Object.assign(v.hero, { x, y });
/** One line for the pins. */
const told = (hit: Hit | null) => {
  if (!hit) return "none";
  const { kind, text, pays, x, y, to, name, key, colour, seconds, state, until } = hit;
  const own = [name, key, colour?.join("/"), seconds && `${seconds} s`].filter(Boolean);
  const way = to ? ` > ${to.join(",")}` : "";
  return [`${kind} ${text} ${state} ${until} $${pays} at ${x},${y}${way}`, ...own].join(", ");
};
/** They have this with them, and so many bullets in it. */
const arms = (v: Visitor, name: Parameters<typeof numberOfArm>[0], bullets: number) => {
  const gear = [...v.gear];
  gear[numberOfArm(name)] = bullets;
  v.gear = gear;
};
const LEAF = "Coffee shop, the other kind";
const unitsIn = ({ live }: Town, house: House) => unitsOf(live.city, house);
/** From now on there are only these houses, on every island. */
const only = ({ live }: Town, houses: readonly House[]) =>
  vi.spyOn(live, "housesOn").mockReturnValue(houses);
/** The houses on the first island where this is so for every shop, and there is one. */
const housesWith = (t: Town, every: (u: ReturnType<typeof unitsOf>[number]) => boolean) =>
  t.live.housesOn(0).filter((h) => {
    const all = unitsIn(t, h);
    return all.length > 0 && all.every(every);
  });
type Find = (
  kind: HitKind,
  island: number,
  known: readonly Hit[],
  dice: () => number,
) => Hit | null;
/** Who looks for a place: it still does, until a test says something else. */
const finding = ({ aims }: Town) => vi.spyOn(aims as unknown as { find: Find }, "find");
/** From now on there is a place for everything, and nobody looks where. */
const findsAll = (t: Town) => finding(t).mockImplementation((kind) => hitOf(kind));
/** A shop burned, and every device knows that. */
const burns = ({ live }: Town, { island, index }: House) =>
  live.town.stands.take(`char:${island}:${index}:0`, 0, 0);

afterEach(() => {
  vi.restoreAllMocks();
});

describe("where a job is", () => {
  test("of every kind, on every island with a road, with a row of dice", () => {
    const t = town();
    const { live, aims, ann } = t;
    const islands = drivable(live.city).map((_, n) => n);
    const found = Object.fromEntries(
      KINDS.map((kind) => {
        const lines = islands.flatMap((n) => {
          stands(ann, must(live.housesOn(n)[0]));
          return [1, 2, 3].map(
            (seed) => `${n}: ${told(aims.again(hitOf(kind), ann, [], diceOf(seed)))}`,
          );
        });
        return [kind, lines];
      }),
    );
    expect(found).toEqual(PINS.places);
  });

  test("on the island of the closest house in a square of 60, 200 or 600 metres to each side, and else on the first one", () => {
    const t = town();
    const { live, aims, ann } = t;
    const asked = vi.spyOn(live, "housesOn");
    const island = (at: At) => {
      stands(ann, at);
      asked.mockClear();
      aims.again(hitOf("store"), ann, [], diceOf(1));
      return must(asked.mock.calls[0])[0];
    };
    expect(island(must(live.housesOn(2)[0]))).toBe(2);
    const finds = vi.spyOn(live.flow.finder, "housesIn");
    /** As the finder does it: all that is in that square, in no order. */
    const among = (...all: [island: number, x: number, y: number][]) => {
      finds.mockImplementation((x0, y0, x1, y1) => {
        const inside = all.filter(([, x, y]) => x >= x0 && x <= x1 && y >= y0 && y <= y1);
        return new Set(inside.map(([n, x, y]) => ({ island: n, x, y }))) as never;
      });
      return island({ x: 1000, y: -2000 });
    };
    expect(among([1, 1040, -2000], [3, 985, -2000], [4, 1030, -2000])).toBe(3);
    expect(among([1, 1000, -2040], [3, 1000, -1985], [4, 1000, -2030])).toBe(3);
    // What is in the corner of a small square goes before what is closer, and not in there.
    for (const r of [60, 200]) {
      expect(among([1, 1001 + r, -2000], [4, 1000 - r, -2000 + r]), `${r}`).toBe(4);
      expect(among([1, 1001 + r, -2000], [4, 999 - r, -2000 + r]), `${r}`).toBe(1);
    }
    expect(among([4, 1600, -2600])).toBe(4);
    expect(among([4, 1601, -2000], [3, 1000, -2601])).toBe(0);
  });

  test("what there is no room for is a parcel, and without any house it is nothing", () => {
    const t = town();
    const { aims, ann } = t;
    const real = t.live.housesOn(0);
    const all = Array.from({ length: MOST_AIMS }, (_, n) => hitOf("wreck", { key: aimOf(n) }));
    const none = aims.again(hitOf("wreck"), ann, all, diceOf(1));
    expect(none).toMatchObject({ kind: "parcel", state: "open", until: 0 });
    only(t, []);
    for (const kind of KINDS) {
      // The boats lie at piers, and for an escape there is no such place.
      const is = aims.again(hitOf(kind), ann, all, diceOf(1))?.kind ?? null;
      expect(is, kind).toBe(kind === "boat" || kind === "escape" ? kind : null);
    }
    expect(real.length).toBeGreaterThan(100);
  });
});

describe("a list for somebody", () => {
  const kindsOf = (hits: readonly Hit[]) => hits.map((h) => h.kind);
  /** Every kind that is on a list, out of sixty of them. */
  const seen = (t: Town, police = true, from: At = t.live.home) => {
    findsAll(t);
    const all = Array.from({ length: 60 }, (_, n) =>
      kindsOf(t.aims.list(t.ann, 1, from, [], police, diceOf(n)).hits),
    );
    return [...new Set(all.flat())].sort();
  };

  test("three of them for that day, and the last one is on another island now and then", () => {
    const t = town();
    const { live, aims, ann } = t;
    arms(ann, "pistol", 5);
    const island = ({ x, y, kind }: Hit) =>
      kind === "escape" ? "" : ` on ${live.flow.finder.areaAt(x, y, true)?.island}`;
    const lists = Array.from({ length: 14 }, (_, n) => {
      const { nr, hits } = aims.list(ann, 40 + n, live.home, [], true, diceOf(n));
      return `${nr}: ${hits.map((h) => `${h.kind}${island(h)}`).join(", ")}`;
    });
    expect(lists).toEqual(PINS.lists);
  });

  test("the last one is abroad below 0.4, on any of the other islands with a road", () => {
    const t = town();
    const { live, aims, ann } = t;
    const islands = drivable(live.city).length;
    expect(islands).toBe(5);
    expect(live.city.islands.length).toBeGreaterThan(islands);
    const find = findsAll(t);
    /** On which island each of the three is, for who begins on this one. `is`: whether it is abroad. `where`: on which one. */
    const goes = (from: number, is: number, where: number) => {
      find.mockClear();
      const at = must([...live.flow.finder.everyHouse()].find((h) => h.island === from));
      // First three for the kinds. Then for each of them where it would be, and only for the last one whether it is.
      aims.list(ann, 1, at, [], true, throws(0, 0, 0, 0.5, 0.5, is, where));
      return find.mock.calls.map(([, island]) => island);
    };
    expect(goes(1, 0.39, 0)).toEqual([1, 1, 2]);
    expect(goes(1, 0.41, 0)).toEqual([1, 1, 1]);
    expect(goes(1, 0.39, 0.3)).toEqual([1, 1, 3]);
    expect(goes(1, 0.39, 0.99)).toEqual([1, 1, 0]);
    expect(goes(4, 0.39, 0)).toEqual([4, 4, 0]);
    // Who begins on one without a road has theirs on the first one, and the first after that.
    expect(goes(islands, 0.9, 0)).toEqual([0, 0, 0]);
  });

  test("with one island there is no other one, and nobody throws for that", () => {
    const t = town();
    const { live, aims, ann } = t;
    const [first] = live.city.islands;
    live.city = { ...live.city, islands: [must(first)] };
    const find = findsAll(t);
    only(t, []);
    let thrown = 0;
    aims.list(ann, 1, live.home, [], true, () => {
      thrown++;
      return 0;
    });
    expect(find.mock.calls.map(([, island]) => island)).toEqual([0, 0, 0]);
    // Three for the kinds, and for each of the three one for where it would be.
    expect(thrown).toBe(6);
  });

  test("where the list begins says on which island, and not where they stand", () => {
    const t = town();
    const { live, aims, ann } = t;
    stands(ann, must(live.housesOn(3)[0]));
    const find = findsAll(t);
    aims.list(ann, 1, must(live.housesOn(2)[0]), [], true, throws(0.9));
    expect(find.mock.calls.map(([, island]) => island)).toEqual([2, 2, 2]);
  });

  test("nobody is after the same thing as somebody else, or twice", () => {
    const t = town();
    const { aims, ann, live } = t;
    const find = finding(t);
    const others = [hitOf("wreck", { key: aimOf(0) })];
    const { hits } = aims.list(ann, 1, live.home, others, true, diceOf(3));
    const before = find.mock.calls.map(([, , known]) => known);
    expect(before).toEqual([others, [...others, hits[0]], [...others, hits[0], hits[1]]]);
  });

  test("what there is no place for is a parcel on the island where they begin", () => {
    const t = town();
    const { aims, ann, live } = t;
    const find = finding(t);
    find.mockImplementation((kind, island) =>
      kind === "parcel" && island === 1 ? hitOf(kind) : null,
    );
    const from = must(live.housesOn(1)[0]);
    // The last one would be abroad.
    const { hits } = aims.list(ann, 1, from, [], true, throws(0));
    expect(kindsOf(hits)).toEqual(["parcel", "parcel", "parcel"]);
    expect(find.mock.calls.slice(-2).map(([kind, island]) => [kind, island])).toEqual([
      ["boat", 2],
      ["parcel", 1],
    ]);
    // And when there is no room for a parcel either, it is a short list.
    find.mockReturnValue(null);
    expect(aims.list(ann, 1, from, [], true, diceOf(1)).hits).toEqual([]);
  });

  test("a shop only with a gun that somebody is afraid of, also without a bullet in it", () => {
    const all = KINDS.filter((k) => k !== "store").sort();
    const t = town();
    expect(seen(t)).toEqual(all);
    arms(t.ann, "bat", 0);
    expect(seen(t)).toEqual(all);
    arms(t.ann, "pistol", 0);
    expect(seen(t)).toEqual([...KINDS].sort());
  });

  test("without any police there is nobody to lose, and nothing to it to bring a coffee shop something", () => {
    const t = town();
    expect(seen(t, false)).toEqual(["boat", "parcel", "wreck"]);
  });

  test("by boat only when there are two of them", () => {
    const t = town();
    const water = t.aims["water"];
    const boats = [...water.all];
    water.all = boats.slice(0, 1);
    expect(seen(t)).not.toContain("boat");
    water.all = boats.slice(0, 2);
    expect(seen(t)).toContain("boat");
  });

  test("a coffee shop of the other kind only when there is one on that island", () => {
    const t = town();
    const { aims, live } = t;
    const from = must(live.housesOn(1)[0]);
    expect(seen(t, true, from)).toContain("supply");
    const { all } = must(aims["leaves"]);
    const [one] = must(all.get(1));
    all.set(1, []);
    expect(seen(t, true, from)).not.toContain("supply");
    all.set(1, [must(one)]);
    expect(seen(t, true, from)).toContain("supply");
  });
});

describe("a car", () => {
  test("has the first name that nobody uses, and the one of before with that name goes", () => {
    const t = town();
    const { aims, ann, live } = t;
    const cars = () => live.town.loose.map((c) => c.from);
    const names = (list: readonly number[]) => list.map((n) => hitOf("wreck", { key: aimOf(n) }));
    expect(aims.again(hitOf("wreck"), ann, [], diceOf(1))?.key).toBe("hit:0");
    const old = must(live.town.known.get("hit:0"));
    expect(aims.again(hitOf("wreck"), ann, names([0, 2]), diceOf(2))?.key).toBe("hit:1");
    expect(cars()).toEqual(["hit:0", "hit:1"]);
    expect(aims.again(hitOf("wreck"), ann, names([1]), diceOf(3))?.key).toBe("hit:0");
    expect(cars()).toEqual(["hit:1", "hit:0"]);
    expect(live.town.known.get("hit:0")).not.toBe(old);
    const all = Array.from({ length: MOST_AIMS - 1 }, (_, n) => n);
    expect(aims.again(hitOf("wreck"), ann, names(all), diceOf(4))?.key).toBe("hit:23");
  });

  test("stands where it says, in that colour, and is none that somebody pays more for", () => {
    const t = town();
    const { aims, ann, live } = t;
    const [one, ...others] = MODELS;
    const wanted = (names: readonly string[]) => ({
      nr: 1,
      cars: names.map((name) => ({ name, colour: [1, 2, 3], price: 1, sold: false, area: "" })),
    });
    Object.assign(live.town.systems.dealers, { wanted: wanted(others.map((m) => m.name)) });
    for (const seed of [1, 2, 3]) {
      const hit = must(aims.again(hitOf("wreck"), ann, [], diceOf(seed)));
      expect(hit.name).toBe(must(one).name);
      const car = must(live.town.known.get(must(hit.key)));
      expect([car.vehicle.name, car.colour]).toEqual([hit.name, hit.colour]);
      expect([hit.x, hit.y]).toEqual([Math.round(car.x), Math.round(car.y)]);
    }
    Object.assign(live.town.systems.dealers, { wanted: wanted(MODELS.map((m) => m.name)) });
    expect(aims.again(hitOf("wreck"), ann, [], diceOf(1))?.kind).toBe("parcel");
  });

  test("without a place to park one there is none", () => {
    const t = town();
    vi.spyOn(t.live, "parks").mockReturnValue(null);
    expect(t.aims["find"]("wreck", 0, [], diceOf(1))).toBeNull();
  });
});

describe("a shop to hold up", () => {
  /** A house with one shop on the street that has a till, and nothing else. */
  const single = (t: Town) =>
    must(housesWith(t, (u) => !u.mall && hasTill(u, u)).find((h) => unitsIn(t, h).length === 1));
  const asks = (t: Town, known: readonly Hit[] = [], seed = 1) => {
    const dice = diceOf(seed);
    const hit = t.aims["find"]("store", 0, known, dice);
    return { hit, times: dice.times };
  };

  test("is one with a till, and they have to be before its door", () => {
    const t = town();
    const house = single(t);
    only(t, [house]);
    const [unit] = unitsIn(t, house);
    const { hit } = asks(t);
    expect(hit).toMatchObject({ key: unit?.key, name: unit?.title.name });
    expect(Math.hypot(must(hit).x - must(unit).x, must(hit).y - must(unit).y)).toBeLessThan(20);
  });

  test("is not one that is on a list, is closed or burned. It tries 240 times", () => {
    const t = town();
    const house = single(t);
    only(t, [house]);
    const key = must(unitsIn(t, house)[0]).key;
    // One throw for the text, and in every try one for the house and one for the shop.
    const nothing = { hit: null, times: 1 + 240 * 2 };
    expect(asks(t, [hitOf("store", { key })])).toEqual(nothing);
    expect(asks(t, [hitOf("store", { key: `${key}9` })]).hit).not.toBeNull();
    burns(t, house);
    expect(asks(t)).toEqual(nothing);
    const other = town();
    only(other, [house]);
    other.live.town.stands.take(`shut:${key}`, 0, 0);
    expect(asks(other)).toEqual(nothing);
  });

  test("is not one without a till, or with guns in it", () => {
    const t = town();
    // Houses with such a shop beside one that has a till.
    const mixed = t.live
      .housesOn(0)
      .filter((h) => new Set(unitsIn(t, h).map((u) => hasTill(u, u))).size === 2);
    expect(mixed.length).toBeGreaterThan(5);
    const bare = mixed.flatMap((h) => unitsIn(t, h).filter((u) => !hasTill(u, u)));
    only(t, mixed);
    const keys = Array.from({ length: 40 }, (_, n) => asks(t, [], n).hit?.key);
    expect(new Set(keys).size).toBeGreaterThan(5);
    expect(bare.filter((u) => keys.includes(u.key))).toEqual([]);
  });
});

describe("from one door to another one", () => {
  /**
   * Two houses, so many metres apart, and a way along the streets between them of so many metres, with a corner in it. Null: there is none.
   * A dice below a half is the first house.
   */
  const between = (t: Town, far: number, way: number | null) => {
    const { live, aims } = t;
    only(t, [
      { x: 0, y: 0 },
      { x: far, y: 0 },
    ] as House[]);
    vi.spyOn(live.town.ground, "pavement").mockImplementation((x, y) => ({ x, y }));
    vi.spyOn(live.town.systems.finds, "isFree").mockReturnValue(true);
    const from = vi.fn(() => (way === null ? null : [0, 0, 300, 0, 300, way - 300]));
    const to = vi.fn(() => ({ from }));
    aims["streets"] = { of: live.city, all: { to } as never };
    return { from, to };
  };
  const parcel = (t: Town, dice = throws(0, 0, 0.9)) => t.aims["find"]("parcel", 0, [], dice);

  test("500 to 1,500 metres apart, and no more than 3,000 along the streets", () => {
    const t = town();
    for (const [far, way, fits] of [
      [500, 700, true],
      [499, 700, false],
      [1500, 1600, true],
      [1501, 1600, false],
      [900, 3000, true],
      [900, 3001, false],
      [900, null, false],
    ] as const) {
      between(t, far, way);
      expect(parcel(t) !== null, `${far} metres, ${way} along the streets`).toBe(fits);
    }
  });

  test("the way along the streets says what it pays, and how long they have", () => {
    const t = town();
    const asked = between(t, 1000, 1300);
    expect(parcel(t)).toEqual({
      ...{ kind: "parcel", text: 0, state: "open", until: 0, x: 0, y: 0, to: [1000, 0] },
      ...{ pays: paysOf("parcel", (1300 - 500) / (1500 * 1.4 - 500)), seconds: timeFor(1300) },
    });
    // For who drives there, from the one to the other.
    expect(asked.to.mock.calls).toEqual([[1000, 0, true]]);
    expect(asked.from.mock.calls).toEqual([[0, 0]]);
    between(t, 1000, 1700);
    const further = must(parcel(t));
    expect(further.pays).toBe(paysOf("parcel", 1200 / 1600));
    expect(further.seconds).toBe(timeFor(1700));
  });

  test("it gives up after 120 goals, and looks nine times for a beginning that is no first aid kit", () => {
    const t = town();
    between(t, 0, 700);
    const dice = diceOf(1);
    expect(t.aims["find"]("parcel", 0, [], dice)).toBeNull();
    // The text, where it begins, and then every goal.
    expect(dice.times).toBe(1 + 1 + 120);
    between(t, 900, 1000);
    const free = vi.spyOn(t.live.town.systems.finds, "isFree").mockReturnValue(false);
    free.mockClear();
    expect(parcel(t, throws(0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.9))).toMatchObject({ x: 0 });
    expect(free.mock.calls).toEqual(Array(9).fill([0, 0, 5]));
    // The second one is free.
    free.mockClear();
    free.mockImplementation((x) => x > 0);
    expect(parcel(t, throws(0, 0, 0.9, 0))).toMatchObject({ x: 900, to: [0, 0] });
    expect(free).toHaveBeenCalledTimes(2);
  });

  test("the streets are worked out once for a city", () => {
    const t = town();
    t.aims.again(hitOf("parcel"), t.ann, [], diceOf(1));
    const first = must(t.aims["streets"]);
    t.aims.again(hitOf("parcel"), t.ann, [], diceOf(2));
    expect(t.aims["streets"]).toBe(first);
    t.live.city = { ...t.live.city };
    t.aims.again(hitOf("parcel"), t.ann, [], diceOf(2));
    expect(t.aims["streets"]).not.toBe(first);
    expect(t.aims["streets"]?.of).toBe(t.live.city);
  });

  describe("to a coffee shop of the other kind", () => {
    const supply = (t: Town, known: readonly Hit[] = [], dice: () => number = diceOf(1)) =>
      t.aims["find"]("supply", 0, known, dice);

    test("is every one on the street of that island, and looked up once for a city", () => {
      const t = town();
      const { aims, live } = t;
      const asked = vi.spyOn(live, "housesOn");
      const shops = aims["leafShops"](1);
      expect(shops.length).toBeGreaterThan(0);
      expect(new Set(shops.map((u) => `${sortOf(u)} ${u.mall}`))).toEqual(
        new Set([`${LEAF} undefined`]),
      );
      const all = live.housesOn(1).flatMap((h) => unitsIn(t, h));
      expect(shops).toEqual(all.filter((u) => !u.mall && sortOf(u) === LEAF));
      asked.mockClear();
      expect(aims["leafShops"](1)).toBe(shops);
      expect(asked).not.toHaveBeenCalled();
      live.city = { ...live.city };
      aims["leafShops"](1);
      expect(asked).toHaveBeenCalledTimes(1);
      // And once more on the next island.
      aims["leafShops"](0);
      aims["leafShops"](1);
      expect(asked).toHaveBeenCalledTimes(2);
    });

    test("is not one that is on a list, or burned", () => {
      const t = town();
      const [one, two] = t.aims["leafShops"](0);
      must(t.aims["leaves"]).all.set(0, [must(one), must(two)]);
      const keys = (known: readonly Hit[] = []) =>
        new Set([1, 2, 3, 4, 5, 6].map((seed) => supply(t, known, diceOf(seed))?.key));
      expect(keys()).toEqual(new Set([one?.key, two?.key]));
      expect(keys([hitOf("supply", { key: one?.key })])).toEqual(new Set([two?.key]));
      burns(t, must(two).house);
      expect(keys()).toEqual(new Set([one?.key]));
      expect(supply(t, [hitOf("supply", { key: one?.key })])).toBeNull();
    });

    test("700 to 2,200 metres away, without a clock, and from another beginning when the first one does not fit", () => {
      const t = town();
      const [shop] = t.aims["leafShops"](0);
      must(t.aims["leaves"]).all.set(0, [must(shop)]);
      const asked = between(t, 9000, 2000);
      const { live } = t;
      const spots = [3000, 900];
      const begins = vi.spyOn(live.town.ground, "pavement");
      begins.mockImplementation(() => {
        const far = spots.length > 1 ? must(spots.shift()) : must(spots[0]);
        return { x: must(shop).x + far, y: must(shop).y };
      });
      const hit = must(supply(t));
      expect(hit).toMatchObject({ kind: "supply", name: shop?.title.name, key: shop?.key });
      expect(hit.seconds).toBeUndefined();
      expect(hit.pays).toBe(paysOf("supply", (2000 - 700) / (2200 * 1.4 - 700)));
      expect(Math.abs(hit.x - must(shop).x - 900)).toBeLessThan(1);
      const [x, y] = must(hit.to);
      expect(Math.hypot(x - must(shop).x, y - must(shop).y)).toBeLessThan(20);
      // Only the second beginning was worth a look along the streets.
      expect(asked.to).toHaveBeenCalledTimes(1);
      expect(begins).toHaveBeenCalledTimes(2);
      // Nobody lives there, or every house is too far away: then it is none, and not one without a beginning.
      begins.mockReturnValue({ x: must(shop).x + 3000, y: must(shop).y });
      expect(supply(t)).toBeNull();
      only(t, []);
      expect(supply(t)).toBeNull();
    });
  });
});

describe("over the water", () => {
  /** A boat at a pier of this island, at `x` metres to the east. */
  type Boat = [island: string, x: number];
  const sails = (
    t: Town,
    boats: readonly Boat[],
    far: number | null = 900,
    taken: number[] = [],
  ) => {
    const { live, aims } = t;
    const all = boats.map(([island, x]) => ({
      k: { key: `boat ${x}`, x, y: 10 } as never,
      island,
    }));
    const between = vi.fn((..._: unknown[]) => far);
    aims["known"] = { of: live.town, all, sea: { between } as never };
    vi.spyOn(live.town, "berth").mockImplementation((k) => ({ x: k.x + 0.4, y: k.y - 4.6 }));
    for (const x of taken) live.town.stands.take(`boat ${x}`, 0, 0);
    return between;
  };
  const names = (t: Town) => t.live.city.islands.map((i) => i.name) as [string, string, string];
  const ways = (t: Town) =>
    new Set(
      Array.from({ length: 30 }, (_, n) => {
        const hit = t.aims["find"]("boat", 0, [], diceOf(n));
        return hit && `${hit.x} > ${hit.to?.[0]}`;
      }),
    );

  test("more than 500 and less than 2,800 metres away", () => {
    const t = town();
    const [hub] = names(t);
    for (const [far, fits] of [
      [500, false],
      [501, true],
      [2799, true],
      [2800, false],
    ] as const) {
      sails(t, [
        [hub, 0],
        [hub, far],
      ]);
      expect(ways(t), `${far}`).toEqual(new Set(fits ? [`0 > ${far}`, `${far} > 0`] : [null]));
    }
  });

  test("from this island when there is a boat, and to another island when there is one in reach", () => {
    const t = town();
    const [hub, far] = names(t);
    sails(t, [
      [hub, 0],
      [hub, 900],
      [far, 1700],
    ]);
    expect(ways(t)).toEqual(new Set(["0 > 1700", "900 > 1700"]));
    // One here is enough to begin with.
    sails(t, [
      [far, 0],
      [hub, 900],
    ]);
    expect(ways(t)).toEqual(new Set(["900 > 0"]));
    // None here: then from any other one, and without another island in reach along this one.
    sails(t, [
      [far, 0],
      [far, 900],
    ]);
    expect(ways(t)).toEqual(new Set(["0 > 900", "900 > 0"]));
  });

  test("not with a boat that is gone, but to where it lay", () => {
    const t = town();
    const [hub] = names(t);
    sails(
      t,
      [
        [hub, 0],
        [hub, 900],
      ],
      900,
      [900],
    );
    expect(ways(t)).toEqual(new Set(["0 > 900"]));
  });

  test("the way over the water says what it pays, and it tries six times to find one", () => {
    const t = town();
    const [hub] = names(t);
    const boats: Boat[] = [
      [hub, 0],
      [hub, 900],
    ];
    const between = sails(t, boats, 1420);
    const hit = t.aims["find"]("boat", 0, [], throws(0));
    expect(hit).toEqual({
      ...{ kind: "boat", text: 0, state: "open", until: 0, x: 0, y: 5, to: [900, 10] },
      pays: paysOf("boat", (1420 - 500) / (2800 - 500)),
    });
    expect(between.mock.calls).toEqual([[[0, 10], [900, 10], 2800 * 1.6]]);
    const no = sails(t, boats, null);
    expect(t.aims["find"]("boat", 0, [], throws(0))).toBeNull();
    expect(no).toHaveBeenCalledTimes(6);
  });

  test("where nobody can get on a boat, nobody begins", () => {
    const t = town();
    const [hub] = names(t);
    sails(t, [
      [hub, 0],
      [hub, 900],
    ]);
    vi.spyOn(t.live.town, "berth").mockImplementation((k) => (k.x === 0 ? null : { x: k.x, y: 0 }));
    expect(ways(t)).toEqual(new Set(["900 > 0"]));
  });

  test("knows every boat that somebody can step into, once for a town", () => {
    const t = town();
    const { aims, live } = t;
    const { moored } = live.town.stands;
    const first = aims["water"];
    expect(first.of).toBe(live.town);
    const isle = (x: number, y: number) => live.flow.finder.areaAt(x, y, true)?.island;
    // Where somebody can stand dry, and that is on an island.
    const dry = moored.filter((k) => {
      const at = live.town.berth(k);
      return at && isle(at.x, at.y);
    });
    expect(dry.length).toBeLessThan(moored.length);
    expect(first.all.map((b) => b.k)).toEqual(dry);
    for (const { k, island } of first.all) {
      const at = must(live.town.berth(k));
      expect(island).toBe(isle(at.x, at.y));
    }
    expect(aims["water"]).toBe(first);
    const [one] = dry;
    vi.spyOn(live.town, "berth").mockImplementation((k) => (k === one ? null : { x: k.x, y: k.y }));
    const old = live.town;
    live.town = Object.create(old);
    const second = aims["water"];
    expect(second).not.toBe(first);
    expect(second.of).toBe(live.town);
    expect(second.all.some((b) => b.k === one)).toBe(false);
    // What is water there is what the town says: a boat cannot sail over the street.
    const { x, y } = must(live.home);
    const sea = first.sea as unknown as { wet(x: number, y: number): boolean };
    expect(sea.wet(x, y)).toBe(false);
    expect(sea.wet(must(one).x, must(one).y)).toBe(true);
  });
});

describe("what became of it", () => {
  const fate = (t: Town, hit: Hit, whole = true, v = t.ann) => t.aims.facts(hit, v, whole).fate;

  describe("of a shop", () => {
    const shop = (t: Town) => {
      const house = must(housesWith(t, (u) => !u.mall && hasTill(u, u))[0]);
      const { key } = must(unitsIn(t, house)[0]);
      return { house, key, hit: hitOf("store", { key }) };
    };

    test("it is theirs when they have most of what was in that till, themselves", () => {
      const t = town();
      const { live, ann, bo } = t;
      const { key, hit } = shop(t);
      for (const robbed of [
        { by: bo, key, most: true },
        { by: ann, key: `${key}1`, most: true },
        { by: ann, key, most: false },
      ]) {
        live.robbed.splice(0, 9, robbed);
        expect(fate(t, hit), JSON.stringify(robbed.key)).toBe("there");
      }
      live.robbed.push({ by: ann, key, most: true });
      expect(fate(t, hit)).toBe("mine");
      expect(fate(t, hit, true, bo)).toBe("there");
    });

    test("closed is gone, but not as long as they are busy with it themselves", () => {
      const t = town();
      const { live, ann, bo } = t;
      const { key, hit } = shop(t);
      live.town.stands.take(`shut:${key}1`, 0, 0);
      expect(fate(t, hit)).toBe("there");
      live.town.stands.take(`shut:${key}`, 0, 0);
      expect(fate(t, hit, false)).toBe("gone");
      const busy = vi.spyOn(live.town.systems.holdups, "isBusy");
      busy.mockImplementation((by, name) => by === ann && name === key);
      expect([fate(t, hit), fate(t, hit, true, bo)]).toEqual(["there", "gone"]);
    });

    test("burned is gone, and only a whole look sees that", () => {
      const t = town();
      const { house, hit } = shop(t);
      const other = must(t.live.housesOn(0).find((h) => h !== house));
      burns(t, other);
      // The same number on another island.
      burns(t, { ...house, island: 1 });
      expect(fate(t, hit)).toBe("there");
      burns(t, house);
      expect([fate(t, hit, false), fate(t, hit, true)]).toEqual(["there", "gone"]);
    });

    test("on another island it looks at the houses over there", () => {
      const t = town();
      const house = must(t.live.housesOn(2)[0]);
      const hit = hitOf("store", { key: `2:${house.index}:0` });
      expect(fate(t, hit)).toBe("there");
      burns(t, house);
      expect(fate(t, hit)).toBe("gone");
    });
  });

  describe("of a car", () => {
    /** A car on the list of Ann, that somebody looked at once. */
    const car = (t: Town) => {
      const hit = must(t.aims.again(hitOf("wreck"), t.ann, [], diceOf(1)));
      const own = must(t.live.town.known.get(must(hit.key)));
      expect(fate(t, hit)).toBe("there");
      return { hit, own };
    };
    const ends = (more: Partial<Loose> | ((t: Town) => Partial<Loose>), remove = false) => {
      const t = town();
      const { hit, own } = car(t);
      Object.assign(own, typeof more === "function" ? more(t) : more);
      if (remove) t.live.town.remove(own);
      return fate(t, hit);
    };

    test("a wreck is theirs when they did it, and not when somebody else did", () => {
      expect(ends({ damage: 99 })).toBe("there");
      expect(ends((t) => ({ damage: 100, by: t.ann }))).toBe("mine");
      expect(ends((t) => ({ damage: 100, by: t.bo }))).toBe("gone");
      // With two in the city nobody knows who it was.
      expect(ends({ damage: 100, by: null })).toBe("gone");
      const alone = (by: (t: Town) => Visitor | null) => {
        const t = town();
        t.live.leave("bo");
        const { hit, own } = car(t);
        Object.assign(own, { damage: 100, by: by(t) });
        return fate(t, hit);
      };
      expect(alone(() => null)).toBe("mine");
      // Bo did it, and left.
      expect(alone((t) => t.bo)).toBe("gone");
    });

    test("also right after it is gone from the city, and then it is forgotten", () => {
      const t = town();
      const { hit, own } = car(t);
      Object.assign(own, { damage: 100, by: t.ann });
      t.live.town.remove(own);
      expect(fate(t, hit)).toBe("mine");
      expect(fate(t, hit)).toBe("gone");
      // Whole and away: somebody tidied it up.
      expect(ends((u) => ({ by: u.ann }), true)).toBe("gone");
      expect(fate(t, hitOf("wreck", { key: "hit:9" }))).toBe("gone");
      expect(fate(t, hitOf("wreck"))).toBe("gone");
    });

    test("one that sank without a dent is theirs too when they did it", () => {
      const wet = (t: Town) => {
        const [k] = t.live.town.stands.moored;
        return { x: must(k).x, y: must(k).y };
      };
      expect(ends((t) => ({ ...wet(t), by: t.ann }), true)).toBe("mine");
      expect(ends((t) => ({ ...wet(t), by: t.bo }), true)).toBe("gone");
      // As long as it floats it is there.
      expect(ends((t) => ({ ...wet(t), by: t.ann }))).toBe("there");
    });
  });

  test("of anything else it is never gone", () => {
    const t = town();
    for (const kind of ["parcel", "boat", "escape", "supply"] as const) {
      expect(fate(t, hitOf(kind)), kind).toBe("there");
    }
  });
});

describe("what there is to know about somebody", () => {
  const facts = (t: Town, kind: HitKind = "parcel") => t.aims.facts(hitOf(kind), t.ann, false);
  /** Somebody who is in the city: their page said where they are. */
  const here = () => {
    const t = town();
    t.ann.pose = {} as never;
    return t;
  };
  const drives = (t: Town, name: string, more: Partial<Loose> = {}) => {
    const car = t.live.town.free(vehicleOf(name), [9, 9, 9], 0.5, 300, 400, 0);
    return Object.assign(car, more);
  };

  test("on foot it is about them, and in a car about that", () => {
    const t = here();
    Object.assign(t.ann.hero, { x: 10, y: 20, v: 3, h: 0 });
    expect(facts(t)).toEqual({
      ...{ x: 10, y: 20, v: 3, high: false, boat: false, heat: 0, out: false, fate: "there" },
    });
    t.ann.hero.car = drives(t, must(MODELS[0]).name, { vx: -6, vy: 8, h: 0 });
    expect(facts(t)).toMatchObject({ x: 300, y: 400, v: 10, high: false, boat: false });
    // Beside a friend too.
    Object.assign(t.ann.hero, { car: null, rides: t.ann.hero.car });
    expect(facts(t)).toMatchObject({ x: 300, y: 400, v: 10 });
  });

  test("more than one and a half metres up or down is somewhere else", () => {
    const t = here();
    const high = (h: number) => {
      t.ann.hero.h = h;
      return facts(t).high;
    };
    expect([0, 1.5, 1.6, -1.5, -1.6].map(high)).toEqual([false, false, true, false, true]);
    // In a car it is that of the car, whatever they were on before.
    t.ann.hero.h = 9;
    t.ann.hero.car = drives(t, must(MODELS[0]).name, { h: 0 });
    expect(facts(t).high).toBe(false);
    t.ann.hero.car.h = 6;
    t.ann.hero.h = 0;
    expect(facts(t).high).toBe(true);
  });

  test("a boat is one, and a car is none", () => {
    const t = here();
    const boat = must(t.live.town.stands.moored[0]);
    t.ann.hero.car = drives(t, t.live.town.stands.vehicleAt(boat).name);
    expect(facts(t).boat).toBe(true);
  });

  test("how much the police want them only counts for an escape and for a coffee shop, and it is their own", () => {
    const t = here();
    t.live.town.police.fileOf(t.ann).heat = 4;
    t.live.town.police.fileOf(t.bo).heat = 2;
    const heats = KINDS.map((kind) => [kind, facts(t, kind).heat]);
    expect(Object.fromEntries(heats)).toEqual({
      ...{ wreck: 0, parcel: 0, boat: 0, store: 0, escape: 4, supply: 4 },
    });
  });

  test("out is who has no health, is in handcuffs, fell, or is not in the city yet", () => {
    const out = (change: (v: Visitor) => void) => {
      const t = here();
      change(t.ann);
      return facts(t).out;
    };
    expect(out(() => {})).toBe(false);
    expect(out((v) => Object.assign(v, { health: 0 }))).toBe(true);
    expect(out((v) => Object.assign(v.law, { cuffs: true }))).toBe(true);
    expect(out((v) => Object.assign(v, { fell: true }))).toBe(true);
    expect(out((v) => Object.assign(v, { pose: null }))).toBe(true);
  });
});

test("a car that somebody drove away is looked for where it stands now, four metres on and no longer moving", () => {
  const t = town();
  const { aims, ann, live } = t;
  const hit = must(aims.again(hitOf("wreck"), ann, [], diceOf(1)));
  // Nobody looked at it yet, so nobody knows which car that is.
  const own = must(live.town.known.get(must(hit.key)));
  own.x = hit.x + 50;
  expect(aims.follow(hit)).toBe(hit);
  aims.facts(hit, ann, false);
  const at = (x: number, y: number, vx = 0, vy = 0) => {
    Object.assign(own, { x: hit.x + x, y: hit.y + y, vx, vy });
    return aims.follow(hit);
  };
  expect(at(3.9, 0)).toBe(hit);
  expect(at(0, -3.9)).toBe(hit);
  expect(at(4, 0)).toEqual({ ...hit, x: hit.x + 4 });
  expect(at(40.4, -30.4)).toEqual({ ...hit, x: hit.x + 40, y: hit.y - 30 });
  expect(at(40, 0, 0.6, 0)).toBe(hit);
  expect(at(40, 0, 0, -0.6)).toBe(hit);
  expect(at(40, 0, 0.3, 0.3)).toEqual({ ...hit, x: hit.x + 40 });
  // Only a car can drive away.
  const shop = hitOf("store", { key: hit.key });
  expect(aims.follow(shop)).toBe(shop);
  const none = hitOf("wreck");
  expect(aims.follow(none)).toBe(none);
});
