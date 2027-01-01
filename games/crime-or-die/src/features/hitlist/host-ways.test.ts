// biome-ignore-all lint/complexity/useLiteralKeys: what is private there, and this is how TypeScript lets a test in.
/** The jobs of a hit list from one door to another one and over the water, and what became of each kind. See `host.test.ts`. */
import { afterEach, describe, expect, test, vi } from "vitest";
import type { House } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import type { Loose } from "../../play/loose";
import { PLAIN } from "../../play/testspot";
import { hasTill } from "../../play/tills";
import { LiveCity } from "../../room/city";
import type { Visitor } from "../../room/visitor";
import { sortOf } from "../../shops/sorts";
import { unitsOf } from "../../shops/units";
import { paysOf, timeFor } from "./rules";
import type { Hit } from "./types";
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
/** A shop burned, and every device knows that. */
const burns = ({ live }: Town, { island, index }: House) =>
  live.town.stands.take(`char:${island}:${index}:0`, 0, 0);

afterEach(() => {
  vi.restoreAllMocks();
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
