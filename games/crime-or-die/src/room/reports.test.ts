/**
 * What somebody does on their own page, all the way to the owner's device: which report the page really sends, and with what the town
 * there does it over. Every number is another one, so two that change places on either side show.
 *
 * Both are out at sea in a small city that was made by hand. The page knows the cars and the people of a real message from that town.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hang } from "../drive/car";
import { type Rgb, vehicleOf } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import { numberOfArm } from "../people/arms";
import { FOLK, type Kind } from "../people/folk";
import type { Loose } from "../play/loose";
import type { Kerb } from "../play/nearby";
import type { Shove } from "../play/shove";
import type { Drop } from "../play/supplies";
import { Town } from "../play/town";
import type { Cart } from "../shops/carts";
import type { Unit } from "../shops/units";
import { Body, type Service } from "../traffic/flow";
import { Walker } from "../traffic/people";
import type { Plank } from "../traffic/planks";
import { LiveCity, type Visitor } from "./city";
import { game, type Head } from "./game";
import type { Mirror } from "./mirror";
import packets from "./packets.json";
import { type Frame, RoomPage } from "./page";
import { Tempo } from "./tempo";
import { folkLook, pierCity } from "./testnear";
import { Page } from "./testroom";
import {
  type Controls,
  NEUTRAL,
  type Pose,
  packSeats,
  parseControls,
  type Report,
  type TownEvent,
} from "./wire";

const SETTINGS = { ...defaults(), traffic: 0, walkers: 0, "day-length": 0, weather: "clear" };
const SEA = { x: 3000, y: 2000 };
const city = withQuays(pierCity(SEA.x + 30, SEA.y));
const RED: Rgb = [200, 60, 50];

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
const near = (dx: number, dy: number) => ({ x: SEA.x + dx, y: SEA.y + dy });

/** The number of "0:12", see `lists.test.ts`. */
const SHOP = 4175962616;
const unit = {
  ...{ key: "0:12", ...near(-5, -5), ux: 1, uy: 0, wide: 10, deep: 10, seed: 1, face: "front" },
  title: { name: "Guns" },
} as unknown as Unit;
const thing = (key: string, more: Partial<Kerb> = {}): Kerb => ({
  ...{ key, ...near(2, 1), dx: 1, dy: 0, dice: 0.5, zone: "downtown", what: "loose", h: 0 },
  ...more,
});
const LAMP = thing("thing:22");
const TREE = thing("thing:23", { what: "tree" });
const CRATE = thing("thing:24");
const BOAT = thing("thing:28", { what: "car" });
/** Where somebody buys cars. */
const PAD = { what: "press" } as never;
const CART = { key: "cart:25", ...near(3, 1), dx: 1, dy: 0, seed: 1, vendor: {} } as Cart;
const FENCE = { key: "fence:26", ...near(4, 1), kind: { name: "boards" } };

/** What the owner's device does with what comes in, and where it finds the safehouse of somebody. Private there. */
interface Inner {
  hear(v: Visitor, r: Report): void;
  take(v: Visitor, c: Controls): void;
  denOf(v: Visitor): Unit | null;
}
const inner = (live: LiveCity) => live as unknown as Inner;

