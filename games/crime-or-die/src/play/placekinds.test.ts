/**
 * Every kind of place in the lists of the phone: what its group says, in which order the groups stand, where such a place is, and how
 * the cheat gets there. Those last two are not the same for every kind, and that has to stay so.
 *
 * Nobody plays here. Somebody only answers, see `testasked.ts`, so every kind is there at once. In a real city: `places.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { VENDORS } from "../shops/carts";
import { SHOP_KINDS } from "../shops/kinds";
import { GROUPS } from "../shops/sorts";
import type { PlaceGroup } from "./placepart";
import { KINDS, movingOf, placesOf, shipsOf, spotOf, teleport } from "./places";
import { type Answer, Asked } from "./testasked";

/** A building with its left corner at `x, y`, and its front along the x. */
const unit = (key: string, x: number, y: number, mall: object = {}) => ({
  ...{ key, title: { name: `The ${key}` }, x, y, ux: 1, uy: 0, wide: 10 },
  mall: { levels: 2, ...mall },
});
const civic = (id: string) => ({ civic: { site: { id, plans: [[]] } } });
/** Where every question about one place ends up, so it shows which one was asked. */
const at = (what: string) => (id: unknown) => ({ x: 0, y: 0, by: `${what} ${id}` });

/** One of everything, and more where the list has a limit or an order. They stand at 0, 0. */
const EVERYTHING: readonly Answer[] = [
  ["hero", { x: 0, y: 0 }],
  [
    "friends",
    [
      { id: "b", name: "Bo", x: 300, y: 0 },
      { id: "a", name: "Ann", x: 30, y: 40 },
    ],
  ],
  [
    "town.systems.finds.marks",
    [
      { id: 1, x: 500, y: 0, much: 1200, mine: false },
      { id: 2, x: 200, y: 0, much: 50, mine: true },
      { id: 3, x: 0, y: 100, much: 70, mine: true },
      { id: 4, x: 0, y: 90, much: 80, mine: false },
    ],
  ],
  [
    "ownCars",
    [
      { place: 0, name: "merrow", x: 100, y: 0 },
      { place: 2, name: "army-tank", x: 0, y: 1500 },
    ],
  ],
  ["ownBoat", { name: "bobber", x: 0, y: 310 }],
  [
    "landings",
    [
      { n: 0, to: "Gull Island", x: 900, y: 0 },
      { n: 1, to: "Vesper", x: 210, y: 0 },
    ],
  ],
  [
    "hits",
    [
      { kind: "store", state: "new", x: 60, y: 0, name: "Corner Shop" },
      { kind: "escape", state: "new", x: 70, y: 0 },
      { kind: "supply", state: "on", x: 1, y: 1, to: [80, 0], name: "The Kiosk" },
    ],
  ],
  [
    "givers",
    [
      { id: "slow-money", name: "Ann", x: 120, y: 0, dx: 0, dy: 1 },
      { id: "snow-day", name: "Bo", x: 130, y: 0, dx: 1, dy: 0 },
    ],
  ],
  ["wanted", [{ name: "bobber", area: "Docks", x: 0, y: 140 }]],
  ["dens", [unit("den", 0, 150)]],
  ["banks", [1, 2, 3, 4, 5].map((n) => unit(`bank ${n}`, 0, n * 100))],
  ["marinas", [1, 2, 3, 4].map((n) => ({ n, name: `Marina ${n}`, left: n + 5, far: n * 10 }))],
  ["boats()", [{ key: "c:12", label: "Dinghy", x: 160, y: 0 }]],
  ["hospitals", [unit("hospital", 0, 170, civic("hospital"))]],
  ["stations", [unit("station", 0, 180, civic("police"))]],
  [
    "prisons",
    [unit("cells", 0, 190, civic("prison")), unit("lodge", 0, 200, civic("prison-gate"))],
  ],
  ["malls", [unit("mall:1", 0, 0, { levels: 3 }), unit("mall:2", 0, 0, { levels: 1 })]],
  ["hotels", [unit("mall:3", 0, 0, { levels: undefined })]],
  ["railway", true],
  // It counts from four metres before the gate: so the first two are not a whole kilometre away.
  ["warehouses", [1, 2, 3, 4, 5].map((n) => unit(`hall ${n}`, -5, 996 + n))],
  [
    "cargoShips",
    [
      { id: "s1", x: 0, y: 0, far: 400 },
      { id: "s7", x: 0, y: 0, far: 500 },
      { id: "s8", x: 0, y: 0, far: 1600 },
      { id: "s9", x: 0, y: 0, far: 1700 },
    ],
  ],
  ["travels", { closest: (system: string, x: number, y: number) => ({ x, y, by: system }) }],
  ["closestDealer()", at("closestDealer")],
  ["boatAt()", at("boatAt")],
  // Each at a spot of its own: who goes there is only told that.
  ["marinaAt()", (n: unknown) => ({ x: n, y: 0, by: `marinaAt ${typeof n} ${n}` })],
  ["airportSpot()", at("airportSpot")],
  ["cartSpot()", at("cartSpot")],
  ["mallDoor()", at("mallDoor")],
  ["shopDoor()", at("shopDoor")],
];
const somebody = (...more: readonly Answer[]) => new Asked(...EVERYTHING, ...more);
const asLines = (groups: readonly PlaceGroup[]) =>
  Object.fromEntries(
    groups.map(({ name, places }) => [
      name,
      places.map((p) => [p.id, p.name, ...(p.sort === undefined ? [] : [p.sort])].join(" | ")),
    ]),
  );
