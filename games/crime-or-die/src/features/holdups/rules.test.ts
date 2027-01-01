/**
 * Hold-ups as the town sees them, on paper: what is in a till, who may begin, what they get when they let go, and when a shop opens again.
 * There is no city, only what a hold-up asks of it, so somebody can stand exactly where it just counts and just does not. In a real shop,
 * with pages: `till.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { ZONES } from "../../map/settings";
import type { City } from "../../map/types";
import type { Guest } from "../../play/guest";
import { hasTill, isShut } from "../../play/tills";
import type { Town } from "../../play/town";
import type { Room } from "../../shops/room";
import type { Unit } from "../../shops/unit";
import { Holdups, stallOf, tillOf } from "./rules";

/** The building with this number is in the part of town with that number. */
const CITY = { islands: [{ buildingZone: ZONES.map((_, n) => n) }] } as unknown as City;
const SNACK = { name: "Crisps", price: 2, does: "snack" };
const GUN = { name: "A gun", price: 9, does: "pistol" };
const suburbs = ZONES.indexOf("suburbs");

/** A shop at a slant: along its front goes (0.6, 0.8), and inwards (-0.8, 0.6). */
const shopOf = (key: string, more: object = {}): Unit =>
  ({
    ...{ key, x: 100, y: 200, ux: 0.6, uy: 0.8, seed: 5, kind: { goods: [SNACK] } },
    ...{ house: { island: 0, index: suburbs }, ...more },
  }) as unknown as Unit;
const SHOP = shopOf("0:6");
const FLOOR = shopOf("0:6:1", { x: 300, mall: { level: 1 } });
const [NORTH, SOUTH] = [
  shopOf("0:6:1:0", { x: 310, seed: 6 }),
  shopOf("0:6:1:1", { x: 320, seed: 7 }),
];
/** What is in the tills of those three: by their seeds 5, 6 and 7. A test below asks the game for it. */
const [MUCH, NORTHS, SOUTHS] = [420, 400, 360];
const ROOMS: Readonly<Record<string, object>> = {
  [SHOP.key]: { door: 2, tills: [{ pay: { a: 3, b: 5 } }] },
  [FLOOR.key]: {
    door: 4,
    halls: { stalls: [{ unit: NORTH }, { unit: SOUTH }] },
    tills: [
      { of: NORTH, pay: { a: 3, b: 5 } },
      { of: SOUTH, pay: { a: 33, b: 5 } },
    ],
  },
};
/** A spot in a shop, on the map. */
const spot = (u: Unit, a: number, b: number) => ({
  x: u.x + 0.6 * a - 0.8 * b,
  y: u.y + 0.8 * a + 0.6 * b,
});

function begin() {
  const said: unknown[][] = [];
  const says =
    (name: string) =>
    (...all: unknown[]) =>
      void said.push([name, ...all]);
  const taken = new Set<string>();
  const guests: Guest[] = [];
  const town = {
    ...{ now: 50, guests, flow: { city: CITY } },
    systems: { jobs: { quota: null as number | null } },
    stands: {
      taken,
      roomIn: (u: Unit) => ({ room: ROOMS[u.key] }),
      // As in `play/nearby.ts`: what is gone already is no news, and what is back can go again.
      take(key: string, x: number, y: number) {
        if (taken.has(key)) return;
        taken.add(key);
        said.push(["take", key, x, y]);
      },
      gone(name: string, x: number, y: number) {
        taken.delete(name.replace(/^back:/, ""));
        said.push(["gone", name, x, y]);
      },
    },
    police: { heldUp: says("heldUp") },
    earn: says("earn"),
  };
  const holdups = new Holdups(town as unknown as Town);
  /** Somebody with a gun, at the first till of this shop. */
  const joins = (u = SHOP, a = 3, b = 5) => {
    const by = { hero: spot(u, a, b), threat: 2, helpless: false, gone: false, shop: 9 };
    guests.push(by as unknown as Guest);
    return by as unknown as { -readonly [Name in keyof Guest]: Guest[Name] };
  };
  /** What was said since the last time. */
  const hears = () => said.splice(0);
  return { town, holdups, joins, hears, taken, guests };
}
/** Somebody who began there, and nothing was said of it yet. */
function busy(u = SHOP, stall = -1) {
  const own = begin();
  const by = own.joins(u);
  expect(own.holdups.begins(by, u, stall)).toBe(true);
  own.hears();
  return { ...own, by };
}