/** The town with some cars and somebody on the street, and the page of Ann that just heard of all that. */
function open() {
  const live = new LiveCity(city, SETTINGS, 100);
  const { town, flow } = live;
  live.seats = ["ann", "bo"];
  const [ann, bo] = [live.join("ann"), live.join("bo")];
  Object.assign(ann.hero, SEA);
  Object.assign(bo.hero, near(6, 0));
  // Numbers 1 to 4.
  for (const [name, dx, dy] of [
    ...([["cab", 8, 8] as const, ["merrow", 20, 8] as const] as const),
    ...([["splashback", 8, 20] as const, ["goliard", -20, 9] as const] as const),
  ]) {
    town.free(vehicleOf(name), RED, 0.5, SEA.x + dx, SEA.y + dy, 1).driven = false;
  }
  const own = (id: number) => must(town.loose.find((c) => c.id === id));
  // Bo drives the second one.
  bo.hero.car = own(2);
  town.leaveAgain({ id: 5, kind: "box", ...near(-20, 30), dir: 0 });
  const look = folkLook(FOLK[0] as Kind);
  const walker = new Walker(5, look, null as never, 0, null, 0, null as never);
  Object.assign(walker, near(3, -2));
  flow.people.walkers.push(walker);
  const tram = new Body(-3001, "tram", 20, 2.4, 0.5);
  Object.assign(tram, { ...near(-9, 0), service: { id: 2 } as Service, leg: 0 });
  flow.bodies.push(tram);

  const page = new Page("ann", city);
  page.hears(100, 100, must(live.message("ann")), packSeats([null, null]), []);
  page.flow.advance(100, { x0: SEA.x - 60, y0: SEA.y - 40, x1: SEA.x + 60, y1: SEA.y + 40 });
  town.events.length = 0;
  // They have everything there is, and Bo cannot get up.
  ann.gear = ann.gear.map(() => 9);
  town.friendlyFire = true;
  const pose = { ...SEA, h: 0, z: 0, dir: 0, v: 0, state: "walk", shop: 0 };
  ann.pose = { ...pose, health: 100, armour: 0, left: 0, arm: numberOfArm("smg") } as Pose;
  bo.pose = { ...ann.pose, ...near(1, 0), state: "down" };
  Object.assign(bo.hero, near(1, 0));
  Object.assign(ann.near, { kerbs: [LAMP, TREE, CRATE], carts: [CART], panels: [FENCE] });
  vi.spyOn(town.stands, "unitOf").mockReturnValue(unit);
  vi.spyOn(town.stands, "unitsNear").mockReturnValue([unit]);
  vi.spyOn(inner(live), "denOf").mockReturnValue(unit);

  const { mirror, me } = page;
  const car = (id: number) => must(mirror.numbered(id));
  const says = () => mirror.controls([60, 40]);
  /** As it comes in there: text that was checked. */
  const comes = () => must(parseControls(JSON.parse(JSON.stringify(says()))));
  return { live, town, ann, bo, own, page, mirror, me, car, says, comes, walker, tram };
}
type Both = ReturnType<typeof open>;

/** What a call was about, by name: cars, people and things are other objects on every device. */
function named({ town, walker, tram, ann, bo }: Both, v: unknown): unknown {
  if (v === ann || v === bo) return (v as Visitor).id;
  if (v === walker) return "walker";
  if (v === tram) return "tram";
  if (town.loose.includes(v as Loose)) return `c:${(v as Loose).id}`;
  if (v !== null && typeof v === "object" && "key" in v) return v.key;
  return v;
}
/** The one on the pavement, on the page. */
const somebody = ({ mirror }: Both) => must(mirror.flow.people.walkers[0]);

const SHOVE: Shove = { vx: 3, vy: 4, hurts: true, burns: false };
/** A shop with enough people in it. */
const indoors = {
  ...{ id: SHOP, toMap: () => [SEA.x, SEA.y], wayOnMap: () => [1, 0], heightOf: () => 0 },
  ...{ floor() {}, stagger() {} },
  people: Array.from({ length: 6 }, () => ({ down: 0, a: 1, b: 1, look: { kind: FOLK[0] } })),
} as never;

interface Row {
  does: (m: Mirror, o: Both) => unknown;
  sends: Report;
  /** What the town does because of it, and with what. */
  town?: [method: string, ...args: unknown[]];
  /** How it is there before that. */
  when?: (o: Both) => void;
}
const inShop = ({ ann }: Both) => Object.assign(must(ann.pose), { shop: SHOP });
const LINES = [
  { a: 1.5, b: 2.5, way: 3.5 },
  { a: 4.5, b: 5.5, way: 6.5 },
];
const MUZZLE = { x: 3001, y: 2002, h: 1.5, dir: 0.5 };

