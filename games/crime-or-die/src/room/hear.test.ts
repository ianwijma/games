/**
 * What the owner's device does with every kind of report, in every situation that it asks about: too far away, somebody else drives it, it
 * is not there any more. What it asks of the town, in which order and with what, and what it changes itself. All of that is stored in
 * `hear.json`, so whoever moves or changes one of them sees here what is another one now.
 *
 * The town itself does nothing here: it only writes down what it was asked. What it does then is in the tests of the town.
 *
 * **It goes through the table, so it does not change when a handler moves to a feature.** For that these have to stay: `hear` and `take` on
 * `LiveCity`; `denOf`, `dressed`, `bought`, `tellers`, `wishes`, `deals` and `robbed` there too; and a handler that calls `town.x()` on the
 * town itself, and not on what is behind it. When `x` moves to a system, and nobody else needs it on the town, the handler calls it there
 * and its line in `ASKED` goes along. The pins stay as they are.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { hang } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { tillOf } from "../features/holdups/rules";
import { asSent, pinsIn } from "../map/testpins";
import { numberOfArm } from "../people/arms";
import { TANK } from "../play/army";
import { endOf } from "../play/lives";
import type { Loose } from "../play/loose";
import { SHIP } from "../play/vessel";
import type { Body } from "../traffic/body";
import {
  BOAT,
  type Both,
  city,
  inner,
  must,
  named,
  near,
  open,
  RED,
  SEA,
  SHOP,
  thing,
  unit,
} from "./testreports";
import { NEUTRAL, parseControls, type Report } from "./wire";

const holds = pinsIn(new URL("./hear.json", import.meta.url));

afterEach(() => {
  vi.restoreAllMocks();
});

/**
 * All that a report can ask of the town. What moved to a system keeps the name that it has in the pins, behind a `=`: `asks=asksRace` is
 * the method `asks`, that the town had as `asksRace`.
 */
const ASKED: readonly [what: (o: Both) => object, names: string][] = [
  [({ town }) => town.systems.races, "asks=asksRace"],
  [({ town }) => town.systems.burglaries, "opens=opensRoom searches=searchesRoom"],
  [({ town }) => town.systems.jobs, "does=jobDoes"],
  [({ town }) => town.systems.ships, "opens=unboxes"],
  [
    ({ town }) => town,
    "respray moors jumped board " +
      "rideAlong meet catchUp harms boards shove batter runDown knockDown smash trample tearDown " +
      "uncouple mend unknown punch dent shootsInto flash tally torch kindles",
  ],
  [({ town }) => town.paths, "cut=path"],
  [({ town }) => town.systems.shells, "shoots=launch"],
  [({ town }) => town.systems.desk, "suspects caught"],
  [({ town }) => town.systems.fire, "light"],
  [({ town }) => town.systems.casinos, "sit stand ask throws cough"],
  [({ town }) => town.systems.holdups, "begins ends"],
  [({ town }) => town.systems.finds, "grab leaveBag"],
  [({ town }) => town.systems.dealers, "at wish unloads sell"],
  [({ town }) => town.police, "crime"],
  [({ town }) => town.systems.callers, "leaves"],
  [({ town }) => town.systems.helicopters, "hit=hitAir"],
  [({ town }) => town.systems.rafts, "splinter"],
  [({ town }) => town.systems.warehouses, "liftGate loadsUp"],
  [({ live }) => live.flow.people, "alarm"],
];
/** What it says then, when that is anything. A situation can have another answer. */
const ANSWERS: Readonly<Record<string, unknown>> = {
  ...{ sit: true, begins: true, tally: { down: true, again: false } },
  ...{ at: { key: "press", what: "press" }, sell: 1500 },
};
type Answers = Record<string, unknown>;
type When = (o: Both, says: Answers) => void;

/** With every number in it to a thousandth: what is behind that is another one on another machine. */
function short(v: unknown): unknown {
  if (typeof v === "number") return Math.round(v * 1000) / 1000;
  if (Array.isArray(v)) return v.map(short);
  if (v === null || typeof v !== "object") return v;
  return Object.fromEntries(Object.entries(v).map(([k, one]) => [k, short(one)]));
}
const moving = ({ x, y, dir, vx, vy, spin }: Loose) => short([x, y, dir, vx, vy, spin]);

/** Everything that a report changes without asking the town, by its name. */
function known(both: Both): Record<string, unknown> {
  const { live, town, ann, bo } = both;
  const by = (v: unknown) => named(both, v) ?? null;
  const out: Record<string, unknown> = {};
  for (const v of [ann, bo]) {
    const { hero, money, givesIn, idle, helped, tally, stats, leapt } = v;
    const { car, rides } = hero;
    const own = {
      car: by(car),
      rides: by(rides),
      money,
      givesIn,
      idle,
      helped,
      tally,
      stats,
      leapt,
    };
    for (const [k, value] of Object.entries(own)) {
      if (k === "tally" || k === "stats") {
        for (const [name, one] of Object.entries(value as object))
          out[`${v.id}.${k}.${name}`] = one;
      } else out[`${v.id}.${k}`] = value;
    }
  }
  for (const c of town.loose) {
    const { x, y, dir, vx, vy, spin, h, wild, idle, damage, trailer } = c;
    const own = {
      x,
      y,
      dir,
      vx,
      vy,
      spin,
      h,
      wild,
      idle,
      damage,
      trailer: trailer && [trailer.kind, trailer.dir],
      by: by(c.by),
    };
    for (const [k, value] of Object.entries(own)) out[`c:${c.id}.${k}`] = value;
  }
  out.trailers = town.trailers.map(({ id }) => id);
  out.taken = [...town.stands.taken];
  const { bought, tellers, wishes, deals } = live;
  const robbed = live.robbed.map((o) => ({ ...o, by: o.by.id }));
  return { ...out, bought, tellers, wishes, deals, robbed };
}