const [GUNS, ...SHOPS] = GROUPS.map(([name]) => name);

describe("the list", () => {
  const { world } = somebody();

  test("the groups, from top to bottom", () => {
    expect(placesOf(world).map((g) => g.name)).toEqual([
      ...["Your cars", "Your boat", "Ferry, for you and your car", "Your hit list"],
      ...["Jobs of today", "Wanted cars", "Safehouses", "Closest banks", "Boats", "Hospitals"],
      ...["Police stations", "Prison", "Malls", "Closest hotels", GUNS, "Closest stop"],
      ...["Sell what you stole", "Closest warehouses", ...SHOPS, "Food carts"],
    ]);
  });

  test("what is in each of them", () => {
    const all = asLines(placesOf(world));
    for (const name of [...GROUPS.map(([own]) => own), "Food carts"]) delete all[name];
    expect(all).toEqual({
      "Your cars": ["own-0 | merrow | 100 m", "own-2 | army-tank | 1.5 km"],
      "Your boat": ["own-boat | bobber | 310 m"],
      "Ferry, for you and your car": [
        ...["ferry-1 | Ferry to Vesper | 210 m", "ferry-0 | Ferry to Gull Island | 900 m"],
      ],
      // The number is that of the list, also behind one that has no place.
      "Your hit list": ["hit-0 | Corner Shop | 60 m", "hit-2 | The Kiosk | 80 m"],
      "Jobs of today": [
        "giver-slow-money | Ann: Slow Money | 120 m",
        "giver-snow-day | Bo: Snow Day | 130 m",
      ],
      "Wanted cars": ["wanted-bobber | Bobber | Docks, 140 m"],
      Safehouses: ["den | The den | 150 m"],
      "Closest banks": [1, 2, 3, 4].map((n) => `bank ${n} | The bank ${n} | ${n}00 m`),
      Boats: [
        ...["marina-1 | Marina 1, 6 boats | 10 m", "marina-2 | Marina 2, 7 boats | 20 m"],
        ...["marina-3 | Marina 3, 8 boats | 30 m", "boat-c:12 | Dinghy | 160 m"],
      ],
      Hospitals: ["hospital | The hospital | 170 m"],
      "Police stations": ["station | The station | 180 m"],
      Prison: ["lodge | The lodge | 200 m"],
      Malls: ["mall:1 | The mall:1 | 3 floors", "mall:2 | The mall:2 | 1 floor"],
      // As it says today for who does not know how many there are.
      "Closest hotels": ["mall:3 | The mall:3 | 1 floors"],
      "Closest stop": [
        ...["stop-bus | Bus", "stop-tram | Tram", "stop-metro | Metro"],
        ...["stop-express | Elevated train", "stop-train | Train to another island"],
        "airport | Airport",
      ],
      "Sell what you stole": [
        "buyer-chop | Closest chop shop, for cars and vans",
        "buyer-export | Export crane, for cars",
        "buyer-press | Car press, for wrecks",
        "buyer-loads | Shed for lorries and machines",
        "buyer-dock | Buyer of boats, at a pier",
      ],
      "Closest warehouses": [
        ...[1, 2].map((n) => `hall ${n} | The hall ${n} | 990 m`),
        ...[3, 4].map((n) => `hall ${n} | The hall ${n} | 1.0 km`),
      ],
    });
  });

  test("every kind of shop is in there once, by what it sells, and every cart", () => {
    const all = asLines(placesOf(world));
    const shops = GROUPS.flatMap(([name]) => all[name] ?? []);
    expect(shops).toHaveLength(new Set(shops).size);
    for (const line of shops) {
      const [id, name] = line.split(" | ");
      expect(SHOP_KINDS.find((kind) => kind.id === id)?.name, line).toBe(name);
    }
    // Those of one sort stay together, in the order of the words of that group.
    const sorts = (all[GUNS as string] ?? []).map((line) => line.split(" | ")[2]);
    expect([...new Set(sorts)]).toEqual(["Gun shop", "Army surplus"]);
    expect(sorts).toEqual([...sorts].sort().reverse());
    expect(all["Food carts"]).toEqual(VENDORS.map(({ id, name }) => `${id} | ${name}`));
  });

  test("a group with nothing in it is not there, and without a railway no train", () => {
    const nothing = EVERYTHING.filter(([, own]) => Array.isArray(own)).map(
      ([question]): Answer => [question, []],
    );
    const none = somebody(...nothing, ["boats()", []], ["ownBoat", null], ["railway", false]);
    const groups = placesOf(none.world);
    expect(groups.map((g) => g.name)).toEqual([
      ...[GUNS, "Closest stop", "Sell what you stole", ...SHOPS, "Food carts"],
    ]);
    expect(asLines(groups)["Closest stop"]).toEqual([
      ...["stop-bus | Bus", "stop-tram | Tram", "stop-metro | Metro"],
      ...["stop-express | Elevated train", "airport | Airport"],
    ]);
    expect(movingOf(none.world)).toEqual([]);
    const one = somebody(...nothing, ["friends", [{ id: "b", name: "Bo", x: 0, y: 50 }]]);
    expect(asLines(movingOf(one.world))).toEqual({ Friends: ["friend-b | Bo | 50 m"] });
  });

  test("how far it is counts from where they stand", () => {
    const [dx, dy] = [7000, 3000];
    /** The same place in a city that lies so much further. */
    const moved = (own: unknown, key = ""): unknown => {
      if (typeof own === "number") return own + (key === "x" ? dx : key === "y" ? dy : 0);
      if (Array.isArray(own)) {
        return key === "to" ? [own[0] + dx, own[1] + dy] : own.map((one) => moved(one));
      }
      if (own === null || typeof own !== "object") return own;
      return Object.fromEntries(Object.entries(own).map(([name, v]) => [name, moved(v, name)]));
    };
    const further = EVERYTHING.map(([question, own]): Answer => [question, moved(own)]);
    const there = somebody(...further).world;
    expect(there.hero).toEqual({ x: dx, y: dy });
    expect(placesOf(there)).toEqual(placesOf(world));
    expect(movingOf(there)).toEqual(movingOf(world));
  });

  test("what moves stands above it: their own bags, friends, and the bags of the others", () => {
    const groups = movingOf(world);
    expect(groups.map((g) => g.name)).toEqual(["Your bags", "Friends", "Bags of the others"]);
    expect(asLines(groups)).toEqual({
      "Your bags": ["bag-3 | Bag with $70 | 100 m", "bag-2 | Bag with $50 | 200 m"],
      Friends: ["friend-b | Bo | 300 m", "friend-a | Ann | 50 m"],
      "Bags of the others": ["bag-4 | Bag with $80 | 90 m", "bag-1 | Bag with $1,200 | 500 m"],
    });
  });

  test("ships are only in the list of the cheat", () => {
    expect(shipsOf(world)).toEqual({
      name: "Container ships",
      places: [
        { id: "ship-s1", name: "Container ship 1, on deck", sort: "400 m" },
        { id: "ship-s7", name: "Container ship 2, on deck", sort: "500 m" },
        { id: "ship-s8", name: "Container ship 3, on deck", sort: "1.6 km" },
      ],
    });
    const ids = placesOf(world).flatMap((g) => g.places.map((p) => p.id));
    expect(ids.filter((id) => id.startsWith("ship-"))).toEqual([]);
  });
});

