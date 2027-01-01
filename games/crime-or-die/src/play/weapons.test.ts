/**
 * Every weapon, one by one: what a blow or a shot of it does to whoever or whatever stands there, when, and what it costs in bullets. Where
 * it is on the wheel, what comes out by itself in a car, what lies on the street, and how everything that flies gets there and goes off.
 *
 * `weapons.json` has all of it in words: what the town was asked, with metres from whoever holds the weapon, so many on the way they aim and
 * so many to the right of it. So a red line says which weapon does what else now. How to store it again: `map/testpins.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../drive/car";
import type { FenceKind } from "../drive/fencekind";
import { Finds } from "../features/finds/rules";
import { Shells, spotOf } from "../features/shells/rules";
import type { Shell } from "../features/shells/types";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import { pinsIn } from "../map/testpins";
import {
  ARMS,
  type ArmId,
  armOf,
  CARRIES,
  comesDown,
  isThrown,
  LATE,
  mostFor,
  NONE,
  numberOfArm,
  START,
  sharesWith,
  takesBullets,
  threatOf,
} from "../people/arms";
import { CREW, lookOf } from "../people/folk";
import type { Friend } from "../people/health";
import { type Cart, VENDORS, type Vendor } from "../shops/carts";
import type { Inside } from "../shops/inside";
import type { Piece } from "../shops/pieces";
import { unitsOf } from "../shops/units";
import type { Drop } from "./drop";
import { OUT_FIRST } from "./fight";
import { isWeapon, OFTEN } from "./findable";
import { FLAME, fuseOf, highAt, POOL, POOL_BURNS, POOL_HURTS, wideOf } from "./flying";
import { GROUPS, groupOf, nextOf, nextOfAll, ownIn } from "./groups";
import type { Kerb, Panel, Wall } from "./kerb";
import type { Loose } from "./loose";
import { PLAIN, testSpot } from "./testspot";
import { sameStreet } from "./teststreet";
import type { Town } from "./town";

const holds = pinsIn(new URL("./weapons.json", import.meta.url));
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const street = sameStreet(city, HERE);

const ids = ARMS.map((a) => a.id);
const nameOf = (number: number) => armOf(number).id;
const round = (n: number) => `${Math.round(n * 100) / 100 || 0}`;
/** In one line. `loud`: everybody on the street hears it, from where they stand. */
const brief = (lines: readonly string[]) =>
  lines.join(" / ").replaceAll("bang at 0|0 me, booms at 0|0", "loud");
/** For every weapon, by its name. */
const each = <T>(what: (number: number) => T): Record<string, T> =>
  Object.fromEntries(ids.map((id, n) => [id, what(n)]));

/** What a town can be asked for a weapon, and what each thing that it gets is. An `at` and a `push` are two numbers. */
const ASKED = {
  punch: ["who", "n", "push", "who", "n"],
  strike: ["n", "n", "push"],
  dent: ["who", "n", "push", "who"],
  smash: ["who", "push", "who"],
  tearDown: ["n", "at", "push", "n", "who"],
  trample: ["who", "push", "who"],
  torch: ["who", "push", "who"],
  scald: ["n", "n"],
  kindles: ["at", "n", "shop", "who"],
  shootsInto: ["who", "many", "who"],
  brawl: ["who", "n", "n", "blow", "who"],
  flash: ["n", "at"],
  bang: ["at", "who"],
} as const satisfies Partial<Record<keyof Town, readonly string[]>>;
/** And the fire in it. */
const LIT = { light: ["who"] } as const;
/** The same for whoever plays. */
const OWN = { cracks: ["at", "n", "push"], booms: ["at"], offends: ["who", "n", "n"] } as const;