/**
 * What comes of a report, line by line: what was asked, what was sent to the pages, and what is another thing now. All in the order in which
 * it happened: what was changed before the town was asked something stands above that, and what was changed after it below.
 */
const comesOf = (report: Report, when?: When, cuffs = false) => comesOfAll([report], when, cuffs);
/** The same for some of them, one after the other. */
function comesOfAll(reports: readonly Report[], when?: When, cuffs = false): string[] {
  const both = open();
  const { live, town, ann } = both;
  const says: Answers = { ...ANSWERS };
  when?.(both, says);
  ann.law.cuffs = cuffs;
  const lines: string[] = [];
  const holding = () => asSent(known(both)) as Record<string, unknown>;
  let last = holding();
  /** Writes down what is another thing than the last time. */
  const changes = () => {
    const now = holding();
    for (const key of new Set([...Object.keys(last), ...Object.keys(now)])) {
      const [a, b] = [last[key], now[key]].map((v) => JSON.stringify(short(v)));
      if (a !== b) lines.push(`${key}: ${a} -> ${b}`);
    }
    last = now;
  };
  /** The same for something that happens now, below what was changed before it. */
  const happens = (line: string) => {
    changes();
    lines.push(line);
  };
  const text = (v: unknown): string => {
    if (typeof v === "function") return "=>";
    const name = named(both, v);
    return typeof name === "string" ? name : JSON.stringify(short(asSent(name ?? null)));
  };
  for (const [whose, names] of ASKED) {
    const on = whose(both) as Record<string, (...given: unknown[]) => unknown>;
    for (const one of names.split(" ")) {
      const [method = "", name = method] = one.split("=");
      vi.spyOn(on, method).mockImplementation((...given) => {
        happens(`${name}(${given.map(text).join(", ")})`);
        // Where the cars were at that moment, and a crash leaves neither where it was.
        if (name === "meet") {
          for (const c of given.slice(0, 2) as Loose[]) {
            lines.push(`  ${text(c)} at ${JSON.stringify(moving(c))}`);
            Object.assign(c, { x: 1, y: 2, dir: 3, vx: 4, vy: 5, spin: 6, damage: 99 });
          }
          // That was the town, and not the report.
          last = holding();
        }
        return says[name] ?? null;
      });
    }
  }
  vi.mocked(town.stands.unitOf).mockImplementation((shop, x, y) => {
    happens(`unitOf(${shop === SHOP ? "SHOP" : shop}, ${x}, ${y})`);
    return (says.unitOf ?? null) as never;
  });
  vi.mocked(town.stands.unitsNear).mockImplementation((x, y, far) => {
    happens(`unitsNear(${x}, ${y}, ${far})`);
    return (says.unitOf ? [says.unitOf] : []) as never;
  });
  vi.spyOn(town.events, "push").mockImplementation((...all) => {
    for (const e of all) happens(`tells ${JSON.stringify(short(asSent(e)))}`);
    return 0;
  });
  live.dressed ??= (id, looks) => {
    happens(`dressed(${id}, ${JSON.stringify(looks)})`);
  };

  // Only what the check of the wire lets through.
  const read = must(parseControls(asSent({ ...NEUTRAL, r: reports }))).r;
  for (const one of read) inner(live).hear(ann, one);
  changes();
  return lines;
}

// --- Situations ---

const inShop: When = ({ ann }, says) => {
  Object.assign(must(ann.pose), { shop: SHOP });
  says.unitOf = unit;
};
/** In another shop than the one that the report is about. */
const elsewhere: When = ({ ann }, says) => {
  Object.assign(must(ann.pose), { shop: SHOP + 1 });
  says.unitOf = unit;
};
const looksIn: When = (_, says) => {
  says.unitOf = unit;
};
const drives =
  (id: number, more: Partial<Loose> = {}): When =>
  ({ ann, own }) => {
    ann.hero.car = Object.assign(own(id), more);
  };
const rides =
  (id: number): When =>
  ({ ann, own }) => {
    ann.hero.rides = own(id);
  };
const car =
  (id: number, more: Partial<Loose>): When =>
  ({ own }) => {
    Object.assign(own(id), more);
  };
/** Somebody else works a crane, and that hangs on it. */
const held =
  (id: number): When =>
  ({ bo, own }) => {
    bo.load = own(id);
  };
const full: When = ({ town }) => {
  vi.spyOn(town, "hasSeat").mockReturnValue(false);
};
const armed =
  (id: Parameters<typeof numberOfArm>[0]): When =>
  ({ ann }) => {
    Object.assign(must(ann.pose), { arm: numberOfArm(id) });
  };
/** Only their fists: those do not get far. */
const unarmed: When = ({ ann }) => {
  ann.gear = ann.gear.map((_, n) => (n === 0 ? 0 : -1));
};
const bo =
  (dx: number, dy = 0): When =>
  (o) => {
    Object.assign(o.bo.hero, near(dx, dy));
  };
const upright: When = (o) => {
  Object.assign(must(o.bo.pose), { state: "walk" });
};
const homeless: When = ({ live }) => {
  vi.spyOn(inner(live), "denOf").mockReturnValue(null);
};
const peace: When = ({ town }) => {
  town.friendlyFire = false;
};
const flies =
  (dx: number): When =>
  ({ town }) => {
    vi.spyOn(town.systems.helicopters, "flying", "get").mockReturnValue(near(dx, 0) as never);
  };
/** A bank so many metres away, or another place. */
const place =
  (dx: number, kind = "bank"): When =>
  ({ live }) => {
    const [first, ...others] = city.islands;
    const places = [{ kind, ...near(dx, 0) }] as never;
    live.city = { ...city, islands: [{ ...must(first), places }, ...others] };
  };
const says =
  (more: Answers): When =>
  (_, all) => {
    Object.assign(all, more);
  };
const all =
  (...some: When[]): When =>
  (o, answers) => {
    for (const one of some) one(o, answers);
  };