/**
 * One of every kind: where it is, and what the cheat does. **What is not the same in both:** the spot of a giver is where they stand, and
 * the cheat puts you before them. A ship has no spot, so it is taken for a kind of shop. Whoever goes to their boat, or to a ferry,
 * can be put in the water, and everybody else is put on a pavement.
 */
const EACH: readonly (readonly [id: string, spot: object, does: string])[] = [
  ["friend-b", { x: 300, y: 0, friend: "b" }, "visitPavement(300, 0)"],
  ["bag-2", { x: 200, y: 0, bag: 2 }, "visitPavement(200, 0)"],
  ["own-boat", { name: "bobber", x: 0, y: 310 }, "visitSpot(0, 310)"],
  ["own-2", { x: 0, y: 1500 }, "visitPavement(0, 1500)"],
  ["hit-0", { x: 60, y: 0 }, "visitPavement(60, 0)"],
  ["hit-2", { x: 80, y: 0 }, "visitPavement(80, 0)"],
  ["giver-slow-money", { x: 120, y: 0 }, "visitPavement(120, 1)"],
  ["giver-snow-day", { x: 130, y: 0 }, "visitPavement(131, 0)"],
  ["wanted-bobber", { x: 0, y: 140 }, "visitPavement(0, 140)"],
  ["stop-metro", { x: 0, y: 0, by: "metro" }, 'send({"x":0,"y":0,"by":"metro"})'],
  ["buyer-press", { x: 0, y: 0, by: "closestDealer press" }, "visitDealer(press)"],
  ["boat-c:12", { x: 0, y: 0, by: "boatAt c:12" }, 'send({"x":0,"y":0,"by":"boatAt c:12"})'],
  ["marina-3", { x: 3, y: 0, by: "marinaAt number 3" }, 'send({"x":3,"y":0})'],
  ["ferry-1", { x: 210, y: 0 }, "visitSpot(210, 0)"],
  ["ship-s7", { x: 0, y: 0, by: "shopDoor ship-s7" }, "visitShip(s7)"],
  [
    "airport",
    { x: 0, y: 0, by: "airportSpot undefined" },
    'send({"x":0,"y":0,"by":"airportSpot undefined","h":0})',
  ],
  ["cart-pie", { x: 0, y: 0, by: "cartSpot cart-pie" }, "visitCart(cart-pie)"],
  ["mall:1", { x: 0, y: 0, by: "mallDoor mall:1" }, "visitMall(mall:1)"],
  // All other buildings go by the same name as in the city, and a shop by its kind.
  ["bank 1", { x: 0, y: 0, by: "shopDoor bank 1" }, "visit(bank 1)"],
  ["burger", { x: 0, y: 0, by: "shopDoor burger" }, "visit(burger)"],
  // What is gone by now is taken for one too, and there is none of that name.
  ["friend-z", { x: 0, y: 0, by: "shopDoor friend-z" }, "visit(friend-z)"],
  ["bag-9", { x: 0, y: 0, by: "shopDoor bag-9" }, "visit(bag-9)"],
  ["own-1", { x: 0, y: 0, by: "shopDoor own-1" }, "visit(own-1)"],
  ["hit-1", { x: 0, y: 0, by: "shopDoor hit-1" }, "visit(hit-1)"],
  ["hit-7", { x: 0, y: 0, by: "shopDoor hit-7" }, "visit(hit-7)"],
  [
    "giver-reality-check",
    { x: 0, y: 0, by: "shopDoor giver-reality-check" },
    "visit(giver-reality-check)",
  ],
  ["wanted-merrow", { x: 0, y: 0, by: "shopDoor wanted-merrow" }, "visit(wanted-merrow)"],
  ["ferry-7", { x: 0, y: 0, by: "shopDoor ferry-7" }, "visit(ferry-7)"],
  ["stop-boat", { x: 0, y: 0, by: "shopDoor stop-boat" }, "visit(stop-boat)"],
  ["buyer-Ann", { x: 0, y: 0, by: "shopDoor buyer-Ann" }, "visit(buyer-Ann)"],
  ["airports", { x: 0, y: 0, by: "shopDoor airports" }, "visit(airports)"],
  ["own-boats", { x: 0, y: 0, by: "shopDoor own-boats" }, "visit(own-boats)"],
];

