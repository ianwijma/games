/**
 * What somebody does on their own page, all the way to the owner's device: which report the page really sends, and with what the town
 * there does it over. Every number is another one, so two that change places on either side show. What comes of it after that:
 * `reports-after.test.ts`.
 *
 * Both are out at sea in a small city that was made by hand: `testreports.ts`. The page knows the cars and the people of a real message
 * from that town. What the town does in every other situation is in `hear.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hang } from "../drive/car";
import { Dealers } from "../features/dealers/rules";
import { numberOfArm } from "../people/arms";
import { FOLK } from "../people/folk";
import type { Drop } from "../play/drop";
import type { Shove } from "../play/shove";
import type { Plank } from "../traffic/planks";
import type { Mirror } from "./mirror";
import packets from "./packets.json";
import {
  BOAT,
  type Both,
  CART,
  CRATE,
  inner,
  LAMP,
  must,
  named,
  near,
  open,
  SEA,
  SHOP,
  TREE,
  unit,
} from "./testreports";
import type { Report } from "./wire";

/** Where somebody buys cars. */
const PAD = { what: "press" } as never;

afterEach(() => {
  vi.restoreAllMocks();
});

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
    does: (m, { car, me }) => m.systems.ships.opens(me, car(1)),
    sends: ["unbox", "c:1"],
    town: ["systems.ships.opens", "ann", "c:1"],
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
    does: (m, { car, me }) => m.systems.warehouses.loadsUp(me, CRATE, car(4)),
    sends: ["stock", "thing:24", "c:4"],
    town: ["systems.warehouses.loadsUp", "ann", "thing:24", "c:4"],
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
      const pays = vi.spyOn(Dealers.prototype, "sell").mockReturnValue(1500);
      m.systems.dealers.sell(car(1), PAD);
      pays.mockRestore();
    },
    sends: ["sell"],
    town: ["systems.dealers.sell", "c:1", PAD],
    when: ({ ann, own, town }) => {
      Object.assign(ann.hero, { car: own(1) });
      vi.spyOn(town.systems.dealers, "at").mockReturnValue(PAD);
      vi.spyOn(town.systems.dealers, "unloads").mockReturnValue(null);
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
    does: (m, { me }) => m.systems.rafts.splinter({ key: "pier:0:0:0:0" } as Plank, 3, 4, me),
    sends: ["panel", "pier:0:0:0:0", 3, 4],
    town: ["systems.rafts.splinter", "pier:0:0:0:0", 3, 4, "ann"],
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
  {
    does: (m) => m.systems.fire.light(TREE),
    sends: ["light", "thing:23"],
    town: ["systems.fire.light", "thing:23"],
  },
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
    does: (m, { me }) => m.systems.shells.shoots(me, 5, MUZZLE, 9),
    sends: ["launch", 5, 3001, 2002, 1.5, 0.5, 9],
    town: ["systems.shells.shoots", "ann", 5, MUZZLE, 9, false],
  },
  {
    does: (m) => m.systems.helicopters.hit(7),
    sends: ["air", 7],
    town: ["systems.helicopters.hit", 7, "ann"],
    when: ({ town }) =>
      vi.spyOn(town.systems.helicopters, "flying", "get").mockReturnValue(near(1, 1) as never),
  },
  // --- What they have ---
  {
    does: (m, { me }) => m.systems.finds.leaveBag(me, 1, 3001, 2002, true),
    sends: ["bag", 3001, 2002, true],
    town: ["systems.finds.leaveBag", "ann", 250, 3001, 2002],
  },
  {
    does: (m, { me }) => m.systems.finds.picksUp(me, { id: 41 } as Drop),
    sends: ["grab", 41],
    town: ["systems.finds.grab", "ann", 41],
  },
  { does: (m) => m.pay(12.4), sends: ["pay", 12] },
  { does: (m) => m.spends(13.4), sends: ["spend", 13] },
  { does: (m) => m.lose(14.4), sends: ["lose", 14] },
  { does: (m) => m.systems.banks.deposit(), sends: ["bank"] },
  // --- In a shop ---
  {
    does: (m, { me }) => m.brawl(indoors, 5, 12, SHOVE, me),
    sends: ["inside", SHOP, 5, 12, 3, 4, true, false, "office"],
    town: ["tally", SHOP, 5, 12, "ann", { who: "office", hurts: true }],
    when: inShop,
  },
  {
    does: (m, { me }) =>
      m.systems.callers.sees(me, { id: SHOP } as never, {
        ...{ door: 1, who: 2, trip: 3, haste: "runs" },
      }),
    sends: ["leaves", SHOP, 1, 2, 3, 1],
    town: ["systems.callers.leaves", "ann", "0:12", { door: 1, who: 2, trip: 3, haste: "runs" }],
  },
  {
    does: (m, { me }) => m.systems.holdups.holdsUp(me, unit, 3),
    sends: ["holdup", SHOP, 3],
    town: ["systems.holdups.begins", "ann", "0:12", 3],
    when: inShop,
  },
  {
    does: (m, { me }) => m.systems.holdups.letsTillGo(me, 0.456),
    sends: ["till", 46],
    town: ["systems.holdups.ends", "ann", 0.46],
  },
  {
    does: (m, { me }) => m.systems.burglaries.opens(me, unit, 412, true),
    sends: ["door", SHOP, 412, true],
    town: ["systems.burglaries.opens", "ann", "0:12", 412, true],
    when: inShop,
  },
  {
    does: (m, { me }) => m.systems.burglaries.searches(me, unit, 412),
    sends: ["search", SHOP, 412],
    town: ["systems.burglaries.searches", "ann", "0:12", 412],
    when: inShop,
  },
  {
    does: (m, { me }) => m.systems.warehouses.liftGate(me, unit),
    sends: ["gate", SHOP],
    town: ["systems.warehouses.liftGate", "ann", "0:12"],
  },
  {
    does: (m, { me }) => m.systems.casinos.sit(me, unit, 6, 2),
    sends: ["sit", 0, 6, 2],
    town: ["systems.casinos.sit", "ann", "0:12", 6, 2],
  },
  {
    does: (m) => m.systems.casinos.stand(),
    sends: ["rise"],
    town: ["systems.casinos.stand", "ann"],
  },
  {
    does: (m, { me }) => m.systems.casinos.ask(me, 11, 25),
    sends: ["bet", 11, 25],
    town: ["systems.casinos.ask", "ann", 11, 25],
  },
  {
    does: (m, { me }) => m.systems.casinos.throws(me, 3, [1.5, 2.5, 7]),
    sends: ["dice", 3, [1.5, 2.5, 7]],
    town: ["systems.casinos.throws", "ann", 3, [1.5, 2.5, 7]],
  },
  {
    does: (m) => m.systems.casinos.cough(),
    sends: ["cough"],
    town: ["systems.casinos.cough", "ann"],
  },
  // --- Jobs, races and the police ---
  {
    does: (m, { me }) => m.systems.jobs.does(me, "take", true),
    sends: ["job", 2, true],
    town: ["systems.jobs.does", "ann", "take", true],
  },
  {
    does: (m, { me }) => m.systems.races.asks(me, "clock"),
    sends: ["race", 1],
    town: ["systems.races.asks", "ann", "clock"],
  },
  {
    does: (m, { me }) => m.systems.desk.suspects(me, 4),
    sends: ["wanted", 4],
    town: ["systems.desk.suspects", "ann", 4],
    when: inShop,
  },
  {
    does: (m) => m.systems.desk.caught(),
    sends: ["caught"],
    town: ["systems.desk.caught", "ann"],
    when: inShop,
  },
  { does: (m) => m.systems.desk.yields(), sends: ["yield"] },
  { does: (m) => m.ends("drown"), sends: ["end", 15] },
  { does: (m) => m.asksStats(), sends: ["stats"] },
];
/** Those that have a test of their own below. Of "path" it is in `pathnews.test.ts`, because that one needs a land. */
const OTHERS: Report[0][] = [
  "path",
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
    const [name = "", ...parts] = method.split(".").reverse();
    const on = parts.reverse().reduce((of: object, part) => Reflect.get(of, part), town) as Record<
      string,
      () => unknown
    >;
    const answer = name === "tally" ? { down: true, again: false } : null;
    const spy = vi.spyOn(on, name).mockReturnValue(answer);
    inner(live).hear(ann, must(r[0]));
    const calls: unknown[][] = spy.mock.calls;
    expect(calls.map((call) => call.map((v) => named(both, v)))).toEqual([args]);
  });

  test("a container that they pull at over and over goes up once in two seconds, each of them", () => {
    const { mirror, me, car } = open();
    const send = vi.spyOn(mirror, "send");
    const pulls = (n: number, later = 0) => {
      mirror.now += later;
      mirror.systems.ships.opens(me, car(n));
    };
    pulls(1);
    pulls(1, 1.9);
    pulls(4);
    expect(send.mock.calls).toEqual([[["unbox", "c:1"]], [["unbox", "c:4"]]]);
    pulls(1, 0.2);
    expect(send).toHaveBeenCalledTimes(3);
  });

  test("none is forgotten here", () => {
    const known = new Set<unknown>([...ROWS.map((row) => row.sends[0]), ...OTHERS]);
    expect(packets.reports.map(([kind]) => kind).filter((k) => !known.has(k))).toEqual([]);
  });
});