/** An empty street with one player in it, who has every weapon and holds this one, and a list of all that is asked because of it. */
function stage(number: number) {
  const { me, hero, town, flow, seat, somebody } = street();
  const { fight, near } = me;
  /** Where they stand, and which way they aim. Not along the map, or half of the sums would be about nothing. */
  const from = { ...HERE, way: 0.6 };
  const there = (on: number, off = 0) => ({
    x: from.x + Math.cos(from.way) * on - Math.sin(from.way) * off,
    y: from.y + Math.sin(from.way) * on + Math.cos(from.way) * off,
  });
  const turned = (x: number, y: number) => {
    const [c, s] = [Math.cos(from.way), Math.sin(from.way)];
    return `${round(x * c + y * s)}|${round(y * c - x * s)}`;
  };
  const log: string[] = [];
  /** Whose ragdoll heard what hits them, and who was hit. */
  const [caused, struck]: [unknown[], unknown[]] = [[], []];
  const names = new Map<unknown, string>([[me, "me"]]);
  const say = (kinds: readonly string[], all: readonly unknown[]): string => {
    const left = [...all];
    const number = () => left.shift() as number;
    const one = (kind: string): string => {
      if (kind === "at") return `at ${turned(number() - from.x, number() - from.y)}`;
      if (kind === "push") return turned(number(), number());
      const v = left.shift();
      if (kind === "who") return names.get(v) ?? (v ? "somebody" : "nobody");
      if (kind === "many") return `${(v as unknown[]).length}`;
      if (kind === "arm") return nameOf(v as number);
      if (kind === "shop") return v === 0 ? "street" : "shop";
      if (kind === "blow") {
        const { vx, vy, hurts, burns } = v as { [k: string]: number };
        return `${turned(vx ?? 0, vy ?? 0)} ${hurts ? "hurts" : "-"} ${burns ? "burns" : "-"}`;
      }
      if (kind === "from") {
        const { x, y, dir } = v as { x: number; y: number; dir: number };
        return `${turned(x - from.x, y - from.y)} turned ${round(dir - from.way)}`;
      }
      return typeof v === "number" ? round(v) : `${v ?? "-"}`;
    };
    return kinds.map(one).join(" ");
  };
  for (const [name, kinds] of Object.entries(ASKED)) {
    vi.spyOn(town, name as "bang").mockImplementation((...all: unknown[]) => {
      log.push(`${name} ${say(kinds, all)}`);
      // On the street, and in a shop by their number.
      if (name === "punch") struck.push(all[0]);
      if (name === "brawl") struck.push((all[0] as Inside).people[all[1] as number]);
    });
  }
  vi.spyOn(town.systems.shells, "shoots").mockImplementation((...all) => {
    log.push(`launch ${say(["who", "arm", "from", "n", "n"], all)}`);
  });
  for (const [name, kinds] of Object.entries(LIT)) {
    vi.spyOn(town.systems.fire, name as "light").mockImplementation((...all: unknown[]) => {
      log.push(`${name} ${say(kinds, all)}`);
    });
  }
  for (const [name, kinds] of Object.entries(OWN)) {
    vi.spyOn(me, name as "cracks").mockImplementation((...all: unknown[]) => {
      log.push(`${name} ${say(kinds, all)}`);
      return 1;
    });
  }
  vi.spyOn(town.systems.callers, "loud").mockImplementation(() => {});
  vi.spyOn(me.mess, "noise").mockImplementation((what) => {
    log.push(`noise ${what}`);
  });
  vi.spyOn(me.mess, "ping").mockImplementation(() => {
    log.push("sparks");
  });
  vi.spyOn(town.systems.ragdolls, "because").mockImplementation((who, why) => {
    log.push(`because ${why}`);
    caused.push(who);
  });
  // Nothing stands there but what a test puts there.
  Object.assign(near, { kerbs: [], panels: [], carts: [] });
  const walls: Wall[] = [];
  vi.spyOn(near, "wallsAt").mockReturnValue(walls);
  const stands = () => {
    const [dx, dy] = [Math.cos(from.way), Math.sin(from.way)];
    Object.assign(hero, { ...there(0), h: 0, z: 0, down: 0, rides: null, dx, dy });
  };
  stands();
  // What a street puts back is only what is plain, and these are not.
  const looks = { dir: 0, until: Number.NEGATIVE_INFINITY };
  Object.assign(fight, { looks, late: { left: 0, aim: null }, blow: null, winds: null });
  fight.last.length = 0;
  fight.traces.length = 0;
  fight.wear(ARMS.map((a) => (a.gun ? 20 : 0)));
  if (armOf(number).mounted) names.set(seat("army-tank", from.way), "tank");
  else fight.take(number);
  // Whoever changes hands has to wait for a moment.
  Object.assign(fight, { rests: 0 });

  const person = (name: string, on: number, off = 0) => {
    const w = somebody(0);
    names.set(w, name);
    return Object.assign(w, there(on, off), { low: 0 });
  };
  /** Holds the button, or pulls and lets go of what they throw, until so many blows landed. What happened, each with its step. */
  const blows = (many = 1, more: number = 0): string[] => {
    const out: string[] = [];
    const thrown = isThrown(fight.arm.gun);
    const before = fight.blows;
    let after = 0;
    for (let k = 0; k < 400 && after <= more; k++) {
      const going = fight.blows - before < many;
      const fire = going && (!thrown || k % 4 < 2);
      fight.step({ ...HANDS_OFF, run: false, fire, aim: from.way, exact: true, far: 9 });
      if (!going && (!fight.blow || fight.blow.landed)) after++;
      if (log.length > 0) out.push(`${k}: ${log.splice(0).join(", ")}`);
    }
    // One by one and not as a list: who differs has the whole city in them, and that would be printed.
    const both = struck.splice(0);
    const isTheirs = caused.splice(0).map((who, k) => who === both[k]);
    expect(isTheirs, "whose ragdoll hears it").toEqual(both.map(() => true));
    return out;
  };
  return {
    ...{
      me,
      hero,
      town,
      flow,
      fight,
      near,
      walls,
      names,
      there,
      from,
      stands,
      person,
      blows,
      seat,
    },
  };
}
type Stage = ReturnType<typeof stage>;