describe("what is in a till", () => {
  /** The least and the most over many shops: 15% less or more than usual, and never under 250 or over 750. */
  test.each([
    ["ultra-rich", 640, 750],
    ["rich-side", 580, 750],
    ["downtown", 510, 690],
    ["leisure-coast", 460, 620],
    ["waterfront", 410, 550],
    ["airport", 410, 550],
    ["suburbs", 340, 460],
    ["parks", 310, 410],
    ["industry", 290, 390],
    ["poor-side", 260, 340],
    ["countryside", 250, 320],
  ] as const)("in %s from $%i to $%i", (zone, least, most) => {
    const house = { island: 0, index: ZONES.indexOf(zone) };
    const all = Array.from({ length: 3000 }, (_, seed) =>
      tillOf(CITY, shopOf("", { house, seed })),
    );
    expect([Math.min(...all), Math.max(...all)]).toEqual([least, most]);
    expect(all.every((much) => much % 10 === 0)).toBe(true);
  });

  test("follows from the number of the shop alone", () => {
    const all = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => tillOf(CITY, shopOf("", { seed })));
    expect(all).toEqual([390, 380, 390, 430, 420, 400, 360, 460]);
  });

  test("where nobody knows the part of town it is that of the suburbs", () => {
    for (const house of [
      { island: 0, index: 99 },
      { island: 7, index: 0 },
    ]) {
      expect(tillOf(CITY, shopOf("", { house }))).toBe(MUCH);
    }
  });
});

describe("a till that somebody can empty", () => {
  test("is where something is for sale, and no gun", () => {
    const sells = (...goods: object[]) => {
      const shop = shopOf("", { kind: { goods } });
      return hasTill(shop, shop);
    };
    expect([sells(SNACK), sells({ ...SNACK, price: 0 }, SNACK)]).toEqual([true, true]);
    expect(sells({ ...SNACK, price: 1 })).toBe(true);
    expect([sells(), sells({ ...SNACK, price: 0 }), sells(SNACK, GUN)]).toEqual([
      ...[false, false, false],
    ]);
    // Something to hit with is no gun.
    expect(sells({ ...GUN, does: "bat" })).toBe(true);
  });

  test("is on a floor of a mall, and not in another big building", () => {
    expect(hasTill(FLOOR, NORTH)).toBe(true);
    for (const what of ["hotel", "bank", "civic", "warehouse", "den"]) {
      expect(hasTill(shopOf("", { mall: { level: 0, [what]: {} } }), NORTH), what).toBe(false);
    }
  });

  test("has a number on its floor, and none on the street", () => {
    const [hall, street] = [FLOOR, SHOP].map((u) => ROOMS[u.key] as Room) as [Room, Room];
    expect([stallOf(hall, NORTH), stallOf(hall, SOUTH)]).toEqual([0, 1]);
    expect([stallOf(hall, SHOP), stallOf(street, SHOP)]).toEqual([-1, -1]);
  });
});

test("a shop is closed by its own name, and in a mall by that of the building too", () => {
  const shut = (...names: string[]) => {
    const taken = new Set(names);
    return [isShut(taken, SHOP, SHOP), isShut(taken, FLOOR, NORTH), isShut(taken, FLOOR, SOUTH)];
  };
  expect(shut()).toEqual([false, false, false]);
  expect(shut("shut:0:6")).toEqual([true, false, false]);
  expect(shut("shut:0:6:1:1")).toEqual([false, false, true]);
  // The shop on the street in that building is no part of the mall.
  expect(shut(`shut:mall:0:${suburbs}`)).toEqual([false, true, true]);
  expect(shut(`shut:mall:1:${suburbs}`, `shut:mall:0:${suburbs + 1}`)).toEqual([
    ...[false, false, false],
  ]);
});