/** One more car, with the next number. */
const adds =
  (name: string, dx: number, dy: number, more: Partial<Loose> = {}): When =>
  ({ town }) => {
    const { x, y } = near(dx, dy);
    Object.assign(town.free(vehicleOf(name), RED, 0.5, x, y, 0), more);
  };
const last = ({ town }: Both) => must(town.loose.at(-1));
const drivesLast: When = (o) => {
  o.ann.hero.car = last(o);
};
const kerb =
  (...some: ReturnType<typeof thing>[]): When =>
  ({ ann }) => {
    ann.near.kerbs.push(...some);
  };
/** The plank of the pier is 60 metres from where it was. */
const floated: When = ({ town }) => {
  const toMap = (x: number, y: number) => [x + 60, y];
  vi.spyOn(town.systems.rafts, "of").mockImplementation(
    (key) => (key === "pier:0:0:0:0" ? { toMap } : undefined) as never,
  );
};
const lived: When = ({ ann }) => {
  Object.assign(ann.stats.now, { seconds: 61.7, damage: 12, heat: 3 });
};
/** On the clock of the ticks: 30 of them are a second. */
const leapt =
  (ago: number): When =>
  ({ ann, live }) => {
    live.ticks = 900;
    ann.leapt = 30 - ago;
  };
const SHOP_THERE = { ...unit, house: { island: 0, index: 0 } } as never;
const TILL = tillOf(city, SHOP_THERE);
const got = (much: number) => says({ ends: { shop: SHOP_THERE, much } });
const wreck = car(1, { damage: 100 });

const HIT: Report = [
  "hit",
  "c:4",
  2977,
  2008,
  0.125,
  9,
  1,
  0.25,
  99.75,
  2980,
  2009,
  0.75,
  -2,
  -1,
  -0.5,
];
const hits = (x: number, y: number): Report =>
  [
    ...["hit", "c:4", 2977, 2008, 0.125, 9, 1, 0.25, 99.75, x, y, 0.75, -2, -1, -0.5],
  ] as unknown as Report;
/** From one boat or car into the one that Bo drives. */
const rams = (id: number, hard: number, more: Partial<Loose> = {}): [Report, When] => [
  ["ram", "c:2", 1, 2, 3, hard],
  all(drives(id, { ...near(16, 8), ...more })),
];
const inside = (shop: number, hurts = false): Report => [
  ...(["inside", shop, 5, 12, 3, 4] as const),
  ...([hurts, true, "office"] as const),
];
const [ROCKET, CANNON] = [numberOfArm("rocket"), numberOfArm("cannon")];
const launch = (arm: number, dx: number, far: number): Report => {
  const { x, y } = near(dx, 0);
  return ["launch", arm, x, y, 1.5, 0.5, far];
};