/** By name, so a weapon may get more than these. */
const NUMBERS = [
  ...["id", "label", "verb", "every", "lands", "reach", "wide", "most", "people", "player", "car"],
  ...["push", "hurts", "breaks", "slow", "spins", "tears", "mounted"],
];
const OF_A_GUN = ["shot", "pellets", "spread", "box", "most", "eats", "again", "pierces"];

const at = { dx: 1, dy: 0, dice: 0.5, zone: "downtown", h: 0 } as const;
const WOOD: FenceKind = {
  ...{ name: "boards", high: 1.2, half: 0.1, breaks: 3, keeps: 0.9, climb: 1 },
};
const vendor = VENDORS[0] as Vendor;
/** Its long side is across the way they aim. */
const cartAt = (spot: { x: number; y: number }): Cart => ({
  ...{ ...spot, dx: -Math.sin(0.6), dy: Math.cos(0.6), key: "cart", vendor, seed: 1 },
});
const friend = (spot: { x: number; y: number }): Friend => ({
  ...{ id: "ann", name: "Ann", h: 0, shop: 0, state: "stand" },
  ...spot,
});
const still = { dir: 0.6, vx: 0, vy: 0, spin: 0, mass: 0 };

/** What can stand there, all of it within reach of a fist. */
const TARGETS: Record<string, (on: Stage) => void> = {
  "three people": ({ person }) => {
    person("left", 1, -0.5);
    person("middle", 1.1);
    person("right", 1, 0.5);
  },
  "a soldier": ({ person }) => {
    Object.assign(person("soldier", 1.1), { look: lookOf(CREW.soldier, 7) });
  },
  "a friend": ({ me, there }) => {
    me.friends = [friend(there(1.1))];
  },
  "a car": ({ town, seat, names, there, hero }) => {
    const own = hero.car;
    const car = seat("merrow", 0.6);
    // Nobody sits in it. But whoever has the cannon stays in their tank, so there it is further on.
    hero.car = own;
    Object.assign(car, there((own ? 8 : 0.9) + car.long / 2));
    names.set(car, "car");
    expect(town.loose.includes(car)).toBe(true);
  },
  "a thing, a tree, a fence and a cart": ({ near, names, there }) => {
    const thing: Kerb = { ...at, ...there(1), key: "thing:1", what: "loose", round: 0.4 };
    const tree: Kerb = { ...at, ...there(1.2, 0.3), key: "tree:1", what: "tree", round: 0.2 };
    const fence: Panel = { ...there(1.2), ...still, long: 2, wide: 0.2, key: "fence", kind: WOOD };
    Object.assign(near, { kerbs: [thing, tree], panels: [fence], carts: [cartAt(there(2.2))] });
    names.set(thing, "thing").set(tree, "tree").set(near.carts[0], "cart");
  },
  "a cart": ({ near, names, there }) => {
    near.carts = [cartAt(there(1.8))];
    names.set(near.carts[0], "cart");
  },
  "a shop window": ({ walls, there }) => {
    walls.push({ ...there(1.3), ...still, long: 0.3, wide: 6 });
  },
};