describe("somebody begins", () => {
  test("and the shop is closed at once, and then the police hear of it before its door", () => {
    const { holdups, joins, hears } = begin();
    const by = joins();
    expect(holdups.begins(by, SHOP, -1)).toBe(true);
    expect(hears()).toEqual([
      ["take", "shut:0:6", 100, 200],
      ["heldUp", by, expect.closeTo(102.4, 9), expect.closeTo(200.7, 9)],
    ]);
    // Nobody can do it again there.
    expect([holdups.begins(by, SHOP, -1), holdups.begins(joins(), SHOP, -1)]).toEqual([
      ...[false, false],
    ]);
    expect(hears()).toEqual([]);
  });

  test("less than four metres from the till, on every side of it", () => {
    const may = (a: number, b: number) => {
      const { holdups, joins } = begin();
      return holdups.begins(joins(SHOP, a, b), SHOP, -1);
    };
    expect([may(6.99, 5), may(-0.99, 5), may(3, 8.99), may(3, 1.01)]).toEqual([
      ...[true, true, true, true],
    ]);
    expect([may(7.01, 5), may(-1.01, 5), may(3, 9.01), may(3, 0.99)]).toEqual([
      ...[false, false, false, false],
    ]);
    expect([may(5.8, 7.8), may(5.9, 7.9)]).toEqual([true, false]);
  });

  test("with a gun, on their feet, and while they are here", () => {
    for (const not of [{ threat: 1 }, { threat: 0 }, { helpless: true }, { gone: true }]) {
      const { holdups, joins, hears } = begin();
      const by = Object.assign(joins(), not);
      expect(holdups.begins(by, SHOP, -1), JSON.stringify(not)).toBe(false);
      expect(hears()).toEqual([]);
    }
  });

  test("at the till of that shop in a mall, and only that one is closed", () => {
    const { holdups, joins, hears } = begin();
    const [by, other] = [joins(FLOOR), joins(FLOOR, 33, 5)];
    // They stand at the till of another one.
    expect([holdups.begins(by, FLOOR, 1), holdups.begins(other, FLOOR, 0)]).toEqual([
      ...[false, false],
    ]);
    expect(hears()).toEqual([]);
    expect(holdups.begins(by, FLOOR, 0)).toBe(true);
    expect(hears()).toEqual([
      ["take", "shut:0:6:1:0", 310, 200],
      // Before the door of the floor, and not of that shop.
      ["heldUp", by, expect.closeTo(303.6, 9), expect.closeTo(202.3, 9)],
    ]);
    expect(holdups.begins(other, FLOOR, 1)).toBe(true);
    expect([holdups.isBusy(by, NORTH.key), holdups.isBusy(other, SOUTH.key)]).toEqual([
      ...[true, true],
    ]);
  });

  test("not in a shop that is not there, or that has no till", () => {
    const { holdups, joins, hears } = begin();
    expect([
      holdups.begins(joins(FLOOR), FLOOR, 2),
      // On the street there is no shop with a number.
      holdups.begins(joins(), SHOP, 0),
      // The floor of a mall sells something itself here, but nobody pays at a till of its own.
      holdups.begins(joins(FLOOR), FLOOR, -1),
      holdups.begins(joins(), shopOf(SHOP.key, { kind: { goods: [] } }), -1),
    ]).toEqual([false, false, false, false]);
    expect(hears()).toEqual([]);
  });

  test("and is busy there and nowhere else, until they let go", () => {
    const { holdups, by, joins } = busy();
    expect([holdups.isBusy(by, SHOP.key), holdups.isBusy(by, NORTH.key)]).toEqual([true, false]);
    expect(holdups.isBusy(joins(), SHOP.key)).toBe(false);
    holdups.ends(by, 1);
    expect(holdups.isBusy(by, SHOP.key)).toBe(false);
  });
});