describe("one place of it", () => {
  test.each(EACH)("%s", (id, spot, does) => {
    const me = somebody();
    expect(spotOf(me.world, id)).toEqual(spot);
    let went: unknown;
    expect(me.does(() => (went = teleport(me.world, id)))).toEqual([does]);
    expect(went).toBe(true);
  });

  test("every place in the lists is one of those, and is found again", () => {
    const { world } = somebody();
    const groups = [...movingOf(world), ...placesOf(world), shipsOf(world)];
    const ids = groups.flatMap((g) => g.places.map((p) => p.id));
    expect(ids).toHaveLength(new Set(ids).size);
    const known = EACH.map(([id]) => id.replace(/[-:].*$/, ""));
    for (const id of ids) {
      const { by } = spotOf(world, id) as { by?: string };
      if (!by?.startsWith("shopDoor") || id.startsWith("ship-")) continue;
      // A kind of shop or a building: its name begins like none of the others.
      expect(
        known.filter((begin) => id.startsWith(`${begin}-`)),
        id,
      ).toEqual([]);
    }
  });

  test("no id is that of two kinds, and no shop, cart or building is taken for something else", () => {
    const { world } = somebody();
    /** How many kinds say that this is one of theirs. */
    const takers = (id: string) =>
      KINDS.filter(({ own }) => {
        const begins = own?.begins.some((begin) => id.startsWith(begin));
        return begins && own?.find(world, id) !== undefined;
      }).length;
    for (const { id } of SHOP_KINDS) expect(takers(id), id).toBe(0);
    for (const { id } of VENDORS) expect(takers(id), id).toBe(1);
    const groups = [...movingOf(world), ...placesOf(world), shipsOf(world)];
    const listed = groups.flatMap((g) => g.places.map((p) => p.id));
    expect(listed).toContain("own-boat");
    const begins = KINDS.flatMap((kind) => kind.own?.begins ?? []);
    for (const id of listed) {
      expect(takers(id), id).toBe(begins.some((begin) => id.startsWith(begin)) ? 1 : 0);
    }
  });

  test("every kind that somebody wrote stands in one of the lists, once", () => {
    const files: Readonly<Record<string, object>> = import.meta.glob(
      ["./places/*.ts", "../features/*/places.ts"],
      { eager: true },
    ) as never;
    const kinds = Object.entries(files).flatMap(([file, all]) =>
      Object.entries(all).flatMap(([name, own]) =>
        // The shops are a row of them.
        [own].flat().map((kind) => [`${name} of ${file}`, kind] as const),
      ),
    );
    for (const [name, kind] of kinds) {
      expect(KINDS.filter((one) => one === kind).length, `${name}, in the lists`).toBe(1);
    }
    expect(kinds).toHaveLength(KINDS.length);
  });

  test("without a boat of their own, and on a map without lines", () => {
    const me = somebody(["ownBoat", null], ["travels", null]);
    expect(spotOf(me.world, "own-boat")).toBeNull();
    expect(me.does(() => expect(teleport(me.world, "own-boat")).toBe(false))).toEqual([]);
    expect(spotOf(me.world, "stop-bus")).toBeNull();
  });
});