/** In the middle of a gun shop, with one of its people and some of its things before them. */
function goesIn({ me, names, from, stands, there, fight }: Stage) {
  const unit = [...me.flow.finder.everyHouse()]
    .flatMap((h) => unitsOf(city, h))
    .find((u) => u.kind.id === "guns" && !u.mall);
  if (!unit) throw new Error("Nobody sells guns here");
  me.goesInto(unit);
  const inside = me.inside as Inside;
  const [x, y] = inside.toMap(unit.wide / 2, unit.deep / 2);
  const [bx, by] = inside.toMap(unit.wide / 2, unit.deep / 2 + 1);
  Object.assign(from, { x, y, way: Math.atan2(by - y, bx - x) });
  stands();
  names.set(inside, "shop");
  const [a, b] = [unit.wide / 2, unit.deep / 2];
  const piece = (key: string, on: number, high: number): Piece => ({
    ...{ key, kind: WOOD, wall: false, outer: false, less: 0, high, takes: 1 },
    ...{ a0: a - 0.6, a1: a + 0.6, b0: b + on - 0.1, b1: b + on + 0.1 },
  });
  const pieces = [piece("table", 1.6, 0.8), piece("stool", 1.9, 0.5), piece("rack", 2.4, 2)];
  vi.spyOn(inside, "pieces", "get").mockReturnValue(pieces);
  vi.spyOn(inside, "wears").mockReturnValue(true);
  vi.spyOn(inside, "panic").mockImplementation(() => {});
  inside.people.length = 1;
  Object.assign(fight, { rests: 0 });
  const puts = (on: number) => {
    Object.assign(inside.people[0] as object, { a, b: b + on, down: 0, gone: false });
  };
  return { inside, puts, there };
}

describe("a blow or a shot", () => {
  test("when each one lands, how long it takes, and what it costs", () => {
    const took = each((n) => {
      const { fight, blows } = stage(n);
      const { left } = fight;
      const all = blows(3, 400).map((line) => line.split(/: (.*)/));
      const spent = left === null ? "nothing" : `${left - (fight.left ?? 0)} of ${left}`;
      const steps = all.map(([step]) => step).join(" ");
      // Three times the same, or this is longer.
      const what = [...new Set(all.map(([, line]) => line ?? ""))];
      return `${steps}, ${fight.blows} blows, ${spent}: ${brief(what)}`;
    });
    holds("three in a row", took);
  });

  test.each(Object.entries(TARGETS))("%s", (name, puts) => {
    const done = each((n) => {
      const on = stage(n);
      puts(on);
      return brief(on.blows());
    });
    holds(name, done);
  });

  test("in a shop: somebody, and then only the things behind them", () => {
    const done = each((n) => {
      if (armOf(n).mounted) return "Nobody takes it in there";
      const on = stage(n);
      const { puts } = goesIn(on);
      puts(1);
      const person = on.blows();
      puts(-3);
      return [brief(person), brief(on.blows())];
    });
    holds("in a shop", done);
  });

  test("out of a shop, through its window: from there on it is something on the street", () => {
    const sent = each((n) => {
      const on = stage(n);
      // The window is three metres away, and what stops it nine metres further.
      vi.spyOn(on.fight, "sight").mockReturnValue({ far: 12, out: 3, panes: [3] });
      return brief(on.blows()).match(/launch.*$/)?.[0] ?? "nothing flies";
    });
    const flies = Object.entries(sent).filter(([, line]) => line !== "nothing flies");
    const heard = "bang at 3|0 me, booms at 3|0, loud";
    // What goes on until something stops it has its whole reach, less those three metres.
    expect(Object.fromEntries(flies)).toEqual({
      molotov: "launch me molotov 3|0 turned 0 9 true",
      rocket: `launch me rocket 3|0 turned 0 29 true, ${heard}`,
      grenade: "launch me grenade 3|0 turned 0 9 true",
      launcher: `launch me launcher 3|0 turned 0 9 true, ${heard}`,
      fireworks: `launch me fireworks 3|0 turned 0 9 true, ${heard}`,
      cannon: `launch me cannon 3|0 turned 0 43 true, ${heard}`,
      teddy: "launch me teddy 3|0 turned 0 9 true",
    });
  });

  test("out of a car", () => {
    const done = each((n) => {
      if (armOf(n).mounted) return "It has its own";
      const on = stage(n);
      const car = on.seat("merrow", 0.2);
      on.names.set(car, "own car");
      on.person("somebody", 5);
      return `${on.fight.ready ? "ready" : "not in here"}. ${brief(on.blows())}`;
    });
    holds("out of a car", done);
  });

  test("where the camera looks after it, and how much it shakes", () => {
    const looks = each((n) => {
      const { fight, me, town, blows } = stage(n);
      me.shake = 0;
      blows();
      const { shake } = me;
      let steps = 0;
      const begun = town.now;
      const reach = fight.watch?.reach ?? null;
      for (; fight.watch && steps < 600; steps++) town.now += STEP;
      town.now = begun;
      return `${reach} for ${steps} steps, shakes ${round(shake)}`;
    });
    holds("camera", looks);
  });
});