describe("somebody lets go", () => {
  /** What they get for this part, so many seconds after they began. */
  const gets = (part: number, seconds: number) => {
    const { town, holdups, by, hears } = busy();
    town.now += seconds;
    const got = holdups.ends(by, part);
    return { got, said: hears(), by };
  };

  test("and has that part of the till, where they stand", () => {
    const { got, said, by } = gets(0.5, 20);
    expect(got).toEqual({ shop: SHOP, much: Math.round(MUCH / 2) });
    expect(said).toEqual([["earn", by, Math.round(MUCH / 2), by.hero.x, by.hero.y]]);
    expect([gets(1, 20).got?.much, gets(1.2, 20).got?.much]).toEqual([MUCH, MUCH]);
  });

  test("but no more than two of them could have by then, with a second for the connection", () => {
    const much = (seconds: number) => gets(1, seconds).got?.much;
    expect([much(0), much(1.25), much(3.4)]).toEqual([
      ...[Math.round(MUCH / 4.5), Math.round(MUCH / 2), Math.round((MUCH * 4.4) / 4.5)],
    ]);
    expect([much(3.5), much(60)]).toEqual([MUCH, MUCH]);
  });

  test("with a dollar or with nothing", () => {
    expect(gets(1 / MUCH, 20).got?.much).toBe(1);
    for (const part of [0, -1, 0.4 / MUCH])
      expect(gets(part, 20)).toMatchObject({ got: null, said: [] });
  });

  test("once, and only who began", () => {
    const { town, holdups, by, joins, hears } = busy();
    town.now += 20;
    expect(holdups.ends(joins(), 1)).toBeNull();
    expect(holdups.ends(by, 1)?.much).toBe(MUCH);
    hears();
    expect([holdups.ends(by, 1), hears()]).toEqual([null, []]);
  });

  test("with nothing when they fell or are gone, and then it is over as well", () => {
    for (const not of [{ helpless: true }, { gone: true }]) {
      const { town, holdups, by, hears } = busy(FLOOR, 0);
      town.now += 20;
      Object.assign(by, not);
      expect([holdups.ends(by, 1), hears()]).toEqual([null, []]);
      Object.assign(by, { helpless: false, gone: false });
      expect([holdups.ends(by, 1), hears()]).toEqual([null, []]);
    }
  });

  test("and then the whole mall is closed, also when they got nothing, but who is busy can finish", () => {
    const { town, holdups, by, joins, hears, taken } = busy(FLOOR, 0);
    const other = joins(FLOOR, 33, 5);
    holdups.begins(other, FLOOR, 1);
    hears();
    town.now += 20;
    const mall = ["take", `shut:mall:0:${suburbs}`, 300, 200];
    expect(holdups.ends(by, 0)).toBeNull();
    expect(hears()).toEqual([mall]);
    expect(isShut(taken, FLOOR, shopOf("another"))).toBe(true);
    town.now += 20;
    expect(holdups.ends(other, 1)).toEqual({ shop: SOUTH, much: SOUTHS });
    // It was closed already.
    expect(hears()).toEqual([["earn", other, SOUTHS, other.hero.x, other.hero.y]]);
    // Ten minutes after the last one of them it opens, and not after the first.
    const back = (now: number) => {
      town.now = now;
      holdups.step(1);
      return hears().map(([, name]) => name);
    };
    expect(back(670)).toEqual(["back:shut:0:6:1:0", "back:shut:0:6:1:1"]);
    expect(back(690)).toEqual([`back:${mall[1]}`]);
    // And the first one would have had their own.
    const again = busy(FLOOR, 0);
    again.town.now += 20;
    expect(again.holdups.ends(again.by, 1)).toEqual({ shop: NORTH, much: NORTHS });
  });
});

