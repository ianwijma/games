/**
 * What a page does with all that it holds after a break in the connection, after a night, and in every picture: whom it asks, in which
 * order, and what it leaves alone. Everything is there at the same time, because somebody who is forgotten only shows when they had something.
 *
 * What is theirs after a break, and what of it counts: `pagehears-break.test.ts`. What each piece does by itself: `pagepieces.test.ts`.
 */
import { afterEach, describe, expect, test, vi } from "vitest";
import { FLEET } from "../drive/vehicles";
import { withQuays } from "../map/quays";
import { numberOfArm } from "../people/arms";
import { FOLK } from "../people/folk";
import type { Kind } from "../people/look";
import { body, car, carLook, folkLook, HERE, near, pierCity, quiet, walker } from "./testnear";
import { Page } from "./testroom";
import { type Near, packNear } from "./wire";

const city = withQuays(pierCity(HERE.x + 20, HERE.y));

afterEach(() => {
  vi.restoreAllMocks();
});

function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}
/** What is private in the traffic, on the street and with the callers of a page: only how many they have counts here. */
const sizeOf = (o: object, name: string) =>
  (o as Record<string, Map<unknown, unknown>>)[name]?.size;

/** One message about everything that a page keeps. */
const NEWS: Partial<Near> = {
  cars: [7, 8].map((id) => car(id, { look: carLook({ was: id, aboard: 0 }) })),
  bodies: [
    body(1, {
      look: {
        vehicle: FLEET.findIndex((v) => v.name === "cab"),
        ...{ colour: [9, 8, 7], dice: 0.3, trailer: null },
      },
    }),
  ],
  walkers: [walker(3, { look: { look: folkLook(FOLK[0] as Kind), hangs: false } })],
  cranes: [{ key: "spot:0:1", mine: false, turn: 1, out: 10, high: 20 }],
  rafts: [
    {
      ...{ id: 5, ...near(23, 1.5), dir: 0, vx: 0, vy: 0, spin: 0 },
      look: { stamp: 9, keys: ["pier:0:0:0:0", "pier:0:0:1:0"] },
    },
  ],
  air: {
    ...{ ...near(0, 0), h: 9, dir: 1, lx: 0, ly: 0, sees: false, whole: 1, falls: false },
    ...{ army: false, gun: "off", gx: 0, gy: 0 },
  },
  fires: [{ ...near(1, 1), h: 0, left: 5, water: 0 }],
  pools: [{ ...near(4, 1), h: 0, left: 3, wide: 2, mine: false }],
};

/** The page of somebody at sea who holds a car on their hook, that the town does not know of. */
function full() {
  const page = new Page("ann", city);
  page.hears(100, 100, packNear(quiet()).text, "", []);
  const { mirror, me, flow } = page;
  const shows = (now: number) =>
    flow.advance(now, { x0: HERE.x, y0: HERE.y, x1: HERE.x, y1: HERE.y });
  const hears = (t: number) => mirror.hear(t, quiet(NEWS));
  hears(100.1);
  shows(100.1);
  me.machines.holds = must(mirror.numbered(7));
  mirror.step();
  hears(100.2);
  const { shells, mess, effects, names } = mirror;
  const { callers, dealers } = mirror.systems;
  shells.launch(me, numberOfArm("rocket"), { ...HERE, h: 0, dir: -Math.PI / 2 }, 30, me.near, 0);
  mess.stains.push({} as never);
  dealers.sold.set("cab", 2);
  (callers as unknown as { looks: Map<number, unknown> }).looks.set(4, new Map());
  effects.push({ kind: "glass", ...HERE, since: 0, size: 1 });
  names.set("thing:1", { x: 1, y: 2, epoch: 0 });
  /** What there is of everything. */
  const has = () => ({
    ...{ traffic: sizeOf(mirror.traffic, "puppets"), street: sizeOf(mirror.street, "folk") },
    ...{ cranes: mirror.systems.docks.cranes.size, doubts: mirror.systems.docks.doubts },
    ...{ had: mirror.systems.docks.had !== null, floats: mirror.systems.rafts.floats.size },
    ...{ rafts: mirror.systems.rafts.all.length, air: mirror.systems.helicopters.flying !== null },
    ...{ fires: mirror.systems.fire.all.length, effects: effects.length },
    ...{ shells: shells.all.length, pools: shells.pools.length },
    ...{ stains: mess.stains.length, sold: dealers.sold.get("cab") },
    ...{ callers: sizeOf(callers, "looks"), names: names.size },
  });
  return { mirror, me, flow, shows, hears, has };
}
/** What `full` has of everything. */
const ALL = {
  ...{ traffic: 1, street: 1, cranes: 1, doubts: 1, had: true, floats: 1, rafts: 1, air: true },
  ...{ fires: 1, effects: 1, shells: 1, pools: 1, stains: 1, sold: 2, callers: 1, names: 1 },
};
/** What is gone after a break: all that goes from one message to the next one. */
const BROKEN = { traffic: 0, street: 0, cranes: 0, doubts: 0, floats: 0 };