describe("what somebody has", () => {
  test("every number of every weapon, and what follows from those", () => {
    const say = (again: unknown) => {
      const { name, price } = again as { name: string; price: number };
      return `${name} for ${price}`;
    };
    const told = (of: object | undefined, names: readonly string[]) =>
      names.flatMap((name) => {
        const v = (of as Record<string, unknown> | undefined)?.[name];
        return v === undefined ? [] : [`${name} ${Object(v) === v ? say(v) : v}`];
      });
    holds(
      "numbers",
      ARMS.map((a) => [...told(a, NUMBERS), ...told(a.gun, OF_A_GUN)].join(", ")),
    );
    holds(
      "sums",
      each((n) => {
        const { gun } = armOf(n);
        const is = [
          ...[isThrown(gun) && "thrown", comesDown(gun) && "comes down"],
          ...[takesBullets(gun) && "takes a box", isWeapon(nameOf(n)) && "a weapon to find"],
        ];
        return [
          `threat ${threatOf(n)}, start ${START[n]}, late ${LATE[n]}`,
          `most ${CARRIES.map((c) => mostFor(n, c)).join(" ")}`,
          `shares with ${sharesWith(n).map(nameOf).join(" ")}`,
          ...is.filter(Boolean),
        ].join(", ");
      }),
    );
  });

  test("the slices of the wheel, and what comes after what", () => {
    holds(
      "wheel",
      GROUPS.map((g, k) => `${k + 1} ${g.id} "${g.label}": ${g.arms.join(" ")}`),
    );
    const all = ARMS.map((a) => (a.mounted ? -1 : 5));
    const empty = ARMS.map((_, n) => (n === 2 ? NONE : 0));
    // Without bullets it is still theirs. In a tank nothing is, and no number at all is fists.
    expect(ownIn(1, empty).map(nameOf)).toEqual(["revolver"]);
    expect(GROUPS.flatMap((_, k) => ownIn(k, all, "cannon"))).toEqual([]);
    expect([groupOf(99), groupOf(0)]).toEqual([0, 0]);
    expect([nextOf(0, all), nextOfAll(0, all)].map(nameOf)).toEqual(["bat", "bat"]);
    holds(
      "the next one",
      each((n) => {
        const ways = ([1, -1] as const).flatMap((by) =>
          ([null, "guns", "fists"] as const).flatMap((only) => [
            nameOf(nextOf(n, all, only, by)),
            nameOf(nextOfAll(n, all, only, by)),
          ]),
        );
        return `${groupOf(n)}: ${ways.join(" ")}`;
      }),
    );
  });

  test("in a car a gun comes out by itself: the first of these that has bullets", () => {
    const { fight, seat } = stage(0);
    seat();
    const gear: number[] = ARMS.map((a) => (a.gun ? 1 : 0));
    const out: string[] = [];
    for (let k = 0; k < ids.length; k++) {
      Object.assign(fight, { armed: 1, before: 0, kept: null });
      fight.wear(gear);
      fight.step({ ...HANDS_OFF, run: false });
      if (!fight.arm.gun) break;
      out.push(fight.arm.id);
      // Not theirs any more, or the one that shares its bullets would fill it again.
      gear[fight.armed] = NONE;
    }
    holds("out of the window", out.join(" "));
    // What they held before the bat goes first, as long as it has bullets.
    Object.assign(fight, { armed: 1, before: numberOfArm("teddy"), kept: null });
    fight.wear(ARMS.map((a) => (a.gun ? 1 : 0)));
    fight.step({ ...HANDS_OFF, run: false });
    expect(fight.arm.id).toBe("teddy");
  });

  test("the whole list of those: no fists, no bat and no cannon. One without bullets stays where it is", () => {
    expect(OUT_FIRST).toEqual([
      ...["smg", "rifle", "pistol", "revolver", "shotgun", "minigun", "flamer"],
      ...["molotov", "grenade", "fireworks", "launcher", "rocket", "sniper", "teddy"],
    ]);
    const { fight, seat } = stage(0);
    seat();
    /** What they have in their hands after one step, with a bat in them. `before`: what they held before that. */
    const comes = (own: Partial<Record<ArmId, number>>, before: ArmId = "fists") => {
      Object.assign(fight, { armed: 1, before: numberOfArm(before), kept: null });
      fight.wear(ARMS.map(({ id }) => (id === "fists" || id === "bat" ? 0 : (own[id] ?? NONE))));
      fight.step({ ...HANDS_OFF, run: false });
      return fight.arm.id;
    };
    expect(comes({ smg: 0, rifle: 5 })).toBe("rifle");
    expect(comes({ smg: 0, rifle: 0, teddy: 1 })).toBe("teddy");
    expect(comes({ smg: 3, rocket: 0 }, "rocket")).toBe("smg");
    expect(comes({ smg: 3, rocket: 1 }, "rocket")).toBe("rocket");
    expect(comes({ smg: 0, rifle: 0 })).toBe("bat");
    expect(comes({})).toBe("bat");
  });
});