/** Who plays alone has no page, so what they do goes straight to the town. */
test("somebody alone holds up that shop of the mall, and has what they had when they let go", () => {
  const { town, holdups, joins, hears } = begin();
  const by = joins(FLOOR);
  holdups.holdsUp(by, FLOOR, 0);
  expect(hears().map(([what, key]) => [what, key])).toEqual([
    ["take", "shut:0:6:1:0"],
    ["heldUp", by],
  ]);
  expect(holdups.isBusy(by, NORTH.key)).toBe(true);
  town.now += 20;
  holdups.letsTillGo(by, 0.5);
  expect(hears().at(-1)).toEqual(["earn", by, NORTHS / 2, by.hero.x, by.hero.y]);
  expect(holdups.isBusy(by, NORTH.key)).toBe(false);
});

describe("a step", () => {
  test("forgets who is not here any more, and who walked out", () => {
    const { holdups, by, guests } = busy();
    const isBusy = () => {
      holdups.step(0.1);
      return holdups.isBusy(by, SHOP.key);
    };
    by.shop = 1;
    expect(isBusy()).toBe(true);
    by.shop = 0;
    expect(isBusy()).toBe(false);
    by.shop = 1;
    expect(isBusy()).toBe(false);

    const second = busy();
    second.guests.splice(0);
    second.holdups.step(0.1);
    expect(second.holdups.isBusy(second.by, SHOP.key)).toBe(false);
    expect(guests).toEqual([by]);
  });

  test("opens a shop again after ten minutes, once, and then somebody can empty it again", () => {
    const { town, holdups, by, hears } = busy();
    holdups.ends(by, 0);
    const at = (now: number) => {
      town.now = now;
      holdups.step(1);
      return hears();
    };
    expect([at(51), at(649.99)]).toEqual([[], []]);
    expect(holdups.begins(by, SHOP, -1)).toBe(false);
    expect(at(650)).toEqual([["gone", "back:shut:0:6", 100, 200]]);
    expect([at(651), at(1500)]).toEqual([[], []]);
    expect(holdups.begins(by, SHOP, -1)).toBe(true);
    town.now += 20;
    expect(holdups.ends(by, 1)?.much).toBe(MUCH);
  });

  test("opens the mall ten minutes after they let go, and that shop ten minutes after they began", () => {
    const { town, holdups, by, hears } = busy(FLOOR, 0);
    town.now += 20;
    holdups.ends(by, 1);
    hears();
    const at = (now: number) => {
      town.now = now;
      holdups.step(1);
      return hears();
    };
    expect(at(650)).toEqual([["gone", "back:shut:0:6:1:0", 310, 200]]);
    expect(at(669.99)).toEqual([]);
    expect(at(670)).toEqual([["gone", `back:shut:mall:0:${suburbs}`, 300, 200]]);
  });

  test("looks once a second", () => {
    const { town, holdups, hears } = busy();
    holdups.step(0.25);
    town.now = 700;
    const looks = [0.25, 0.25, 0.25, 0.25, 0.25].map((dt) => {
      holdups.step(dt);
      return hears().length;
    });
    expect(looks).toEqual([0, 0, 0, 1, 0]);
  });

  test("opens nothing as long as there are days: those make it whole again", () => {
    const { town, holdups, hears } = busy();
    town.now = 700;
    for (const quota of [0, 500]) {
      town.systems.jobs.quota = quota;
      holdups.step(5);
      expect(hears()).toEqual([]);
    }
    town.systems.jobs.quota = null;
    holdups.step(5);
    expect(hears()).toHaveLength(1);
  });

  test("opens what was closed in a save ten minutes after that was loaded, and nothing else of it", () => {
    const { town, holdups, hears } = begin();
    holdups.wasShut("shut:0:9", 7, 8);
    holdups.wasShut("fence:0:9", 7, 8);
    const at = (now: number) => {
      town.now = now;
      holdups.step(1);
      return hears();
    };
    expect([at(60), at(649.99)]).toEqual([[], []]);
    expect([at(650), at(651)]).toEqual([[["gone", "back:shut:0:9", 7, 8]], []]);
  });
});