const ROWS: Row[] = [
  // --- Cars ---
  {
    does: (m, { car, me }) => m.dent(car(1), 12, 3, 4, me),
    sends: ["dent", "c:1", 12, 3, 4],
    town: ["dent", "c:1", 12, 3, 4, "ann"],
  },
  {
    does: (m, { car, me }) => m.shove(car(1), 3, 4, me),
    sends: ["shove", "c:1", 3, 4],
    town: ["shove", "c:1", 3, 4, "ann"],
  },
  {
    does: (m, { car, me }) => m.shootsInto(car(1), LINES, me),
    sends: ["seat", "c:1", [1.5, 2.5, 3.5, 4.5, 5.5, 6.5]],
    town: ["shootsInto", "c:1", LINES, "ann"],
  },
  {
    does: (m, { car, me }) => m.board(me, car(1)),
    sends: ["in", "c:1"],
    town: ["board", "ann", "c:1"],
  },
  {
    does: (m, { car, me }) => m.rideAlong(me, car(1)),
    sends: ["along", "c:1"],
    town: ["rideAlong", "ann", "c:1"],
  },
  { does: (m, { car }) => m.mend(car(1)), sends: ["mend", "c:1"], town: ["mend", "c:1"] },
  {
    does: (m, { car }) => m.respray(car(1), [7, 8, 9]),
    sends: ["paint", "c:1", [7, 8, 9]],
    town: ["respray", "c:1", [7, 8, 9]],
  },
  {
    does: (m, { me }) => m.jumped(me, 2.3),
    sends: ["jump", 23],
    town: ["jumped", "ann", 2.3],
    when: ({ ann, own }) => Object.assign(ann.hero, { car: own(1) }),
  },
  {
    does: (m, { car }) => {
      hang(car(1), "box", 0);
      m.uncouple(car(1));
    },
    sends: ["drop"],
    town: ["uncouple", "c:1"],
    when: ({ ann, own }) => Object.assign(ann.hero, { car: own(1) }),
  },
  {
    does: (m, { car, me }) => m.unboxes(me, car(1)),
    sends: ["unbox", "c:1"],
    town: ["unboxes", "ann", "c:1"],
    when: ({ ann, own }) => Object.assign(ann.hero, { car: own(3) }),
  },
  {
    does: (m, { car, me }) => m.moors(me, car(3), { x: 3008, y: 2020, rope: 5 }),
    sends: ["moor", "c:3", 5, 3008, 2020],
    town: ["moors", "ann", "c:3", { x: 3008, y: 2020, rope: 5 }],
  },
  {
    does: (m, { car, me }) => m.moors(me, car(3), null),
    sends: ["moor", "c:3", -1, 3008, 2020],
    town: ["moors", "ann", "c:3", null],
  },
  {
    does: (m, { car, me }) => m.loadsUp(me, CRATE, car(4)),
    sends: ["stock", "thing:24", "c:4"],
    town: ["loadsUp", "ann", "thing:24", "c:4"],
  },
  {
    does: (m) => m.boards(BOAT),
    sends: ["boards", "thing:28"],
    town: ["boards", "thing:28"],
    when: ({ ann }) => ann.near.kerbs.push(BOAT),
  },
  {
    does: (m, { car }) => {
      // There is no buyer out at sea, so the page only thinks that somebody pays.
      const pays = vi.spyOn(Town.prototype, "sell").mockReturnValue(1500);
      m.sell(car(1), PAD);
      pays.mockRestore();
    },
    sends: ["sell"],
    town: ["sell", "c:1", PAD],
    when: ({ ann, own, town }) => {
      Object.assign(ann.hero, { car: own(1) });
      vi.spyOn(town.dealers, "at").mockReturnValue(PAD);
      vi.spyOn(town, "unloads").mockReturnValue(null);
    },
  },
  // --- People and trams ---
  {
    does: (m, o) => m.runDown(somebody(o), 13, 14, o.me, true),
    sends: ["run", 2, 13, 14, true],
    town: ["runDown", "walker", 13, 14, "ann", true],
  },
  {
    does: (m, o) => m.knockDown(somebody(o), 13, 14, false),
    sends: ["push", 2, 13, 14, false],
    town: ["knockDown", "walker", 13, 14, false],
  },
  {
    does: (m, o) => m.punch(somebody(o), 12, 3, 4, o.me, true),
    sends: ["punch", 2, 12, 3, 4, true],
    town: ["punch", "walker", 12, 3, 4, "ann", true],
  },
  {
    does: (m, o) => m.torch(somebody(o), 3, 4, o.me),
    sends: ["torch", 2, 3, 4],
    town: ["torch", "walker", 3, 4, "ann"],
  },
  {
    does: (m) => m.batter(must(m.flow.bodies[0]), 7),
    sends: ["batter", "b:1", 7],
    town: ["batter", "tram", 7, "ann", SEA.x, SEA.y],
  },
  // --- Things ---
  {
    does: (m) => m.smash(LAMP, 3, 4),
    sends: ["smash", "thing:22", 3, 4],
    town: ["smash", "thing:22", 3, 4, "ann"],
  },
  {
    does: (m) => m.trample(CART, 3, 4),
    sends: ["cart", "cart:25", 3, 4],
    town: ["trample", "cart:25", 3, 4, "ann"],
  },
  {
    does: (m) => m.tearDown("fence:26", 3004, 2001, 3, 4, "boards"),
    sends: ["panel", "fence:26", 3, 4],
    town: ["tearDown", "fence:26", 3004, 2001, 3, 4, "boards", "ann"],
  },
  {
    does: (m, { me }) => m.splinter({ key: "pier:0:0:0:0" } as Plank, 3, 4, me),
    sends: ["panel", "pier:0:0:0:0", 3, 4],
    town: ["splinter", "pier:0:0:0:0", 3, 4, "ann"],
    when: ({ ann, own }) => {
      Object.assign(ann.hero, { car: own(3) });
      Object.assign(own(3), near(30, 5));
    },
  },
  {
    does: (m) => m.tearDown("glass:0:12:3", 3001, 2002, 3, 4, "glass"),
    sends: ["glass", "glass:0:12:3", 3001, 2002, 3, 4],
    town: ["tearDown", "glass:0:12:3", 3001, 2002, 3, 4, "glass", "ann"],
  },
  { does: (m) => m.light(TREE), sends: ["light", "thing:23"], town: ["light", "thing:23"] },
  {
    does: (m) => m.kindles(3001, 2002),
    sends: ["kindle", 3001, 2002],
    // How high they stand, and in which shop.
    town: ["kindles", 3001, 2002, 0.5, 0, "ann"],
    when: ({ ann }) => {
      Object.assign(must(ann.pose), { arm: numberOfArm("flamer") });
      ann.hero.h = 0.5;
    },
  },
  {
    does: (m, { me }) => m.launch(me, 5, MUZZLE, 9),
    sends: ["launch", 5, 3001, 2002, 1.5, 0.5, 9],
    town: ["launch", "ann", 5, MUZZLE, 9, false],
  },
  {
    does: (m) => m.hitAir(7),
    sends: ["air", 7],
    town: ["hitAir", 7, "ann"],
    when: ({ town }) => vi.spyOn(town, "flying", "get").mockReturnValue(near(1, 1) as never),
  },
  // --- What they have ---
  {
    does: (m, { me }) => m.leaveBag(me, 1, 3001, 2002, true),
    sends: ["bag", 3001, 2002, true],
    town: ["leaveBag", "ann", 250, 3001, 2002],
  },
  {
    does: (m, { me }) => m.grab(me, { id: 41 } as Drop),
    sends: ["grab", 41],
    town: ["supplies.grab", "ann", 41],
  },
  { does: (m) => m.pay(12.4), sends: ["pay", 12] },
  { does: (m) => m.spends(13.4), sends: ["spend", 13] },
  { does: (m) => m.lose(14.4), sends: ["lose", 14] },
  { does: (m) => m.deposit(), sends: ["bank"] },
  // --- In a shop ---
  {
    does: (m, { me }) => m.brawl(indoors, 5, 12, SHOVE, me),
    sends: ["inside", SHOP, 5, 12, 3, 4, true, false, "office"],
    town: ["tally", SHOP, 5, 12, "ann", { who: "office", hurts: true }],
    when: inShop,
  },
  {
    does: (m, { me }) =>
      m.leaves(me, { id: SHOP } as never, { door: 1, who: 2, trip: 3, haste: "runs" }),
    sends: ["leaves", SHOP, 1, 2, 3, 1],
    town: ["callers.leaves", "ann", "0:12", { door: 1, who: 2, trip: 3, haste: "runs" }],
  },
  {
    does: (m, { me }) => m.holdsUp(me, unit, 3),
    sends: ["holdup", SHOP, 3],
    town: ["holdups.begins", "ann", "0:12", 3],
    when: inShop,
  },
  {
    does: (m, { me }) => m.letsTillGo(me, 0.456),
    sends: ["till", 46],
    town: ["holdups.ends", "ann", 0.46],
  },
  {
    does: (m, { me }) => m.opensRoom(me, unit, 412, true),
    sends: ["door", SHOP, 412, true],
    town: ["opensRoom", "ann", "0:12", 412, true],
    when: inShop,
  },
  {
    does: (m, { me }) => m.searchesRoom(me, unit, 412),
    sends: ["search", SHOP, 412],
    town: ["searchesRoom", "ann", "0:12", 412],
    when: inShop,
  },
  {
    does: (m, { me }) => m.liftGate(me, unit),
    sends: ["gate", SHOP],
    town: ["liftGate", "ann", "0:12"],
  },
  {
    does: (m, { me }) => m.sitDown(me, { place: { n: 6 }, stool: 2 } as never),
    sends: ["sit", 0, 6, 2],
    town: ["casinos.sit", "ann", "0:12", 6, 2],
  },
  { does: (m) => m.standUp(), sends: ["rise"], town: ["casinos.stand", "ann"] },
  {
    does: (m, { me }) => m.bets(me, 11, 25),
    sends: ["bet", 11, 25],
    town: ["casinos.ask", "ann", 11, 25],
  },
  {
    does: (m, { me }) => m.throwsDice(me, 3, [1.5, 2.5, 7]),
    sends: ["dice", 3, [1.5, 2.5, 7]],
    town: ["casinos.throws", "ann", 3, [1.5, 2.5, 7]],
  },
  { does: (m) => m.cough(), sends: ["cough"], town: ["cough", "ann"] },
  // --- Jobs, races and the police ---
  {
    does: (m, { me }) => m.jobDoes(me, "take", true),
    sends: ["job", 2, true],
    town: ["jobDoes", "ann", "take", true],
  },
  {
    does: (m, { me }) => m.asksRace(me, "clock"),
    sends: ["race", 1],
    town: ["asksRace", "ann", "clock"],
  },
  {
    does: (m, { me }) => m.suspects(me, 4),
    sends: ["wanted", 4],
    town: ["suspects", "ann", 4],
    when: inShop,
  },
  { does: (m) => m.caught(), sends: ["caught"], town: ["caught", "ann"], when: inShop },
  { does: (m) => m.yields(), sends: ["yield"] },
  { does: (m) => m.ends("drown"), sends: ["end", 15] },
  { does: (m) => m.asksStats(), sends: ["stats"] },
];
/** Those that have a test of their own below. */
const OTHERS: Report[0][] = [
  ...(["out", "off", "hit", "ram", "strike", "scald", "help", "rob", "look"] as const),
  ...(["better", "garage", "pull", "hook"] as const),
];