describe("what flies", () => {
  /** The town writes down what goes off. */
  function air(number: number, shop: number) {
    const { me, town } = street();
    const log: string[] = [];
    const spot = (x: number, y: number) => `${round(x - HERE.x)}|${round(y - HERE.y)}`;
    const write = (name: string, what: (...all: never[]) => unknown) =>
      vi.spyOn(town, name as "bang").mockImplementation(((...all: never[]) => {
        log.push(`${name} ${what(...all)}`);
      }) as never);
    write("burst", (o: { x: number; y: number }, bang: object) => {
      const how = Object.entries(bang).map(([k, v]) => `${k} ${v}`);
      return `${spot(o.x, o.y)} ${how.join(" ")}`;
    });
    write("boom", (x: number, y: number, _h: number, _s: number, _by: unknown, size?: number) => {
      return `${spot(x, y)} size ${size ?? "usual"}`;
    });
    write("show", ({ kind, size }: { kind: string; size: number }) => `${kind} ${size}`);
    vi.spyOn(town.systems.glass, "throughWindow").mockImplementation((x, y) => {
      log.push(`throughWindow ${spot(x, y)}`);
    });
    write("flash", (kind: string, x: number, y: number) => `${kind} ${spot(x, y)}`);
    write("throwsDown", (x: number, y: number) => spot(x, y));
    for (const name of ["catches", "light"] as const) {
      vi.spyOn(town.systems.fire.spread, name).mockImplementation(((
        x: number,
        y: number,
        ...all: number[]
      ) => {
        log.push(`spread ${name} ${spot(x, y)} ${all.slice(0, 4).map(round).join(" ")}`);
      }) as never);
    }
    Object.assign(me.near, { kerbs: [], panels: [], carts: [] });
    vi.spyOn(me.near, "wallsAt").mockReturnValue([]);
    const shells = new Shells(town);
    shells.launch(me, number, { ...HERE, h: 0, dir: 0 }, 12, me.near, shop);
    return { me, town, shells, log };
  }

  test.each([
    ["on the street", 0],
    ["in a shop", 77],
  ])("%s: how high it is on its way, when it goes off, and how", (name, shop) => {
    const flown = each((n) => {
      const { shells, log } = air(n, shop);
      const [shell] = shells.all;
      if (!shell) return "It does not fly";
      const way: string[] = [];
      for (let k = 1; k < 400 && shells.all.length > 0; k++) {
        if (k % 20 === 0) way.push(`${round(shell.gone)}^${round(spotOf(shell).z)}`);
        shells.step();
        if (shells.all.length === 0) way.push(`off after ${k} steps`);
      }
      return [`${shell.what} ${way.join(" ")}`, brief(log.slice(0, 6))];
    });
    holds(`flies ${name}`, flown);
  });

  test("how wide it is where it comes down, how long it lies there, and how high it goes", () => {
    const kinds = [...new Set(ARMS.flatMap((a) => (a.gun ? [a.gun.shot] : [])))];
    holds(
      "shots",
      Object.fromEntries(
        kinds.map((what) => {
          const high = [0.25, 0.5, 0.9].map((part) => round(highAt(what, part, 14)));
          return [what, `wide ${wideOf(what)}, lies ${fuseOf(what)}, high ${high.join(" ")}`];
        }),
      ),
    );
  });

  test("a bottle and a firework go through a window as high as they came, for who threw them, and not in a shop", () => {
    for (const [id, shop, many] of [
      ["molotov", 0, 1],
      ["fireworks", 0, 1],
      ["rocket", 0, 0],
      ["molotov", 77, 0],
      ["fireworks", 77, 0],
    ] as const) {
      const { town, shells } = air(numberOfArm(id), shop);
      const [shell] = shells.all;
      if (!shell) throw new Error(`${id} does not fly`);
      vi.spyOn(town, "closest").mockReturnValue(null);
      // Off the deck of a ship: its fire falls down to the sea, and a window is still asked at the height where it was.
      const under = vi.spyOn(town.systems.ships, "under");
      under.mockImplementation((x) => (x === shell.x ? {} : null) as never);
      const bob = { name: "bob" } as unknown as typeof shell.by;
      Object.assign(shell, { h: 0.4, by: bob });
      const through = vi.spyOn(town.systems.glass, "throughWindow").mockImplementation(() => {});
      for (let k = 0; k < 400 && shells.all.length > 0; k++) shells.step();
      const calls = through.mock.calls.map(([, , h, by]) => [h, by]);
      expect([id, shop, calls]).toEqual([id, shop, many ? [[0.4, bob]] : []]);
    }
  });

  test("how high each one is three metres on: what comes down goes up first, and the others fly straight", () => {
    const high = ids.flatMap((id, n) => {
      const [shell] = air(n, 0).shells.all;
      return shell ? [`${id} ${round(spotOf({ ...shell, gone: 3 }).z)}`] : [];
    });
    expect(high).toEqual([
      ...["molotov 2.6", "rocket 1.15", "grenade 2.6", "launcher 1.54", "fireworks 1.54"],
      ...["cannon 1.95", "teddy 2.6"],
    ]);
  });

  test("the fire of a bottle: how wide, for how long and how hot. And out of a car a shot is as much faster as the car goes that way", () => {
    expect([POOL, POOL_BURNS, POOL_HURTS, FLAME]).toEqual([2.6, 7, 14, 1.1]);
    const { me, shells, town } = air(numberOfArm("molotov"), 0);
    vi.spyOn(town, "closest").mockReturnValue(null);
    let steps = 0;
    for (; shells.all.length > 0; steps++) shells.step();
    expect([shells.pools.length, shells.pools[0]?.wide]).toEqual([1, 2.6]);
    for (steps = 0; shells.pools.length > 0; steps++) shells.step();
    // Seven seconds, after the step in which it lands.
    expect(steps).toBe(420);
    const rush = (vx: number, vy: number, dir: number) => {
      const out = { vx, vy } as Loose;
      shells.launch(me, numberOfArm("rocket"), { ...HERE, h: 0, dir }, 12, me.near, 0, out);
      const shell = shells.all.pop() as Shell;
      return [shell.rush, shell.out === out];
    };
    expect(rush(10, 0, 0)).toEqual([10, true]);
    expect(rush(0, 6, Math.PI / 2)).toEqual([expect.closeTo(6, 6), true]);
    // Backwards out of a car it goes as fast as from the street.
    expect(rush(10, 0, Math.PI)).toEqual([0, true]);
  });

  test("below the police helicopter only a rocket goes up into it", () => {
    const into = ids.filter((_, n) => {
      const { town, shells } = air(n, 0);
      const { helicopters } = town.systems;
      const hit = vi.spyOn(helicopters, "hit").mockImplementation(() => {});
      const flying = { x: HERE.x + 6, y: HERE.y, h: 0, falls: null };
      vi.spyOn(helicopters, "flying", "get").mockReturnValue(flying as never);
      for (let k = 0; k < 60; k++) shells.step();
      return hit.mock.calls.length > 0;
    });
    expect(into).toEqual(["rocket"]);
  });

  test("a page that hears the bang puts away what lies there, and not what still waits", () => {
    const gone = each((n) => {
      const { shells } = air(n, 0);
      const [shell] = shells.all;
      if (!shell) return "It does not fly";
      const when = [0, 0.3, 0.7, 1.3, 1.9, 2.3].filter((lies) => {
        shells.all.splice(0, 9, { ...(shell as Shell), gone: 12, lies });
        shells.over(HERE.x + 12, HERE.y, 2);
        return shells.all.length === 0;
      });
      return `after ${when.join(" ")}`;
    });
    holds("put away", gone);
  });
});