/** Writes down what is asked, the same thing once in a row. */
function notes() {
  const said: string[] = [];
  const says = (word: string) => {
    if (said.at(-1) !== word) said.push(word);
  };
  /** Says it when somebody calls this, and lets them. */
  const called = <T extends object>(o: T, name: keyof T & string, word: string) => {
    const run = o[name] as (...given: unknown[]) => unknown;
    vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {
      says(word);
      return run.apply(this, given);
    } as never);
  };
  /** Says it when somebody reads this, or sets it. */
  const touched = (o: object, name: string, word: string, how: "get" | "set") => {
    let own = (o as Record<string, unknown>)[name];
    Object.defineProperty(o, name, {
      configurable: true,
      get() {
        if (how === "get") says(word);
        return own;
      },
      set(v) {
        if (how === "set") says(word);
        own = v;
      },
    });
  };
  /** Says it when this list is emptied. */
  const emptied = (o: object, name: string, word: string) => {
    const list = new Proxy((o as Record<string, unknown[]>)[name] as unknown[], {
      set(all, key, v) {
        if (key === "length" && v === 0) says(word);
        return Reflect.set(all, key, v);
      },
    });
    Object.defineProperty(o, name, { configurable: true, value: list });
  };
  return { said, called, touched, emptied };
}

describe("a break in the connection", () => {
  test("only what goes from one message to the next is gone", () => {
    const { mirror, has } = full();
    expect(has()).toEqual(ALL);
    mirror.forget();
    expect(has()).toEqual({ ...ALL, ...BROKEN });
  });

  test("first who moves by themselves here, and then the loose cars", () => {
    const { mirror, me } = full();
    const { said, called } = notes();
    const [seven, eight] = [7, 8].map((id) => must(mirror.numbered(id)));
    called(
      (mirror.traffic as unknown as { puppets: Map<number, unknown> }).puppets,
      "clear",
      "traffic",
    );
    called((mirror.street as unknown as { folk: Map<number, unknown> }).folk, "clear", "street");
    called(mirror.systems.docks.cranes, "clear", "cranes");
    called(mirror.systems.rafts.floats, "clear", "rafts");
    called(mirror, "remove", "a loose car");
    called(mirror.byId, "clear", "all numbers");
    called(mirror.cars, "set", "what is theirs");
    mirror.forget();
    expect(said).toEqual([
      ...["traffic", "street", "cranes", "rafts", "a loose car", "all numbers", "what is theirs"],
    ]);
    // On their hook it stays theirs.
    expect(me.machines.holds).toBe(seven);
    expect(mirror.loose).toEqual([seven]);
    expect(mirror.loose).not.toContain(eight);
  });
});

describe("a night", () => {
  test("is a break too, and nothing of yesterday is left but what there is no news of yet", () => {
    const { mirror, has } = full();
    mirror.dawn();
    expect(has()).toEqual({
      ...{ ...ALL, ...BROKEN, had: false, names: 0, effects: 0 },
      ...{ fires: 0, shells: 0, pools: 0, stains: 0, callers: 0 },
      // They want one more of those again.
      sold: 1,
    });
  });

  test("first the break, then what was gone is back, and then what is left of yesterday", () => {
    const { mirror } = full();
    const { said, called, emptied } = notes();
    called(
      (mirror.traffic as unknown as { puppets: Map<number, unknown> }).puppets,
      "clear",
      "traffic",
    );
    called(mirror.systems.rafts.floats, "clear", "rafts");
    called(mirror.cars, "set", "what is theirs");
    called(mirror.stands, "bringBack", "what was gone");
    called(mirror.names, "clear", "its names");
    emptied(mirror.systems.fire, "all", "trees that burn");
    emptied(mirror, "effects", "effects");
    emptied(mirror.systems.shells, "all", "rockets");
    emptied(mirror.systems.shells, "pools", "burning bottles");
    called(mirror.mess, "clean", "mess");
    called(mirror.systems.dealers, "overnight", "buyers");
    called(mirror.systems.callers, "forgets", "phone calls");
    mirror.dawn();
    expect(said).toEqual([
      ...["traffic", "rafts", "what is theirs", "what was gone", "its names", "trees that burn"],
      ...["effects", "rockets", "burning bottles", "mess", "buyers", "phone calls"],
    ]);
  });
});

/** So it does not matter at which moment of a break or a night these two go. */
test("nobody asks meanwhile what was on their hook, or how long the town doubts it", () => {
  for (const what of ["forget", "dawn"] as const) {
    const { mirror } = full();
    const { said, touched } = notes();
    touched(mirror.systems.docks, "had", "had", "get");
    touched(mirror.systems.docks, "doubts", "doubts", "get");
    mirror[what]();
    expect(said, what).toEqual([]);
  }
});

describe("a picture", () => {
  /** Says who is put on their spot in the next picture, in that order. */
  const order = ({ mirror, flow, shows }: ReturnType<typeof full>, now: number) => {
    const { said, called, touched } = notes();
    touched(flow, "bodies", "traffic", "set");
    touched(flow.people, "walkers", "street", "set");
    touched(must(mirror.numbered(8)), "x", "a loose car", "set");
    touched(must(mirror.systems.helicopters.flying), "dir", "the helicopter", "set");
    called(flow.works.mine, "set", "hooks");
    shows(now);
    return said;
  };

  test("the traffic, the street, the loose cars, the helicopter, and what hangs on the hooks", () => {
    expect(order(full(), 100.2)).toEqual([
      ...["traffic", "street", "a loose car", "the helicopter", "hooks"],
    ]);
  });

  test("everybody gets the same moment: of the picture, and of the last message before it", () => {
    const own = full();
    const { mirror, flow, shows } = own;
    shows(100.2);
    // Nothing moves in the news, but who is not in a message any more is gone from the moment of that one.
    mirror.hear(100.3, quiet({ rafts: NEWS.rafts as never }));
    const there = () => [
      ...[flow.bodies.length, flow.people.walkers.length, mirror.numbered(8) ? 1 : 0],
    ];
    shows(100.29);
    expect(there()).toEqual([1, 1, 1]);
    shows(100.3);
    expect(there()).toEqual([0, 0, 0]);
  });
});