/** Every kind, with what it says and how it is there. A kind that is new has to come in here, or this does not compile. */
const CASES: Record<Report[0], Record<string, readonly [Report, When?]>> = {
  // --- Cars ---
  in: {
    "a free car": [["in", "c:1"]],
    "one that is gone": [["in", "c:99"]],
    "a wreck": [["in", "c:1"], wreck],
    "it hangs on a crane": [["in", "c:1"], held(1)],
    "it is full": [["in", "c:1"], full],
    "it is full, and they sit in it": [["in", "c:1"], all(full, rides(1))],
    "somebody drives it": [["in", "c:2"]],
    "they sit beside who drives it": [["in", "c:2"], rides(2)],
    "and that one says nothing for a second": [
      ["in", "c:2"],
      all(rides(2), (o) => {
        o.bo.silent = 1;
      }),
    ],
    "or a bit less": [
      ["in", "c:2"],
      all(rides(2), (o) => {
        o.bo.silent = 0.99;
      }),
    ],
    "who drives it says nothing, and they stand outside": [
      ["in", "c:2"],
      (o) => {
        o.bo.silent = 5;
      },
    ],
  },
  along: {
    "a car with room": [["along", "c:2"]],
    "one that is gone": [["along", "c:99"]],
    "one in the traffic": [["along", "b:1"]],
    "one that is parked": [["along", "thing:28"], kerb(BOAT)],
    "a wreck": [["along", "c:1"], wreck],
    "it hangs on a crane": [["along", "c:1"], held(1)],
    "they drive another one": [["along", "c:2"], drives(1)],
    "it is full": [["along", "c:2"], full],
  },
  off: { "out of the seat": [["off"], rides(2)] },
  out: {
    "it was as good as new": [
      ["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, true],
      drives(1, { idle: 9 }),
    ],
    "the town knows of more damage": [
      ["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, false],
      drives(1, { damage: 50, wild: true }),
    ],
    "they are in none": [["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, true]],
  },
  pull: {
    "something parked": [["pull", "thing:28"], kerb(BOAT)],
    "nothing there": [["pull", "thing:99"], kerb(BOAT)],
  },
  hit: {
    "a car that nobody drives": [HIT, drives(1, { vx: 5, damage: 20 })],
    "just close enough to where it is here": [hits(2980, 2022.9), drives(1)],
    "it is somewhere else here": [hits(2980, 2023.1), drives(1)],
    "somebody drives it": [
      ["hit", "c:2", 3010, 2001, 0, 1, 1, 1, 99.75, 3019, 2008, 1, 2, 3, 4],
      drives(1),
    ],
    "it hangs on a crane": [HIT, all(drives(1), held(4))],
    "they are in none": [HIT],
    "it is their own": [HIT, drives(4)],
    "it is gone": [["hit", "c:99", 1, 2, 3, 4, 5, 6, 99.75, 7, 8, 9, 10, 11, 12], drives(1)],
  },
  ram: {
    "a hard one": rams(1, 14),
    "a soft one": rams(1, 6),
    "a soft one, into a car that had some": [
      ["ram", "c:2", 1, 2, 3, 6],
      all(drives(1, near(16, 8)), car(2, { damage: 40 })),
    ],
    "so soft that it does nothing": rams(1, 3),
    "it breaks": [["ram", "c:2", 1, 2, 3, 40], all(drives(1, near(16, 8)), car(2, { damage: 95 }))],
    "with a boat into a car": rams(3, 14),
    "with a boat into a boat": [
      ["ram", "c:6", 1, 2, 3, 14],
      all(drives(3, near(16, 8)), adds("splashback", 20, 8), (o) => {
        o.bo.hero.car = last(o);
      }),
    ],
    "just close enough": rams(1, 14, { ...near(20, 8 - 14 - vehicleOf("cab").long + 0.1) }),
    "too far away": rams(1, 14, { ...near(20, 8 - 14 - vehicleOf("cab").long - 0.1) }),
    "nobody drives it": [["ram", "c:4", 1, 2, 3, 14], drives(1, near(-18, 9))],
    "it is their own": [["ram", "c:1", 1, 2, 3, 14], drives(1)],
    "they are in none": [["ram", "c:2", 1, 2, 3, 14]],
    "it is gone": [["ram", "c:99", 1, 2, 3, 14], drives(1)],
    "a boat that is hit by a car": [
      ["ram", "c:3", 1, 2, 3, 14],
      all(drives(1, near(8, 18)), (o) => {
        o.bo.hero.car = o.own(3);
      }),
    ],
  },
  shove: {
    "a car": [["shove", "c:1", 3, 4]],
    "somebody drives it": [["shove", "c:2", 3, 4]],
    "it is gone": [["shove", "c:99", 3, 4]],
    "it is gone, and everybody drives": [["shove", "c:99", 3, 4], drives(1)],
  },
  batter: {
    "a tram": [["batter", "b:1", 7]],
    "just close enough": [
      ["batter", "b:1", 7],
      (o) => {
        Object.assign(o.tram, near(-109.9, 0));
      },
    ],
    "it is far away": [
      ["batter", "b:1", 7],
      (o) => {
        Object.assign(o.tram, near(-110.1, 0));
      },
    ],
    "a car in the traffic": [
      ["batter", "b:1", 7],
      (o) => {
        Object.assign(o.tram, { kind: "car" } satisfies Partial<Body>);
      },
    ],
    "it is gone": [["batter", "b:99", 7]],
  },
  run: {
    "over somebody": [["run", 2, 13, 14, true]],
    "and it does not say how": [["run", 2, 13, 14, null]],
    "nobody there": [["run", 99, 13, 14, true]],
  },
  push: {
    "somebody down": [["push", 2, 13, 14, true]],
    "nobody there": [["push", 99, 13, 14, true]],
  },
  drop: { "a trailer": [["drop"], drives(4)], "they are in none": [["drop"]] },
  hook: {
    "a trailer": [["hook", 5], drives(4)],
    "the second one": [
      ["hook", 6],
      all(drives(4), ({ town }) => town.leaveAgain({ id: 6, kind: "tank", ...SEA, dir: 0.5 })),
    ],
    "it is gone": [["hook", 99], drives(4)],
    "they are in none": [["hook", 5]],
    "one hangs on it already": [["hook", 5], all(drives(4), ({ own }) => hang(own(4), "box", 0))],
  },
  jump: {
    "two seconds": [["jump", 20], drives(1)],
    "a longer one is known": [
      ["jump", 20],
      all(drives(1), (o) => {
        o.ann.tally.jump = 35;
      }),
    ],
    "just long enough after the last one": [["jump", 20], all(drives(1), leapt(1.61))],
    "too soon after the last one": [["jump", 20], all(drives(1), leapt(1.59))],
    "they are in none": [["jump", 20]],
    "somebody else has the wheel": [
      ["jump", 20],
      all(drives(1), ({ town, bo: other }) => {
        vi.spyOn(town, "driverOf").mockReturnValue(other);
      }),
    ],
  },
  mend: { "a car": [["mend", "c:1"]], "it is gone": [["mend", "c:99"]] },
  paint: {
    "a car": [["paint", "c:1", [7, 8, 9]]],
    "it is gone": [["paint", "c:99", [7, 8, 9]]],
  },
  sell: {
    "at the press": [["sell"], drives(1)],
    "a car that somebody asked for": [
      ["sell"],
      all(drives(1), says({ at: { key: "yard", what: "yard" }, wish: { name: "cab" } })),
    ],
    "one that nobody asked for": [
      ["sell"],
      all(drives(1), says({ at: { key: "yard", what: "yard" } })),
    ],
    "asked for, but this is the press": [["sell"], all(drives(1), says({ wish: { name: "cab" } }))],
    "what was in it": [["sell"], all(drives(1), says({ unloads: 700 }))],
    "nothing was left in it": [["sell"], all(drives(1), says({ unloads: 0 }))],
    "nobody wants it": [["sell"], all(drives(1), says({ sell: null }))],
    "nobody buys here": [["sell"], all(drives(1), says({ at: null }))],
    "they are in none": [["sell"]],
  },
  // --- Boats ---
  moor: {
    "at an anchor": [["moor", "c:3", 5, 3009, 2021]],
    "tied up": [["moor", "c:3", 0, 3009, 2021]],
    "a very long rope": [["moor", "c:3", 99, 3009, 2021]],
    "let go": [["moor", "c:3", -1, 3009, 2021], car(3, { vx: 3, vy: 2, spin: 1 })],
    "it still moved": [["moor", "c:3", 5, 3009, 2021], car(3, { vx: 3, vy: 2, spin: 1 })],
    "their own": [["moor", "c:3", 5, 3009, 2021], drives(3)],
    "somebody else sails it": [
      ["moor", "c:3", 5, 3009, 2021],
      (o) => {
        o.bo.hero.car = o.own(3);
      },
    ],
    "it is gone": [["moor", "c:99", 5, 3009, 2021]],
    "a car": [["moor", "c:1", 5, 3008, 2008]],
    "a ship": [["moor", "c:6", 5, 3100, 2100], adds(SHIP.name, 100, 100)],
    "just close enough to where it is here": [["moor", "c:3", 5, 3008, 2033.9]],
    "it is somewhere else here": [["moor", "c:3", 5, 3008, 2034.1]],
  },
  boards: {
    "a boat at its pier": [["boards", "thing:28"], kerb(BOAT)],
    "it is no boat": [["boards", "thing:22"]],
    "nothing there": [["boards", "thing:99"]],
    "the second one there": [["boards", "thing:28"], kerb(thing("thing:9", { what: "car" }), BOAT)],
    "somebody was first": [
      ["boards", "thing:28"],
      all(kerb(BOAT), ({ town }) => town.stands.taken.add("thing:28")),
    ],
    "just close enough": [
      ["boards", "thing:9"],
      kerb(thing("thing:9", { what: "car", ...near(109.9, 0) })),
    ],
    "it is far away": [
      ["boards", "thing:9"],
      kerb(thing("thing:9", { what: "car", ...near(110.1, 0) })),
    ],
  },
  unbox: {
    "beside their boat": [["unbox", "c:1"], drives(3)],
    "beside the one they sit in": [["unbox", "c:1"], rides(3)],
    "they are in none": [["unbox", "c:1"]],
    "it is gone": [["unbox", "c:99"], drives(3)],
    "just close enough": [
      ["unbox", "c:1"],
      all(drives(3), car(1, near(8, 20 - 19.9 - vehicleOf("splashback").long))),
    ],
    "too far away": [
      ["unbox", "c:1"],
      all(drives(3), car(1, near(8, 20 - 20.1 - vehicleOf("splashback").long))),
    ],
  },
  race: { "against the clock": [["race", 1]], "nobody knows what": [["race", 200]] },
  // --- What breaks ---
  smash: {
    "a lamp": [["smash", "thing:22", 3, 4]],
    "a parked car": [["smash", "thing:28", 3, 4], kerb(BOAT)],
    "nothing there": [["smash", "thing:99", 3, 4]],
  },
  cart: {
    "a food cart": [["cart", "cart:25", 3, 4]],
    "nothing there": [["cart", "cart:99", 3, 4]],
  },
  panel: {
    "a piece of fence": [["panel", "fence:26", 3, 4]],
    "nothing there": [["panel", "fence:99", 3, 4]],
    "a plank of a pier": [["panel", "pier:0:0:0:0", 3, 4], drives(3, near(30, 5))],
    "just close enough": [
      ["panel", "pier:0:0:0:0", 3, 4],
      (o, answers) => {
        const plank = must(o.town.ground.planks.of("pier:0:0:0:0"));
        const far = vehicleOf("splashback").long + 24.9;
        drives(3, { x: plank.x + far, y: plank.y })(o, answers);
      },
    ],
    "it is far away": [
      ["panel", "pier:0:0:0:0", 3, 4],
      (o, answers) => {
        const plank = must(o.town.ground.planks.of("pier:0:0:0:0"));
        const far = vehicleOf("splashback").long + 25.1;
        drives(3, { x: plank.x + far, y: plank.y })(o, answers);
      },
    ],
    "it floated away from there": [
      ["panel", "pier:0:0:0:0", 3, 4],
      all(drives(3, near(30, 5)), floated),
    ],
    "it floats beside them": [
      ["panel", "pier:0:0:0:0", 3, 4],
      all(drives(3, near(90, 5)), floated),
    ],
    "a plank, and they are in no boat": [["panel", "pier:0:0:0:0", 3, 4]],
    "a plank that never was": [["panel", "pier:0:0:0:99", 3, 4], drives(3, near(30, 5))],
  },
  glass: {
    "a pane": [["glass", "glass:0:12:3", 3001, 2002, 3, 4]],
    "a window on the street": [["glass", "front:0:12:3", 3001, 2002, 3, 4]],
    "a bite out of a wall": [["glass", "bite:0:12:3", 3001, 2002, 3, 4]],
    "a wall": [["glass", "wall:0:12:3", 3001, 2002, 3, 4]],
    "what stands in there": [["glass", "stuff:0:12:3", 3001, 2002, 3, 4]],
    "a window, from inside": [["glass", "front:0:12:3", 3001, 2002, 3, 4], inShop],
    "it is broken already": [
      ["glass", "glass:0:12:3", 3001, 2002, 3, 4],
      ({ town }) => town.stands.taken.add("glass:0:12:3"),
    ],
    "just close enough": [["glass", "glass:0:12:3", 3054.9, 2000, 3, 4]],
    "it is far away": [["glass", "glass:0:12:3", 3055.1, 2000, 3, 4]],
  },
  path: {
    "just close enough": [["path", 3029.9, 2000, 3]],
    "it is far away": [["path", 3030.1, 2000, 3]],
  },
  // --- Fights ---
  punch: {
    "somebody close by": [["punch", 2, 12, 3, 4, true]],
    "as far as fists get": [
      ["punch", 2, 12, 3, 4, false],
      all(unarmed, ({ walker }) => Object.assign(walker, near(9, 0))),
    ],
    "further than fists get": [
      ["punch", 2, 12, 3, 4, true],
      all(unarmed, ({ walker }) => Object.assign(walker, near(10, 0))),
    ],
    "nobody there": [["punch", 99, 12, 3, 4, true]],
  },
  dent: {
    "a car": [["dent", "c:1", 12, 3, 4]],
    "it is gone": [["dent", "c:99", 12, 3, 4]],
  },
  seat: {
    "two bullets": [["seat", "c:1", [1.5, 2.5, 3.5, 4.5, 5.5, 6.5]]],
    "five bullets": [["seat", "c:1", [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15]]],
    "it is gone": [["seat", "c:99", [1.5, 2.5, 3.5]]],
    "with something that shoots no bullets": [["seat", "c:1", [1.5, 2.5, 3.5]], armed("rocket")],
    "with their hands": [["seat", "c:1", [1.5, 2.5, 3.5]], armed("fists")],
    "nobody knows what they hold": [
      ["seat", "c:1", [1.5, 2.5, 3.5]],
      (o) => {
        o.ann.pose = null;
      },
    ],
  },
  air: {
    "the helicopter": [["air", 7], flies(5)],
    "it is not there": [["air", 7]],
    "too far for their fists": [["air", 7], all(unarmed, flies(10))],
  },
  strike: {
    "another player": [["strike", "bo", 12, 3, 4]],
    "that is off here": [["strike", "bo", 12, 3, 4], peace],
    "too far for their fists": [["strike", "bo", 12, 3, 4], all(unarmed, bo(10))],
    themselves: [["strike", "ann", 12, 3, 4]],
    "nobody there": [["strike", "eve", 12, 3, 4]],
    "they stand in a shop": [
      ["strike", "bo", 12, 3, 4],
      (o) => {
        Object.assign(must(o.bo.pose), { shop: SHOP });
      },
    ],
  },
  scald: {
    "another player": [["scald", "bo", 12]],
    "that is off here": [["scald", "bo", 12], peace],
    "too far for their fists": [["scald", "bo", 12], all(unarmed, bo(10))],
    themselves: [["scald", "ann", 12]],
    "nobody there": [["scald", "eve", 12]],
    "they stand in a shop": [
      ["scald", "bo", 12],
      (o) => {
        Object.assign(must(o.bo.pose), { shop: SHOP });
      },
    ],
  },
  launch: {
    "a rocket": [launch(ROCKET, 1, 9)],
    "further than it goes": [launch(ROCKET, 1, 100)],
    "from as far as an arm": [launch(ROCKET, 7.9, 9)],
    "from further away": [launch(ROCKET, 8.1, 9)],
    "one that they do not have": [launch(ROCKET, 1, 9), unarmed],
    "one that nobody knows": [launch(99, 1, 9)],
    "without rockets left": [
      launch(ROCKET, 1, 9),
      ({ ann }) => {
        ann.gear = ann.gear.map(() => 0);
      },
    ],
    "from a car": [launch(ROCKET, 1, 100), drives(1, { ...SEA, vx: 20 })],
    "out of the seat beside the driver": [launch(ROCKET, 1, 9), rides(2)],
    "the cannon, without a tank": [launch(CANNON, 1, 9), drives(1)],
    "the cannon of a tank": [launch(CANNON, 1, 9), all(adds(TANK, 0, 0), drivesLast)],
    "inside of a shop": [launch(ROCKET, 1, 9), inShop],
    "out of a shop": [launch(ROCKET, 12, 100), inShop],
    "out of a shop, further than it goes": [launch(ROCKET, 95, 9), inShop],
  },
  inside: {
    "a blow in the shop they are in": [inside(SHOP), inShop],
    "it hurts": [inside(SHOP, true), inShop],
    "somebody who had one before": [
      inside(SHOP),
      all(inShop, says({ tally: { down: false, again: true } })),
    ],
    "from the street": [inside(SHOP), looksIn],
    "from the street, of a shop that is not there": [inside(SHOP)],
    "from another shop": [inside(SHOP), elsewhere],
    "in no shop": [inside(0), looksIn],
  },
  torch: {
    "somebody close by": [["torch", 2, 3, 4]],
    "too far for their fists": [
      ["torch", 2, 3, 4],
      all(unarmed, ({ walker }) => Object.assign(walker, near(10, 0))),
    ],
    "nobody there": [["torch", 99, 3, 4]],
  },
  light: {
    "a tree": [["light", "thing:23"]],
    "a lamp": [["light", "thing:22"]],
    "nothing there": [["light", "thing:99"]],
  },
  kindle: {
    "on the street": [
      ["kindle", 3001, 2002],
      all(armed("flamer"), ({ ann }) => Object.assign(ann.hero, { h: 0.5 })),
    ],
    "in a shop": [["kindle", 3001, 2002], all(armed("flamer"), inShop)],
    "out of a shop": [["kindle", 3006, 2002], all(armed("flamer"), inShop)],
    "with something else": [["kindle", 3001, 2002], armed("smg")],
    "nobody knows with what": [
      ["kindle", 3001, 2002],
      (o) => {
        o.ann.pose = null;
      },
    ],
    "too far away": [["kindle", 3010, 2000], all(armed("flamer"), unarmed)],
    "that far, with something that reaches further": [
      ["kindle", 3010, 2000],
      all(armed("flamer"), unarmed, ({ ann }) => {
        const flamer = numberOfArm("flamer");
        ann.gear = ann.gear.map((many, n) => (n === flamer ? 9 : many));
      }),
    ],
  },
  // --- Money, and what they have ---
  pay: { "what they have": [["pay", 12]], "more than that": [["pay", 1000]] },
  lose: { "what they have": [["lose", 12]], "more than that": [["lose", 1000]] },
  spend: { "in a safehouse": [["spend", 13]], elsewhere: [["spend", 13], homeless] },
  better: { "in a safehouse": [["better", 6, 2]], elsewhere: [["better", 6, 2], homeless] },
  garage: { "in a safehouse": [["garage", 2, 1, 5]], elsewhere: [["garage", 2, 1, 5], homeless] },
  bank: {
    "in a safehouse": [["bank"]],
    "at a teller": [["bank"], all(homeless, inShop, place(59.9))],
    "too far from the bank": [["bank"], all(homeless, inShop, place(60.1))],
    "in another place": [["bank"], all(homeless, inShop, place(1, "hospital"))],
    "on the street before it": [["bank"], all(homeless, place(1))],
    "somebody else was at a teller already": [["bank"], ({ live }) => live.tellers.push("bo")],
  },
  bag: {
    "right beside them": [["bag", 3001, 2002, false]],
    "they lost it": [["bag", 3001, 2002, true]],
    "as far as they throw": [["bag", 3007.9, 2000, false]],
    "further than they throw": [["bag", 3008.1, 2000, false]],
    "out of a fast car": [["bag", 3020, 2000, false], drives(1, { ...SEA, vx: 30 })],
  },
  grab: { "a bag": [["grab", 41]] },
  rob: {
    "who lies there": [["rob", "bo"]],
    "who stands": [["rob", "bo"], upright],
    "just close enough": [["rob", "bo"], bo(3.59)],
    "too far away": [["rob", "bo"], bo(3.61)],
    "in another place": [
      ["rob", "bo"],
      (o) => {
        Object.assign(must(o.bo.pose), { shop: SHOP });
      },
    ],
    themselves: [
      ["rob", "ann"],
      (o) => {
        Object.assign(must(o.ann.pose), { state: "down" });
      },
    ],
    "nobody there": [["rob", "eve"]],
  },
  // --- Crime and jobs ---
  job: {
    "they take it": [["job", 2, true]],
    "they let go": [["job", 2, false]],
    "nobody knows what": [["job", 200, true]],
  },
  gate: {
    "of the warehouse": [["gate", SHOP], looksIn],
    "nothing there": [["gate", SHOP]],
  },
  stock: {
    "on a truck": [["stock", "thing:24", "c:4"]],
    "from behind the wheel": [["stock", "thing:24", "c:4"], drives(4)],
    "nothing there": [["stock", "thing:99", "c:4"]],
    "the truck is gone": [["stock", "thing:24", "c:99"]],
  },
  door: {
    "of a room": [["door", SHOP, 412, true], inShop],
    "of a building they are not in": [["door", SHOP, 412, true], elsewhere],
    "nothing there": [["door", SHOP, 412, true], all(inShop, says({ unitOf: null }))],
  },
  search: {
    "a room": [["search", SHOP, 412], inShop],
    "in a building they are not in": [["search", SHOP, 412], elsewhere],
    "nothing there": [["search", SHOP, 412], all(inShop, says({ unitOf: null }))],
  },
  holdup: {
    "a shop": [["holdup", SHOP, 3], inShop],
    "nobody is afraid": [["holdup", SHOP, 3], all(inShop, says({ begins: false }))],
    "from another shop": [["holdup", SHOP, 3], elsewhere],
    "nothing there": [["holdup", SHOP, 3], all(inShop, says({ unitOf: null }))],
  },
  till: {
    "half of it": [["till", 46], got(TILL / 2)],
    "less than half": [["till", 46], got(TILL / 2 - 1)],
    nothing: [["till", 46]],
  },
  leaves: {
    "somebody who runs": [["leaves", SHOP, 1, 2, 3, 1], looksIn],
    "somebody who walks": [["leaves", SHOP, 1, 2, 3, 0], looksIn],
    "a shop that is not there": [["leaves", SHOP, 1, 2, 3, 1]],
  },
  // --- The police ---
  yield: {
    "on the street": [
      ["yield"],
      ({ ann }) => {
        ann.givesIn = true;
      },
    ],
  },
  wanted: {
    "in a station": [["wanted", 4], inShop],
    "as much as there is": [["wanted", 6], inShop],
    // The town knows what they are wanted for. How bad this was says the page, and not how bad it was before.
    "less than they are wanted for already": [
      ["wanted", 4],
      (o, says) => {
        inShop(o, says);
        o.ann.law.heat = 5;
      },
    ],
    "on the street": [["wanted", 4]],
  },
  caught: { "in a station": [["caught"], inShop], "on the street": [["caught"]] },
  // --- In a casino ---
  sit: {
    "on a stool": [
      ["sit", SHOP, 6, 2],
      all(looksIn, ({ ann }) => {
        ann.idle = 2;
      }),
    ],
    "somebody sits there": [
      ["sit", SHOP, 6, 2],
      all(looksIn, says({ sit: false }), ({ ann }) => {
        ann.idle = 2;
      }),
    ],
    "nothing there": [["sit", SHOP, 6, 2]],
  },
  rise: { "from it": [["rise"]] },
  bet: { "some dollars": [["bet", 11, 25]] },
  dice: { "a throw": [["dice", 3, [1.5, 2.5, 7]]] },
  cough: { "from behind the dealer": [["cough"]] },
  // --- Their life ---
  end: {
    "in the water": [["end", 15], lived],
    "nobody knows how": [["end", 0], lived],
    "not their first one": [
      ["end", 15],
      ({ ann }) => {
        ann.stats = endOf({ ...ann.stats, now: { ...ann.stats.now, damage: 7 } }, "fall");
      },
    ],
  },
  stats: { "all their lives": [["stats"], lived] },
  look: {
    "other clothes": [["look", [1, 2, 3], null, [7, 8, 9]]],
  },
  help: {
    "who lies there": [["help", "bo"]],
    "for the 256th time": [
      ["help", "bo"],
      (o) => {
        o.bo.helped = 255;
      },
    ],
    "who stands": [["help", "bo"], upright],
    "just close enough": [["help", "bo"], bo(3.59)],
    "too far away": [["help", "bo"], bo(3.61)],
    "too far away the other way": [["help", "bo"], bo(0, -3.61)],
    // The town does not ask that. No page offers it: `patient` of a player only takes who is in the same place.
    "in another place": [
      ["help", "bo"],
      (o) => {
        Object.assign(must(o.bo.pose), { shop: SHOP });
      },
    ],
    themselves: [
      ["help", "ann"],
      (o) => {
        Object.assign(must(o.ann.pose), { state: "down" });
      },
    ],
    "nobody there": [["help", "eve"]],
  },
};

const KINDS = Object.entries(CASES);

describe("what the town does with a report", () => {
  test.each(KINDS)("%s", (kind, cases) => {
    const all = Object.entries(cases).map(([name, [report, when]]) => {
      expect(report[0], name).toBe(kind);
      return [name, comesOf(report, when)] as const;
    });
    holds(kind, Object.fromEntries(all));
  });

  test("in handcuffs they do not get in or out of anything, and all the rest goes on", () => {
    const other = KINDS.filter(([, cases]) =>
      Object.values(cases).some(([report, when]) => {
        const [free, cuffed] = [comesOf(report, when), comesOf(report, when, true)];
        return JSON.stringify(free) !== JSON.stringify(cuffed);
      }),
    );
    expect(other.map(([kind]) => kind).sort()).toEqual(["along", "in", "off", "yield"]);
    expect(comesOf(["in", "c:1"], undefined, true)).toEqual([]);
    // Nor does one that is parked come loose for them.
    expect(comesOf(["in", "thing:28"], kerb(BOAT), true)).toEqual([]);
    expect(comesOf(["along", "c:2"], undefined, true)).toEqual([]);
    expect(comesOf(["off"], rides(2), true)).toEqual([]);
    expect(comesOf(["yield"], undefined, true)).toEqual(["ann.givesIn: false -> true"]);
  });

  test("nobody breaks a tree of another land, whatever their page says", () => {
    const tree = (stays: boolean) => kerb(thing("thing:9", { what: "tree", stays }));
    expect(comesOf(["smash", "thing:9", 3, 4], tree(true))).toEqual([]);
    expect(comesOf(["smash", "thing:9", 3, 4], tree(false))).not.toEqual([]);
  });

  test("the numbers of all their lives go out as they are now, also when they change after that", () => {
    const { live, town, ann } = open();
    ann.stats.now.damage = 12;
    inner(live).hear(ann, ["stats"]);
    ann.stats.now.damage = 99;
    expect(town.events).toMatchObject([{ k: "stats", to: "ann", stats: { now: { damage: 12 } } }]);
  });

  test("nobody asked to hear about clothes yet", () => {
    const { live, ann } = open();
    live.dressed = null;
    expect(() => inner(live).hear(ann, ["look", null, null, null])).not.toThrow();
  });
});

describe("every report of one message", () => {
  /** What the town knows about who said it, at the moment that it does something with it. */
  const saidIn = (shop: number, h = 0) => {
    const { live, town, ann } = open();
    Object.assign(must(ann.pose), { shop });
    ann.hero.h = h;
    const seen: unknown[] = [];
    vi.spyOn(town.systems.casinos, "cough").mockImplementation(() => {
      seen.push(["cough", town.by, town.where, town.depth]);
    });
    vi.spyOn(town.systems.casinos, "stand").mockImplementation(() => {
      seen.push(["rise", town.by, town.where, town.depth]);
    });
    inner(live).take(ann, { ...NEUTRAL, n: 1, r: [["cough"], ["rise"]] });
    return { seen, live, town, ann };
  };

  test("the town knows whose it is and where they are, and nobody's any more after it", () => {
    const { seen, town } = saidIn(SHOP, 3);
    expect(seen).toEqual([
      ["cough", "ann", SHOP, 0],
      ["rise", "ann", SHOP, 0],
    ]);
    expect([town.by, town.where, town.depth]).toEqual([null, 0, 0]);
    // Under the ground it counts how deep they are.
    expect(saidIn(1, -6).seen).toEqual([
      ["cough", "ann", 1, -6],
      ["rise", "ann", 1, -6],
    ]);
  });

  test("the second one is judged with what the first one changed", () => {
    const both: Record<string, [readonly Report[], When?, boolean?]> = {
      "out of one car and into another": [
        [
          ["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, true],
          ["in", "c:4"],
        ],
        drives(1),
      ],
      "into a car, and it lands": [
        [
          ["in", "c:1"],
          ["jump", 20],
        ],
      ],
      "out of the car, and it lands": [
        [
          ["out", 3011, 2012, 0.5, 3, 4, 0.25, 1.5, 37, true],
          ["jump", 20],
        ],
        drives(1),
      ],
      "it lands twice at once": [
        [
          ["jump", 20],
          ["jump", 30],
        ],
        drives(1),
      ],
      "out of the seat, and into it as the driver": [
        [["off"], ["in", "c:2"]],
        all(rides(2), (o) => {
          o.bo.silent = 5;
        }),
      ],
      "they give in, and go on spending": [[["yield"], ["spend", 13]], undefined, true],
      "they pay, and lose the rest": [
        [
          ["pay", 12],
          ["bag", 3001, 2002, true],
        ],
      ],
      "the same car twice to a buyer": [[["sell"], ["sell"]], drives(1)],
      "two who help": [
        [
          ["help", "bo"],
          ["help", "bo"],
        ],
      ],
      "somebody who has nothing left": [
        [
          ["rob", "bo"],
          ["rob", "bo"],
        ],
      ],
      "a trailer that is gone, and then one that hangs there": [
        [
          ["hook", 5],
          ["hook", 5],
        ],
        drives(4),
      ],
    };
    const found = Object.entries(both).map(([name, given]) => [name, comesOfAll(...given)]);
    holds("two in one message", Object.fromEntries(found));
  });

  test("they are judged by where somebody was in the message before", () => {
    const { live, town, ann } = open();
    const asked = vi.spyOn(town.systems.desk, "suspects").mockReturnValue(undefined);
    const pose = must(ann.pose);
    ann.pose = { ...pose, shop: SHOP };
    const says = (n: number, shop: number) =>
      inner(live).take(ann, { ...NEUTRAL, n, p: { ...pose, shop }, r: [["wanted", 4]] });
    says(1, 0);
    expect(asked).toHaveBeenCalledTimes(1);
    says(2, SHOP);
    expect(asked).toHaveBeenCalledTimes(1);
    says(3, 0);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  test("each is heard once, however often it comes", () => {
    const { seen, live, ann } = saidIn(0);
    expect([seen.length, ann.done]).toEqual([2, 2]);
    // Number 2 comes once more, and number 3 is new.
    inner(live).take(ann, { ...NEUTRAL, n: 2, r: [["rise"], ["cough"]] });
    const heard = seen.map((one) => (one as unknown[])[0]);
    expect([heard, ann.done]).toEqual([["cough", "rise", "cough"], 3]);
  });
});