describe("what lies on the street", () => {
  /** What the ground was asked, and a code of it: where each thing would lie, and how far off a pavement may be. */
  const asked: string[] = [];
  /** A city without an end. In a fifth of it there is no street, and elsewhere the pavement is a metre to one side or the other. */
  const lying = (root: string, home: { x: number; y: number } | null) => {
    asked.length = 0;
    const pavement = (x: number, y: number, _: unknown, far: number) => {
      asked.push(`${x.toFixed(3)} ${y.toFixed(3)} ${far}`);
      const sort = Math.floor(x) % 5;
      return { x: x + (sort > 1 ? 1 : 0), y: y + (sort === 1 ? 1 : 0) };
    };
    const town = { flow: { city: { root } }, ground: { pavement } } as unknown as Town;
    const finds = new Finds(town);
    finds.home = home;
    const parts = finds as unknown as {
      partOf(i: number, j: number): Omit<Drop, "id"> | null;
    };
    // Once they know what lies there, it stays that.
    expect(parts.partOf(3, 4)).toBe(parts.partOf(3, 4));
    asked.length = 0;
    return Array.from({ length: 10_000 }, (_, k) =>
      // That one is not among these, so each of them is worked out here.
      parts.partOf((k % 100) + 10, Math.floor(k / 100)),
    );
  };
  const named = (all: ReturnType<typeof lying>) =>
    all.map((d) => (d ? `${d.what}${d.much || ""}` : "-"));

  test("what the dice choose from, in the order that they walk along it: no fists, no bat, no cannon and no bear", () => {
    expect(OFTEN).toEqual([
      ["bullets", 28],
      ["health", 24],
      ["crate", 15],
      ["armour", 11],
      ["pistol", 7],
      ["molotov", 6],
      ["grenade", 5],
      ["shotgun", 4],
      ["smg", 3],
      ["fireworks", 2],
      ["flamer", 1],
      ["rocket", 1],
      ["launcher", 1],
      ["minigun", 0.5],
      ["revolver", 3],
      ["rifle", 1.5],
      ["sniper", 0.7],
    ]);
  });

  test("ten thousand parts of a city: how often each thing lies there, and where", () => {
    const drops = lying("a city", null);
    const all = named(drops);
    // Where each really lies: on the pavement, and not where the dice said.
    const exact = drops.flatMap((d) => {
      if (!d) return [];
      const { what, x, y, h, much, from, shop } = d;
      return [`${what} ${x.toFixed(3)} ${y.toFixed(3)} ${h} ${much} ${from} ${shop}`];
    });
    holds("the drops", { first: exact.slice(0, 5), all: hashText(exact.join()) });
    const many: Record<string, number> = {};
    for (const one of all) {
      const what = one.replace(/\d+/, "");
      many[what] = (many[what] ?? 0) + 1;
    }
    holds("ten thousand parts", many);
    holds("where", { first: all.slice(0, 40).join(" "), all: hashText(all.join()) });
    holds("the spots", { first: asked.slice(0, 3), all: hashText(asked.join()) });
  });

  test("no weapon lies close to where everybody begins: there is first aid in its place", () => {
    const far = named(lying("a city", null));
    const other = [1000, 2500, 4000, 5500, 7000].flatMap((x) => {
      const near = named(lying("a city", { x, y: 4000 }));
      return far.flatMap((one, k) => (one === near[k] ? [] : [`${one} ${near[k]}`]));
    });
    expect(other.length).toBeGreaterThan(9);
    for (const line of other) {
      const [was, now] = line.split(" ") as [string, string];
      expect([isWeapon(was), now]).toEqual([true, "health"]);
    }
    holds("close to home", other.map((line) => line.split(" ")[0]).join(" "));
  });
});
