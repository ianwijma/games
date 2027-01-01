// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
/**
 * Where the jobs of a hit list are. All of it in a real city, with the town and the shops of the game: that city is made once, and a list
 * takes milliseconds. Where something has to count exactly, a test says which houses, piers or roads there are, and every rule stays that of
 * the game. From one door to another one and over the water, and what became of a job: `host-ways.test.ts`. A round around it:
 * `round.test.ts`. The long way, with two pages: `room/workday.test.ts`.
 *
 * `host.json` has where the jobs are for a row of dice. Another map gives other ones: then look whether they still make sense.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { drivable } from "../../map/farislands";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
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
import { unitsOf } from "../../shops/units";
import PINS from "./host.json";
import { type Hit, type HitKind, KINDS } from "./types";
import { must, diceOf, throws, hitOf } from "./testhits";


const SETTINGS = { ...defaults(), ...PLAIN };
let known: City | null = null;
const cityOf = () => {
  known ??= makeCity(SETTINGS);
  return known;
};

/** A city in which nothing happened yet, and two who play. They stand where the day begins. */
function town() {
  const live = new LiveCity(cityOf(), SETTINGS, 100);
  const [ann, bo] = [live.join("ann"), live.join("bo")];
  return { live, aims: live.aims, ann, bo };
}
type Town = ReturnType<typeof town>;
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