describe("a report", () => {
  test.each(ROWS.map((row) => [JSON.stringify(row.sends), row] as const))("%s", (_, row) => {
    const both = open();
    const { live, town, ann, mirror, comes } = both;
    row.when?.(both);
    row.does(mirror, both);
    const { r } = comes();
    expect(r).toEqual([row.sends]);
    if (!row.town) return;
    const [method, ...args] = row.town;
    const [name = "", part = ""] = method.split(".").reverse();
    const on = (part ? town[part as "casinos"] : town) as unknown as Record<string, () => unknown>;
    const answer = name === "tally" ? { down: true, again: false } : null;
    const spy = vi.spyOn(on, name).mockReturnValue(answer);
    inner(live).hear(ann, must(r[0]));
    const calls: unknown[][] = spy.mock.calls;
    expect(calls.map((call) => call.map((v) => named(both, v)))).toEqual([args]);
  });

  test("none is forgotten here", () => {
    const known = new Set<unknown>([...ROWS.map((row) => row.sends[0]), ...OTHERS]);
    expect(packets.reports.map(([kind]) => kind).filter((k) => !known.has(k))).toEqual([]);
  });
});

describe("what comes of a report", () => {
  const goes = (does: Row["does"], when?: Row["when"]) => {
    const both = open();
    when?.(both);
    does(both.mirror, both);
    const { r } = both.comes();
    for (const one of r) inner(both.live).hear(both.ann, one);
    return { ...both, r };
  };
  const events = ({ town }: Both): TownEvent[] => JSON.parse(JSON.stringify(town.events));

  test("a blow and fire on another player", () => {
    const hit = goes((m) => m.strike("bo", 12, 3, 4));
    expect(hit.r).toEqual([["strike", "bo", 12, 3, 4]]);
    const blow = { k: "blow", to: "bo", by: "ann", much: 12, vx: 3, vy: 4, how: "friend" };
    expect(events(hit)).toContainEqual(blow);
    const burnt = goes((m) => m.scald("bo", 12));
    expect(burnt.r).toEqual([["scald", "bo", 12]]);
    expect(events(burnt)).toEqual([{ k: "burn", to: "bo", by: "ann", much: 12 }]);
  });

  test("a blow in a shop goes on to all the other pages", () => {
    const own = goes((m, { me }) => m.brawl(indoors, 5, 12, SHOVE, me), inShop);
    const about = { k: "inside", by: "ann", shop: SHOP, n: 5, vx: 3, vy: 4, hurts: true };
    expect(events(own)).toContainEqual(expect.objectContaining({ ...about, burns: false }));
  });

  test("help, and taking what somebody has", () => {
    const { bo, r } = goes((m) => m.helpUp("bo"));
    expect([r, bo.helped]).toEqual([[["help", "bo"]], 1]);
    const robbed = goes((m) => m.rob("bo"));
    expect([robbed.r, robbed.bo.money]).toEqual([[["rob", "bo"]], 0]);
    expect(robbed.town.supplies.bags.map((b) => b.much)).toEqual([250]);
  });

  test("clothes, upgrades and the garage", () => {
    let looks: unknown = null;
    const { r } = goes(
      (m) => m.dress([1, 2, 3], [4, 5, 6], [7, 8, 9]),
      ({ live }) => {
        live.dressed = (id, all) => {
          looks = { id, ...all };
        };
      },
    );
    expect(r).toEqual([["look", [1, 2, 3], [4, 5, 6], [7, 8, 9]]]);
    expect(looks).toEqual({ id: "ann", top: [1, 2, 3], hair: [4, 5, 6], legs: [7, 8, 9] });
    const better = goes((m) => m.betters("bag", 2));
    expect(better.r).toEqual([["better", 6, 2]]);
    expect(better.live.wishes).toEqual([{ by: "ann", id: "bag", step: 2 }]);
    const deal = goes((m) => m.deals(2, { what: "out", stock: 5 }));
    expect(deal.r).toEqual([["garage", 2, 1, 5]]);
    expect(deal.live.deals).toEqual([{ by: "ann", place: 2, deal: { what: "out", stock: 5 } }]);
  });

  test("something parked comes loose, and a trailer hangs on again", () => {
    const parked = thing("thing:27", { what: "car" });
    const pull = goes(
      (m) => m.unpark(parked),
      ({ ann }) => ann.near.kerbs.push(parked),
    );
    expect(pull.r).toEqual([["pull", "thing:27"]]);
    expect(pull.town.loose.at(-1)?.from).toBe("thing:27");
    const hook = goes(
      (m, { car }) => {
        // Right behind it, looking the same way.
        const t = must(m.trailers[0]);
        Object.assign(car(4), { x: t.x + 6.7, y: t.y, dir: 0, vx: 0, vy: 0 });
        m.couple(car(4));
      },
      ({ ann, own }) => Object.assign(ann.hero, { car: own(4) }),
    );
    expect(hook.r).toEqual([["hook", 5]]);
    expect([hook.own(4).trailer?.kind, hook.town.trailers]).toEqual(["box", []]);
  });

  test("out of a car, and out of the seat beside the driver", () => {
    const state = { x: 3011, y: 2012, dir: 0.5, vx: 3, vy: 4, spin: 0.25, h: 1.5 };
    const out = goes(
      (m, { car, me }) => {
        me.hero.car = car(1);
        m.step();
        Object.assign(car(1), { ...state, damage: 37, wild: true });
        me.hero.car = null;
        m.step();
      },
      ({ ann, own }) => Object.assign(ann.hero, { car: own(1) }),
    );
    expect(out.r).toEqual([["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, true]]);
    expect(out.ann.hero.car).toBeNull();
    expect(out.own(1)).toMatchObject({ ...state, damage: 37, wild: true });
    const off = goes((m, { car, me }) => {
      m.rideAlong(me, car(1));
      me.hero.rides = car(1);
      m.step();
      me.hero.rides = null;
      m.step();
    });
    expect([off.r, off.ann.hero.rides]).toEqual([[["along", "c:1"], ["off"]], null]);
  });

  test("a crash: where both cars were at that moment", () => {
    const [a, b] = [
      { x: 2977, y: 2008.5, dir: 0.125, vx: 9, vy: 1, spin: 0.25 },
      { x: 2980.5, y: 2009, dir: 0.75, vx: -2, vy: -1.5, spin: -0.5 },
    ];
    const met: unknown[] = [];
    const { r } = goes(
      (m, { car, me }) => {
        Object.assign(car(1), a);
        Object.assign(car(4), b);
        me.hero.car = car(1);
        m.meet(car(1), car(4), () => {});
      },
      ({ ann, own, town }) => {
        ann.hero.car = own(1);
        const at = ({ x, y, dir, vx, vy, spin }: Loose) => ({ x, y, dir, vx, vy, spin });
        vi.spyOn(town, "meet").mockImplementation((p, q) => {
          met.push([p.id, at(p), q.id, at(q)]);
        });
      },
    );
    const all = (o: typeof a) => [o.x, o.y, o.dir, o.vx, o.vy, o.spin];
    // 100: when that was, on the clock of the city.
    expect(r).toEqual([["hit", "c:4", ...all(a), 100, ...all(b)]]);
    expect(met).toEqual([[1, a, 4, b]]);
  });

  test("a crash with somebody who plays: what it did to their speed", () => {
    let [hard, before, after] = [0, [0, 0, 0], [0, 0, 0]];
    const own = goes(
      (m, { car, me }) => {
        const other = car(2);
        const speed = () => [other.vx, other.vy, other.spin];
        Object.assign(car(1), { ...near(16.5, 7), dir: 0.25, vx: 14, vy: 3, spin: 0 });
        Object.assign(other, { ...near(20, 8), dir: 1, vx: 0, vy: 0, spin: 0 });
        me.hero.car = car(1);
        before = speed();
        m.meet(car(1), other, (much) => {
          hard = much;
        });
        after = speed();
      },
      ({ ann, own: all }) => {
        ann.hero.car = all(1);
      },
    );
    const [dvx = 0, dvy = 0, dspin = 0] = after.map((v, i) => v - (before[i] as number));
    // Four numbers that are nothing like each other, or this says nothing.
    const told = [dvx, dvy, dspin, hard];
    expect(new Set(told.map((v) => Math.round(v * 10))).size).toBe(4);
    const close = told.map((v) => expect.closeTo(v, 2));
    expect(own.r).toEqual([["ram", "c:2", ...close]]);
    const [x, y, spin, much] = close;
    const about = { k: "ram", to: "bo", car: 1, dvx: x, dvy: y, dspin: spin, hard: much };
    expect(events(own)).toContainEqual(about);
    expect(own.own(2).damage).toBeGreaterThan(0);
  });
});

describe("where somebody is and what they drive", () => {
  test("the car, its trailer and how they are", () => {
    const both = open();
    const { me, car, own, ann, live, comes } = both;
    const lorry = car(4);
    hang(lorry, "box", 0.75);
    const drives = { x: 3001, y: 2002, dir: 0.5, vx: 3, vy: 4, spin: 0.25, h: 1.5, vh: 0.125 };
    const does = { steer: -0.375, damage: 37, mends: 6, braking: true, dim: true, arm: 0.625 };
    Object.assign(lorry, { ...drives, ...does });
    Object.assign(must(lorry.trailer), { x: 2995, y: 1998, dir: 0.75 });
    Object.assign(me.hero, { x: 3001, y: 2002, h: 1.5, z: 2.5, dx: 0, dy: 1, v: 5, car: lorry });
    Object.assign(me.vitals, { health: 61, armour: 32, left: 13 });
    Object.assign(me.fight, { armed: 4, blows: 5 });
    Object.assign(me, { horn: true, radio: 3, above: 0 });
    const said = comes();
    expect(said.p).toEqual({
      ...{ x: 3001, y: 2002, h: 1.5, z: 2.5, dir: 1.571, v: 5, state: "drive", shop: 0 },
      ...{ burns: false, sprays: false, helmet: false, health: 61, armour: 32, left: 13 },
      ...{ arm: 4, blows: 5, sound: 7 },
    });
    expect(said.w).toEqual({
      ...{ ref: "c:4", ...drives, ...does, burst: false, tilt: null },
      trailer: { x: 2995, y: 1998, dir: 0.75 },
    });
    expect([said.k, said.see, said.n, said.r]).toEqual([null, [60, 40], 1, []]);
    expect(said.g).toEqual(me.fight.gear);

    // And the owner's device puts all of it where it belongs.
    ann.hero.car = own(4);
    hang(own(4), "box", 0);
    inner(live).take(ann, said);
    const { damage: _, mends: __, ...rest } = does;
    expect(own(4)).toMatchObject({ ...drives, ...rest });
    expect(own(4).trailer).toMatchObject({ x: 2995, y: 1998, dir: 0.75 });
    expect(ann.hero).toMatchObject({ x: 3001, y: 2002, h: 1.5, z: 2.5, v: 5 });
    expect(ann.hero.dy).toBeCloseTo(1, 3);
    expect([ann.health, ann.armour, ann.see]).toEqual([61, 32, [60, 40]]);
  });

  test("the crane and what hangs on it", () => {
    const { me, car, own, ann, live, comes } = open();
    const machine = { key: "spot:0:7", what: "gantry", ...near(5, 6), dx: 1, dy: 0 };
    const hook = { turn: 0.5, out: 7, high: 8.5, load: null };
    Object.assign(me.machines, { run: { machine, hook, vx: 0, vy: 0 }, holds: car(1) });
    const load = { x: 3012, y: 2006, h: 8, dir: 0.25, vx: 3, vy: 4 };
    Object.assign(car(1), load);
    const said = comes();
    const about = { crane: "spot:0:7", turn: 0.5, out: 7, high: 8.5, x: 3012, y: 2006 };
    expect(said.k).toEqual({ ...about, load: { ref: "c:1", ...load } });
    vi.spyOn(live.flow.works, "near").mockReturnValue({ machines: [machine] } as never);
    inner(live).take(ann, said);
    expect(live.flow.works.mine.get("spot:0:7")).toEqual({ hook, left: null });
    expect(ann.load).toBe(own(1));
    expect(own(1)).toMatchObject(load);
  });
});

describe("with Random, after a night in another city", () => {
  /** The page as the board has it, but for the drawing: that needs a graphics card. */
  function screen() {
    const { page, mirror } = open();
    const canvas = { clientWidth: 800, clientHeight: 400 };
    const view = { look: {}, camera: { height: 45 }, canvas };
    const own: RoomPage = Object.assign(Object.create(RoomPage.prototype), {
      ...{ view, mirror, world: page.me, tempo: new Tempo(), mates: new Map(), nr: 1, day: null },
      ...{ asks: false, said: false, lastTick: -1, later: 0, settings: SETTINGS, me: "ann" },
    });
    const head = game.setup({
      ...{ players: [{ id: "ann", name: "Ann" }], config: game.defaultConfig },
      random: { int: () => 0 },
    } as never);
    Object.assign(head, { code: city.code, map: "?seed=h" });
    const hears = (more: Partial<Head>) => {
      Object.assign(head, more);
      const table = { game: head, seats: ["ann"], worldEpoch: 1 };
      own.hear({
        game: table,
        latest: null,
        events: [],
        near: [],
        restored: false,
      } as unknown as Frame);
    };
    return { own, head, hears };
  }

  test("the page says which city it is about", () => {
    const { own, hears } = screen();
    hears({ dice: null });
    expect("city" in own.controls()).toBe(false);
    hears({ dice: { seed: "h", nr: 1 } });
    expect("city" in own.controls()).toBe(false);
    hears({ dice: { seed: "h", nr: 3 } });
    const sent = own.controls();
    expect(sent).toMatchObject({ city: 3, see: [56, 28], p: { ...SEA, state: "stand" } });
    expect(parseControls(JSON.parse(JSON.stringify(sent)))?.city).toBe(3);
    // Before anybody is there, there is nothing to say.
    Object.assign(own, { world: null });
    expect(own.controls()).toBe(NEUTRAL);
  });

  test("the town only believes what is about the city it is in now", () => {
    const { live, ann, says } = open();
    const { head } = screen();
    const step = vi.spyOn(live, "step").mockImplementation(() => {});
    const takes = (nr: number, more: Partial<Controls>) => {
      step.mockClear();
      head.dice = { seed: "h", nr };
      const controls = { ...says(), ...more };
      const inputs = [{ player: ann.id, controls, fresh: true, connected: true }];
      const random = { int: () => 0 };
      const ctx = { world: live, emit() {}, random, seats: ["ann"], owner: "ann", tick: 1 };
      const scratch = must(game.createScratch)({} as never, {} as never);
      game.tick(head, scratch, inputs as never, ctx as never);
      return step.mock.calls[0]?.[0]?.[0]?.controls !== null;
    };
    expect([takes(1, {}), takes(3, { city: 3 })]).toEqual([true, true]);
    expect([takes(3, {}), takes(3, { city: 2 }), takes(1, { city: 2 })]).toEqual([
      ...[false, false, false],
    ]);
  });
});
