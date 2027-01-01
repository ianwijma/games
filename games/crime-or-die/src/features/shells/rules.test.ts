/**
 * What flies for a while, and the fire of a bottle, on a street of paper: how it gets there, what stops it and what does not, what the town is
 * asked when it lands, and who burns in a pool. Everything stands right before or right behind the point where it begins to count, and of
 * nearly everything there are two. Each weapon one by one: `weapons.test.ts`. On a page: `room/mirror/shells.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { STEP } from "../../drive/car";
import { type ArmId, numberOfArm } from "../../people/arms";
import { FUSE, highAt, POOL, POOL_BURNS, type Pool, wideOf } from "../../play/flying";
import type { Guest } from "../../play/guest";
import type { Nearby } from "../../play/nearby";
import { PATROL } from "../../play/officer";
import { paperStreet, type Told } from "../../play/testshells";
import { Shells, spotOf } from "./rules";

const near = (n: number) => expect.closeTo(n, 6);
const EAST = { x: 0, y: 0, h: 0, dir: 0 };

/** A street with nothing in it, and somebody who throws and shoots from the middle of it. */
function start() {
  const on = paperStreet();
  const shells = new Shells(on.town);
  Object.assign(on.town.systems, { shells });
  const ann = on.guest("ann", 0, 0);
  const sends = (
    id: ArmId,
    { by = ann as Guest | null, from = {}, far = 12, shop = 0, around = ann.near as Nearby } = {},
  ) => {
    shells.launch(by, numberOfArm(id), { ...EAST, ...from }, far, around, shop);
    const shell = shells.all.at(-1);
    if (!shell) throw new Error(`${id} does not fly`);
    return shell;
  };
  const steps = (many: number) => {
    for (let k = 0; k < many; k++) shells.step();
  };
  /** Until nothing flies any more. How many steps that took. */
  const lands = () => {
    let many = 0;
    for (; shells.all.length > 0 && many < 1000; many++) shells.step();
    return many;
  };
  const pool = (more: Partial<Pool> = {}): Pool => {
    const own = { x: 0, y: 0, h: 0, left: 5, by: ann as Guest | null, shop: 0, wide: POOL };
    shells.pools.push({ ...own, ...more });
    return shells.pools.at(-1) as Pool;
  };
  return { ...on, shells, ann, sends, steps, lands, pool };
}
type On = ReturnType<typeof start>;
const whats = (all: readonly Told[]) => all.map(([what]) => what);
/** How far to the east the first of these was. */
const eastOf = ([first]: readonly Told[]) => (first?.[1] as { x: number } | undefined)?.x;

describe("on its way", () => {
  test("a rocket goes 27 metres a second, straight on, whichever way it is turned", () => {
    for (const dir of [0, 0.6, 2.2, -0.9]) {
      const { sends, steps } = start();
      const shell = sends("rocket", { from: { x: 3, y: -4, h: 2, dir }, far: 30 });
      steps(10);
      const far = 27 * STEP * 10;
      expect(shell.gone).toBeCloseTo(far, 6);
      const [x, y] = [3 + Math.cos(dir) * far, -4 + Math.sin(dir) * far];
      expect(spotOf(shell)).toEqual({ x: near(x), y: near(y), z: 1.15 });
    }
  });

  test("something thrown goes up and comes down again, and what comes out of a tube stays lower", () => {
    const { sends } = start();
    const [thrown, lobbed] = [sends("molotov"), sends("launcher")];
    const highs = (shell: typeof thrown) => [0, 6, 12].map((gone) => spotOf({ ...shell, gone }).z);
    expect(highs(thrown)).toEqual([near(1.3), near(0.65 + 2.3), near(0)]);
    expect(highs(lobbed)).toEqual([near(1.3), near(0.65 + 0.8), near(0)]);
    // Less than a metre is a way too.
    expect(spotOf({ ...thrown, far: 0.5, gone: 0.25 }).z).toBeCloseTo(
      highAt("molotov", 0.5, 0.5),
      9,
    );
    // What goes no distance at all is there already.
    expect(spotOf({ ...thrown, far: 0, gone: 0 }).z).toBeCloseTo(highAt("molotov", 1, 0), 9);
  });

  test("a grenade bounces twice where it lies, and then it is still", () => {
    const { sends } = start();
    const shell = sends("grenade");
    const high = (lies: number) => spotOf({ ...shell, gone: 12, lies }).z;
    for (const lies of [0.1, 0.4, 0.6]) {
      const hop = Math.abs(Math.sin(lies * 9)) * (0.32 - lies * 0.45);
      expect(high(lies)).toBeCloseTo(0.08 + hop, 9);
    }
    expect([high(0.72), high(1.1)]).toEqual([0.08, 0.08]);
  });

  test("out of a car it is as much faster as that car goes that way, and never slower", () => {
    const { shells, ann, car, loose, heard } = start();
    const gone = (vx: number, vy: number, dir: number, who: "car" | "rides") => {
      loose.length = 0;
      const own = car("own", 0, 0, { vx, vy });
      Object.assign(ann.hero, { car: null, rides: null, [who]: own });
      shells.shoots(ann, numberOfArm("rocket"), { ...EAST, dir }, 30, false);
      shells.step();
      const [shell] = shells.all.splice(0);
      expect([shell?.out === own, shell?.by === ann]).toEqual([true, true]);
      return (shell?.gone ?? 0) / STEP;
    };
    expect(gone(10, 4, 0, "car")).toBeCloseTo(37, 6);
    expect(gone(10, 4, Math.PI / 2, "rides")).toBeCloseTo(31, 6);
    expect(gone(3, 4, Math.atan2(4, 3), "car")).toBeCloseTo(32, 6);
    expect(gone(10, 4, Math.PI, "car")).toBeCloseTo(27, 6);
    expect(heard()).toEqual([]);
  });

  test("it flies where who sent it is: in their shop, or on the street when it went out of the window", () => {
    const { shells, guest } = start();
    const [bob, cas] = [guest("bob", 5, 0, { shop: 77 }), guest("cas", 9, 0, { shop: 88 })];
    for (const who of [bob, cas]) {
      // When nobody says so it does not go out of the window.
      for (const out of [undefined, true]) shells.shoots(who, numberOfArm("rocket"), EAST, 9, out);
    }
    const all = shells.all.map((s) => [s.by === bob, s.near === bob.near, s.shop, s.out]);
    expect(all).toEqual([
      [true, true, 77, null],
      [true, true, 0, null],
      [false, false, 88, null],
      [false, false, 0, null],
    ]);
    expect(shells.all[2]?.near === cas.near).toBe(true);
  });

  test("bullets, a flame and a fist do not fly", () => {
    const { shells, ann } = start();
    for (const id of ["pistol", "minigun", "flamer", "bat", "fists"] as const) {
      shells.launch(ann, numberOfArm(id), EAST, 9, ann.near, 0);
    }
    expect(shells.all).toEqual([]);
  });

  test("two in the air know nothing of each other, and one that lands does not skip the one behind it", () => {
    const { shells, sends, steps, heard, guest } = start();
    const bob = guest("bob", 40, 40);
    const [short, long, last] = [
      sends("rocket", { far: 1 }),
      sends("launcher", { by: bob, from: { y: 20 }, far: 10 }),
      sends("rocket", { by: bob, from: { y: 30 }, far: 1 }),
    ];
    steps(2);
    expect([short.gone, long.gone, last.gone]).toEqual([near(0.9), near(0.8), near(0.9)]);
    steps(1);
    expect(shells.all.map((s) => s === long)).toEqual([true]);
    expect(long.gone).toBeCloseTo(1.2, 6);
    expect(heard("burst").map(([, at, , by]) => [at, by])).toEqual([
      [{ x: 1, y: 0, h: 0 }, "ann"],
      [{ x: 1, y: 30, h: 0 }, "bob"],
    ]);
  });
});

describe("what stops it", () => {
  /** Where a rocket of this one ends that could go 20 metres, with this in the street. */
  const ends = (puts: (on: On) => void, how: Parameters<On["sends"]>[1] = {}) => {
    const on = start();
    puts(on);
    on.sends("rocket", { far: 20, ...how });
    on.lands();
    return eastOf(on.heard("burst"));
  };
  const FREE = 20;

  test("a wall, a tree, a car, the traffic and somebody on the street: right where each begins", () => {
    expect(ends(() => {})).toBe(FREE);
    expect(ends((on) => on.wall(on.ann.near, 9, 0))).toBeCloseTo(8.8, 6);
    expect(
      ends(({ kerb, ann }) => kerb("tree", ann.near, "tree", 9, 0, { round: 0.3 })),
    ).toBeCloseTo(8.7, 6);
    expect(ends(({ car }) => car("car", 9, 0, { long: 4, wide: 2 }))).toBeCloseTo(7, 6);
    expect(ends(({ body }) => body("bus", 9, 0))).toBeCloseTo(7, 6);
    expect(ends(({ walker }) => walker("walker", 9, 0))).toBeCloseTo(8.55, 6);
    // The closest of them, and that is not the first.
    const two = ({ walker }: On) => [walker("far", 9, 0), walker("close", 6, 0)];
    expect(ends(two)).toBeCloseTo(5.55, 6);
  });

  test("it looks from where it is, also on a way at a slant", () => {
    const { walker, sends, lands, heard } = start();
    const dir = -0.9;
    walker("on its way", 5 + Math.cos(dir) * 9, 5 + Math.sin(dir) * 9);
    walker("the other way", 5 + Math.cos(dir) * 4, 5 - Math.sin(dir) * 4);
    sends("rocket", { from: { x: 5, y: 5, dir }, far: 20 });
    lands();
    const at = { x: near(5 + Math.cos(dir) * 8.55), y: near(5 + Math.sin(dir) * 8.55), h: 0 };
    expect(heard("burst").map(([, spot]) => spot)).toEqual([at]);
  });

  test("not what is higher or lower than it flies, and not what stands round somebody else", () => {
    expect(ends(({ walker }) => walker("below", 9, 0, { low: -1.6 }))).toBe(FREE);
    expect(
      ends(({ walker }) => walker("as high", 9, 0, { low: 2 }), { from: { h: 2 } }),
    ).toBeLessThan(9);
    expect(ends((on) => on.wall(on.guest("bob", 50, 0).near, 9, 0))).toBe(FREE);
  });

  test("never the car that it came out of, also when that is not the only one", () => {
    const { shells, ann, car, lands, heard } = start();
    car("other", 15, 0, { long: 4, wide: 2 });
    const own = car("own", 1, 0, { long: 4, wide: 2 });
    Object.assign(ann.hero, { car: own });
    shells.shoots(ann, numberOfArm("rocket"), EAST, 20, false);
    lands();
    const [[, at, , by, , out]] = heard("burst") as [Told];
    expect([at, by, out]).toEqual([{ x: near(13), y: 0, h: 0 }, "ann", "own"]);
  });

  test("another player, when friendly fire is on: but not who sent it, who is away, or who sits in a car", () => {
    const stands = (more: object = {}, before: (on: On) => void = () => {}) =>
      ends((on) => {
        before(on);
        on.guest("bob", 9, 0, more as { [k: string]: unknown });
      });
    const off = ({ town }: On) => Object.assign(town, { friendlyFire: false });
    expect(stands()).toBeCloseTo(8.55, 6);
    expect(stands({}, off)).toBe(FREE);
    expect(stands({ away: true })).toBe(FREE);
    for (const sits of ["car", "rides"]) expect(stands({ hero: { [sits]: {} } })).toBe(FREE);
    expect(stands({ hero: { h: 3 } })).toBe(FREE);
    // Who sent it walks into its way themselves. It goes on to the one behind them.
    const walksIn = ({ ann }: On) => Object.assign(ann.hero, { x: 5 });
    expect(ends(walksIn)).toBe(FREE);
    expect(stands({}, walksIn)).toBeCloseTo(8.55, 6);
  });

  test("whose it is counts, and not who is the first of the list", () => {
    const both = (by: "ann" | "bob") => {
      const on = start();
      const bob = on.guest("bob", 9, 0);
      Object.assign(on.ann.hero, { x: 5 });
      on.sends("rocket", { by: by === "ann" ? on.ann : bob, far: 20 });
      on.lands();
      const [[, at, , who]] = on.heard("burst") as [Told];
      return [(at as { x: number }).x, who];
    };
    expect(both("ann")).toEqual([near(8.55), "ann"]);
    expect(both("bob")).toEqual([near(4.55), "bob"]);
  });

  test("a wall that whoever sent it has around them, and not one that only the first of the list knows of", () => {
    const meets = (whose: "ann" | "bob") => {
      const on = start();
      const bob = on.guest("bob", -3, 0);
      on.wall(whose === "ann" ? on.ann.near : bob.near, 9, 0);
      on.sends("rocket", { by: bob, around: bob.near, from: { x: 1 }, far: 19 });
      on.lands();
      return eastOf(on.heard("burst"));
    };
    expect([meets("ann"), meets("bob")]).toEqual([FREE, near(8.8)]);
  });

  test("one of the army hits whoever plays whatever the rules say, and goes past its own soldiers", () => {
    const army = (puts: (on: On) => void, by: Guest | null = PATROL) =>
      ends(
        (on) => {
          Object.assign(on.town, { friendlyFire: false });
          puts(on);
          Object.assign(on.ann.hero, { x: -50 });
        },
        { by },
      );
    const friend = (on: On) => on.guest("bob", 9, 0);
    const soldiers = (on: On) => {
      on.soldier("one", 5, 0);
      on.soldier("two", 6, 0);
    };
    expect(army(friend)).toBeCloseTo(8.55, 6);
    expect(army(friend, null)).toBe(FREE);
    expect(army(soldiers)).toBe(FREE);
    expect(army(soldiers, null)).toBeCloseTo(4.55, 6);
    const behind = (on: On) => {
      soldiers(on);
      on.walker("walker", 9, 0);
    };
    expect(army(behind)).toBeCloseTo(8.55, 6);
  });

  test("a grenade stays where somebody stopped it, also when they walk on", () => {
    const { town, walker, sends, steps, lands, heard } = start();
    walker("w", 6, 0);
    const shell = sends("grenade");
    steps(30);
    expect([shell.gone, shell.lies > 0]).toEqual([near(5.55), true]);
    town.flow.people.walkers.length = 0;
    lands();
    expect(eastOf(heard("burst"))).toBeCloseTo(5.55, 6);
  });

  test("in a shop nothing stops it on its way: how far it goes is worked out by who is in there", () => {
    const { walker, wall, ann, sends, lands, heard } = start();
    walker("outside", 5, 0);
    wall(ann.near, 7, 0);
    sends("rocket", { shop: 77, far: 11 });
    lands();
    expect(heard("boom", "burst")).toEqual([["boom", 11, 0, 0, 77, "ann", undefined]]);
  });

  test("who sent it can be gone before it lands. Then it is still theirs, and it can hit whoever is left", () => {
    const { shells, guests, guest, ann, sends, steps, lands, heard } = start();
    const bob = guest("bob", -9, 0);
    guest("cas", 15, 0);
    Object.assign(ann.hero, { x: -50 });
    sends("rocket", { by: bob, far: 20 });
    sends("molotov", { by: bob, from: { y: 30 } });
    steps(5);
    guests.splice(guests.indexOf(bob), 1);
    lands();
    expect(shells.pools.map((p) => p.by === bob)).toEqual([true]);
    const all = heard("burst", "throughWindow");
    expect(all.map((one) => [one[0], one[0] === "burst" ? one[3] : one[4]])).toEqual([
      ["burst", "bob"],
      ["throughWindow", "bob"],
    ]);
    expect(eastOf(all)).toBeCloseTo(14.55, 6);
  });
});

describe("the helicopter of the police", () => {
  const meets = (
    id: ArmId,
    flying: object | null,
    how: Parameters<On["sends"]>[1] = {},
    puts: (on: On) => void = () => {},
  ) => {
    const on = start();
    on.helicopters.flying = flying && { h: 30, falls: null, ...flying };
    puts(on);
    on.sends(id, { far: 20, ...how });
    on.lands();
    return on.heard("hit", "show", "burst", "boom");
  };
  const INTO = [
    ["show", { kind: "blast", x: 9, y: 1, h: 30, size: 5 }],
    ["hit", 50, "ann"],
  ];

  test("a rocket below it goes up into it, and is gone", () => {
    expect(meets("rocket", { x: 9, y: 1 })).toEqual(INTO);
    // Right beside it, and a bit further.
    expect(whats(meets("rocket", { x: 9, y: 1.89 }))).toEqual(["show", "hit"]);
    expect(whats(meets("rocket", { x: 9, y: 1.91 }))).toEqual(["burst"]);
    expect(whats(meets("rocket", { x: 9, y: -1.89 }))).toEqual(["show", "hit"]);
  });

  test("the one behind it flies on in that same step", () => {
    const { helicopters, sends, steps, heard } = start();
    helicopters.flying = { x: 9, y: 0, h: 30, falls: null };
    sends("rocket", { far: 20 });
    const behind = sends("rocket", { from: { y: 40 }, far: 20 });
    let many = 0;
    for (; heard("hit").length === 0 && many < 99; many++) steps(1);
    expect([many, behind.gone]).toEqual([16, near(27 * STEP * 16)]);
  });

  test("nothing else does, and not in a shop, of the army, or when it falls already", () => {
    expect(whats(meets("cannon", { x: 9, y: 0 }))).toEqual(["burst"]);
    expect(whats(meets("rocket", { x: 9, y: 0 }, { shop: 77 }))).toEqual(["boom"]);
    // What the army sends off would stop in her.
    const aside = ({ ann }: On) => Object.assign(ann.hero, { x: -50 });
    const army = meets("rocket", { x: 9, y: 0 }, { by: PATROL }, aside);
    expect([whats(army), eastOf(army)]).toEqual([["burst"], 20]);
    expect(whats(meets("rocket", { x: 9, y: 0, falls: {} }))).toEqual(["burst"]);
    // Of nobody it does, and nobody is paid for it.
    expect(meets("rocket", { x: 9, y: 0 }, { by: null }).at(-1)).toEqual(["hit", 50, null]);
  });

  test("on its way there it goes over all that stands in the street. But not when that is further than it flies", () => {
    const wall = (on: On) => {
      on.wall(on.ann.near, 4, 0);
      // What the army sends off would stop in her.
      Object.assign(on.ann.hero, { x: -50 });
    };
    expect(meets("rocket", { x: 9, y: 1 }, {}, wall)).toEqual(INTO);
    expect(eastOf(meets("rocket", { x: 21.8, y: 0 }, {}, wall))).toBeCloseTo(21.8, 6);
    const AT_THE_WALL = expect.closeTo(3.8, 6);
    expect(eastOf(meets("rocket", { x: 22, y: 0 }, {}, wall))).toEqual(AT_THE_WALL);
    expect(eastOf(meets("rocket", { x: -9, y: 0 }, {}, wall))).toEqual(AT_THE_WALL);
    expect(eastOf(meets("cannon", { x: 9, y: 0 }, {}, wall))).toEqual(AT_THE_WALL);
    expect(eastOf(meets("rocket", { x: 9, y: 0, falls: {} }, {}, wall))).toEqual(AT_THE_WALL);
    expect(eastOf(meets("rocket", { x: 9, y: 0 }, { by: PATROL }, wall))).toEqual(AT_THE_WALL);
    expect(eastOf(meets("rocket", null, {}, wall))).toEqual(AT_THE_WALL);
  });
});

describe("where it lands", () => {
  const BANG = { spreads: false, pays: 0 };

  test("a rocket goes off at once, for who sent it. It pays nothing itself", () => {
    const { sends, lands, heard } = start();
    sends("rocket", { from: { h: 2 } });
    lands();
    const bang = { wrecks: 5.5, pushes: 10.5, ...BANG };
    expect(heard()).toEqual([["burst", { x: 12, y: 0, h: 2 }, bang, "ann", null, null]]);
  });

  test("who aims sees how wide it is there: what it wrecks, or the fire. Of what wrecks nothing a small ring", () => {
    const kinds = ["rocket", "grenade", "teddy", "party", "molotov", "bullets"] as const;
    expect(kinds.map(wideOf)).toEqual([5.5, 3.4, 6.5, 1.2, POOL, POOL]);
  });

  test("a grenade lies there for 1.2 seconds and a bear twice as long, each by its own clock", () => {
    const { sends, steps, heard } = start();
    const [grenade, bear] = [sends("grenade", { far: 0 }), sends("teddy", { far: 0 })];
    expect(FUSE).toBe(1.2);
    steps(71);
    expect([grenade.lies, bear.lies]).toEqual([near(71 * STEP), near(71 * STEP)]);
    expect(heard()).toEqual([]);
    steps(2);
    expect(heard("burst")).toHaveLength(1);
    steps(70);
    expect(heard()).toEqual([]);
    steps(2);
    expect(heard("burst")).toHaveLength(1);
  });

  test("in a shop it goes off between those walls, each as far as it reaches in there", () => {
    const sizes = (["rocket", "grenade", "teddy", "fireworks"] as const).map((id) => {
      const { sends, lands, heard } = start();
      sends(id, { shop: 77, from: { h: 3 } });
      lands();
      return heard("boom", "burst", "throughWindow");
    });
    const boom = (size?: number) => [["boom", 12, 0, 3, 77, "ann", size]];
    expect(sizes).toEqual([boom(), boom(), boom(9), boom(3.8)]);
  });

  test("fireworks: what you see, then the window, the bang, and last what burns there", () => {
    const { sends, lands, heard } = start();
    sends("fireworks", { from: { h: 1 } });
    lands();
    const bang = { wrecks: 0, pushes: 3.8, ...BANG };
    expect(heard()).toEqual([
      ["show", { kind: "party", x: 12, y: 0, h: 1, size: 3.8 }],
      ["throughWindow", 12, 0, 1, "ann"],
      ["burst", { x: 12, y: 0, h: 1 }, bang, "ann", null, null],
      ["catches", 12, 0, 1, 0, 4, "ann"],
    ]);
    sends("fireworks", { from: { h: 1 }, shop: 77 });
    lands();
    expect(heard()).toEqual([
      ["boom", 12, 0, 1, 77, "ann", 3.8],
      ["catches", 12, 0, 1, 77, 4, "ann"],
    ]);
  });

  test("a bottle: its fire, the oil, the window, who hears it, and then it burns what is there", () => {
    const { shells, sends, lands, heard } = start();
    sends("molotov", { from: { h: 1 } });
    lands();
    const [pool] = shells.pools;
    expect(pool).toMatchObject({ x: 12, y: 0, h: 1, shop: 0, wide: POOL });
    expect(pool?.by?.hero.x).toBe(0);
    // It burns one step already.
    expect(pool?.left).toBeCloseTo(POOL_BURNS - STEP, 9);
    expect(heard()).toEqual([
      ["oil", 12, 0, POOL, "ann"],
      ["throughWindow", 12, 0, 1, "ann"],
      ["flash", "glass", 12, 0],
      ["alarm", 12, 0, 12],
      ["spread", 12, 0, 1, 0, POOL * 0.6, 0.05, "ann"],
    ]);
  });

  test("a second one burns what is where that one lands, for who threw that one", () => {
    const { guest, pool, sends, lands, heard } = start();
    pool({ x: 50 });
    sends("molotov", { by: guest("bob", 0, 9), from: { y: 9 } });
    lands();
    const [first] = heard("spread").filter(([, x]) => x !== 50);
    expect(first).toEqual(["spread", 12, 9, 0, 0, POOL * 0.6, 0.05, "bob"]);
  });

  test("in a shop it only burns there: nobody on the street hears it, and no oil", () => {
    const { shells, sends, lands, heard } = start();
    sends("molotov", { shop: 77 });
    lands();
    expect(shells.pools.map((p) => p.shop)).toEqual([77]);
    expect(heard()).toEqual([]);
  });

  test("high up on a bridge it lights no oil", () => {
    for (const [h, many] of [
      [1.49, 1],
      [1.5, 0],
      [-1.49, 1],
      [-1.5, 0],
    ] as const) {
      const { sends, lands, heard } = start();
      sends("molotov", { from: { h } });
      lands();
      expect([h, heard("oil").length]).toEqual([h, many]);
    }
  });

  test("off the deck of a ship its fire falls down to the sea. On the same deck, on another one or in a cabin it stays", () => {
    const burns = (decks: On["decks"], shop = 0) => {
      const on = start();
      on.decks.push(...decks);
      on.sends("molotov", { from: { h: 6 }, shop });
      on.lands();
      return [on.shells.pools[0]?.h, on.heard("oil").length, on.heard("throughWindow").length];
    };
    const on = start();
    on.decks.push({ from: -5, to: 5, h: 6 });
    on.sends("molotov", { from: { h: 6 } });
    on.lands();
    expect(on.shells.pools[0]?.h).toBe(0);
    // The window is asked where the bottle was, and not where its fire lies.
    expect(on.heard("oil", "throughWindow")).toEqual([
      ["oil", 12, 0, POOL, "ann"],
      ["throughWindow", 12, 0, 6, "ann"],
    ]);
    expect(burns([])[0]).toBe(6);
    expect(burns([{ from: -5, to: 15, h: 6 }])[0]).toBe(6);
    expect(
      burns([
        { from: -5, to: 5, h: 6 },
        { from: 10, to: 15, h: 6 },
      ])[0],
    ).toBe(6);
    // From the street onto a ship: nothing falls.
    expect(burns([{ from: 10, to: 15, h: 6 }])[0]).toBe(6);
    expect(burns([{ from: -5, to: 5, h: 6 }], 77)[0]).toBe(6);
  });

  test("no more than 24 fires of bottles at once: the oldest goes out, and it says nothing", () => {
    const { shells, pool, sends, lands, heard } = start();
    for (let k = 0; k < 23; k++) pool({ x: 100 + k });
    sends("molotov");
    lands();
    expect([shells.pools.length, shells.pools[0]?.x]).toEqual([24, 100]);
    sends("molotov");
    lands();
    expect([shells.pools.length, shells.pools[0]?.x]).toEqual([24, 101]);
    expect(heard("catches")).toEqual([]);
  });
});

describe("what changes in the middle of a step, or while it flies", () => {
  test("a helicopter that the first rocket brought down is none for the second one", () => {
    const { helicopters, sends, lands, heard } = start();
    Object.assign(helicopters, { flying: { x: 9, y: 0, h: 30, falls: null }, lasts: 50 });
    sends("rocket", { far: 20 });
    sends("rocket", { far: 20 });
    lands();
    const all = heard("hit", "burst");
    expect([whats(all), eastOf(all.slice(1))]).toEqual([["hit", "burst"], 20]);
  });

  test("a car that the first bang throws into its way stops the second one", () => {
    const { town, car, sends, lands, heard } = start();
    const { burst } = town;
    Object.assign(town, {
      burst(...all: Parameters<typeof burst>) {
        burst(...all);
        if (town.loose.length === 0) car("thrown", 4.9, 0, { long: 4, wide: 2 });
      },
    });
    // Both land in the same step: the second one behind where that car comes.
    sends("rocket", { from: { y: 50 }, far: 3.1 });
    sends("rocket", { far: 3.1 });
    lands();
    expect(heard("burst").map((one) => eastOf([one]))).toEqual([3.1, near(2.9)]);
  });

  test("friendly fire counts as it is now, and not as it was when it was sent", () => {
    const ends = (before: boolean) => {
      const { town, guest, sends, steps, lands, heard } = start();
      guest("bob", 9, 0);
      town.friendlyFire = before;
      sends("rocket", { far: 20 });
      steps(1);
      town.friendlyFire = !before;
      lands();
      return eastOf(heard("burst"));
    };
    expect([ends(false), ends(true)]).toEqual([near(8.55), 20]);
  });

  test("a car in two fires gets a dent of each, and it is the second one that ends it", () => {
    const { car, pool, steps, heard, guest } = start();
    const c = car("c", 0, 0, { damage: 96 });
    pool();
    pool({ by: guest("bob", 50, 0) });
    pool();
    steps(6);
    expect(heard("dent").map(([, , , , , by]) => by)).toEqual(["ann", "bob"]);
    expect(c.damage).toBe(100);
  });

  test("a shop that opens to the street while it burns in there burns nobody on the street by itself", () => {
    const { pool, open, walker, steps, heard } = start();
    pool({ shop: 77 });
    walker("w", 0, 0);
    steps(6);
    open.set(77, { x: 0, y: 0 });
    steps(6);
    expect(whats(heard("throwsDown", "torch"))).toEqual(["throwsDown", "throwsDown"]);
  });

  test("the fires in a shop count for how many there can be", () => {
    const { shells, pool, sends, lands } = start();
    for (let k = 0; k < 24; k++) pool({ x: 100 + k, shop: 77 });
    sends("molotov", { shop: 77 });
    lands();
    expect([shells.pools.length, shells.pools[0]?.x]).toEqual([24, 101]);
  });
});

describe("a fire on the street", () => {
  test("burns on ten times a second, in the order in which they came, and the last of it still finds something", () => {
    const { shells, pool, steps, heard, guest } = start();
    const bob = guest("bob", 50, 0);
    const [one, two] = [pool({ x: 20, left: 0.5 }), pool({ x: 30, left: 0.5, by: bob, h: 2 })];
    steps(5);
    expect(heard()).toEqual([]);
    steps(1);
    expect(heard().map(([what, x]) => [what, x])).toEqual([
      ["spread", 20],
      ["spread", 30],
    ]);
    expect([one.left, two.left]).toEqual([near(0.4), near(0.4)]);
    steps(23);
    expect(heard("spread")).toHaveLength(6);
    expect(shells.pools).toHaveLength(2);
    steps(2);
    expect(shells.pools).toEqual([]);
    expect(heard("catches")).toEqual([
      ["catches", 20, 0, 0, 0, 4.5, "ann"],
      ["catches", 30, 0, 2, 0, 4.5, "bob"],
    ]);
  });

  test("two towns each burn by their own clock", () => {
    const [a, b] = [start(), start()];
    a.steps(3);
    for (const on of [a, b]) on.pool();
    a.steps(3);
    b.steps(3);
    expect([a.heard("spread").length, b.heard("spread").length]).toEqual([1, 0]);
  });

  /** What one fire does in the step in which it does something. */
  const scorches = (puts: (on: On) => void, more: Partial<Pool> = {}) => {
    const on = start();
    puts(on);
    on.pool(more);
    on.steps(6);
    return on.heard("torch", "lights", "unpark", "outOfTraffic", "dent", "throwsDown");
  };

  test("whoever stands in it runs off on fire, away from the middle", () => {
    const at = (x: number, y: number, low = 0) =>
      scorches(({ walker }) => walker("w", x, y, { low }));
    expect(at(1, 2)).toEqual([["torch", "w", 1, 2, "ann"]]);
    expect([at(2.59, 0).length, at(2.61, 0).length, at(0, -2.59).length]).toEqual([1, 0, 1]);
    expect([at(0, 0, 0.99).length, at(0, 0, 1.01).length, at(0, 0, -1.01).length]).toEqual([
      1, 0, 0,
    ]);
    // The middle of it is not the middle of the map, and it is not always on the street.
    const spot = { x: 40, y: -30, h: 5 };
    const there = (x: number, y: number, low: number) =>
      scorches(({ walker }) => walker("w", x, y, { low }), spot);
    expect(there(41, -32, 5.5)).toEqual([["torch", "w", 1, -2, "ann"]]);
    expect(there(41, -32, 0)).toEqual([]);
  });

  test("everybody who stands in it, for who threw it: one fire of two people, and one of nobody", () => {
    const on = start();
    const bob = on.guest("bob", 50, 0);
    on.walker("one", 20, 0);
    on.walker("between", 23, 0);
    on.walker("two", 21, 0);
    on.pool({ x: 21, by: bob });
    on.pool({ x: 20, by: null });
    on.steps(6);
    const torched = on.heard("torch");
    expect(torched.map(([, w, , , by]) => [w, by])).toEqual([
      ["one", "bob"],
      ["between", "bob"],
      ["two", "bob"],
      ["one", null],
      ["two", null],
    ]);
  });

  test("a tree catches fire and a parked car comes loose, of what stands round whoever is the closest", () => {
    const kerbs = (x: number, more: object = {}, what: "tree" | "car" | "loose" = "tree") =>
      scorches((on) => {
        // The first one is further away, and knows of other things.
        Object.assign(on.ann.hero, { x: 30 });
        on.kerb("far", on.ann.near, what, 0, 0);
        on.kerb("k", on.guest("bob", 8, 0).near, what, x, 0, more);
      });
    expect(kerbs(1)).toEqual([["lights", "k"]]);
    // It is loose from then on, so it gets its first dent in that same step.
    expect(kerbs(1, {}, "car")).toEqual([
      ["unpark", "k"],
      ["dent", "k, loose", near(2.6), 0, 0, "ann"],
    ]);
    expect(kerbs(1, {}, "loose")).toEqual([]);
    const reached = (...all: Parameters<typeof kerbs>) => kerbs(...all).length > 0;
    expect([reached(3.09), reached(3.11)]).toEqual([true, false]);
    expect([reached(3.19, {}, "car"), reached(3.21, {}, "car")]).toEqual([true, false]);
    for (const what of ["tree", "car"] as const) {
      const high = [0.99, 1.01, -1.01].map((h) => reached(1, { h }, what));
      expect(high).toEqual([true, false, false]);
    }
  });

  test("all of them: what comes loose on the way does not hide what stands behind it", () => {
    const all = scorches(({ kerb, ann, body }) => {
      kerb("high", ann.near, "car", 0, 0, { h: 3 });
      for (const [name, what] of [
        ["car 1", "car"],
        ["car 2", "car"],
        ["tree 1", "tree"],
        ["tree 2", "tree"],
      ] as const) {
        kerb(name, ann.near, what, 1, 0);
      }
      for (const name of ["body 1", "body 2"]) body(name, 1, 0);
    });
    expect(all.map(([what, who]) => [what, who])).toEqual([
      ["unpark", "car 1"],
      ["unpark", "car 2"],
      ["lights", "tree 1"],
      ["lights", "tree 2"],
      ["outOfTraffic", "body 1"],
      ["outOfTraffic", "body 2"],
      // And then all that came loose, in that order.
      ...["car 1", "car 2", "body 1", "body 2"].map((name) => ["dent", `${name}, loose`]),
    ]);
  });

  test("nobody plays there: then nothing that stands on the street is known, and the rest burns", () => {
    const all = scorches(({ guests, walker }) => {
      guests.length = 0;
      walker("w", 1, 0);
    });
    expect(all).toEqual([["torch", "w", 1, 0, "ann"]]);
  });

  test("who drives through it gets out of the traffic, but never a tram or what has no wheels", () => {
    const drives = (x: number, more: object = {}) => scorches(({ body }) => body("b", x, 0, more));
    expect(drives(1)).toEqual([
      ["outOfTraffic", "b"],
      ["dent", "b, loose", near(2.6), 0, 0, "ann"],
    ]);
    const reached = (...all: Parameters<typeof drives>) => drives(...all).length > 0;
    expect([reached(3.19), reached(3.21), reached(-3.19)]).toEqual([true, false, true]);
    expect([reached(1, { h: 0.99 }), reached(1, { h: 1 })]).toEqual([true, false]);
    expect([drives(1, { h: -1 }), drives(1, { kind: "tram" })]).toEqual([[], []]);
    expect(drives(1, { vehicle: undefined })).toEqual([]);
  });

  test("a loose car in it gets a bit more broken each time, until nothing is left of it", () => {
    const stands = (x: number, more: object = {}) =>
      scorches(({ car }) => car("c", x, 0, { long: 4, wide: 2, ...more }));
    expect(stands(1)).toEqual([["dent", "c", near(2.6), 0, 0, "ann"]]);
    // Of its side, and not of its middle.
    expect([stands(4.07).length, stands(4.09).length]).toEqual([1, 0]);
    expect([stands(0, { y: 3.07 }).length, stands(0, { y: 3.09 }).length]).toEqual([1, 0]);
    expect([stands(1, { damage: 99 }).length, stands(1, { damage: 100 }).length]).toEqual([1, 0]);
    expect([stands(1, { h: 0.99 }).length, stands(1, { h: 1 }).length]).toEqual([1, 0]);
    expect(stands(1, { h: -1 })).toEqual([]);
    const two = scorches(({ car }) => {
      car("wreck", 1, 0, { damage: 100 });
      car("one", 1, 0);
      car("two", 1, 0);
    });
    expect(two.map(([, c]) => c)).toEqual(["one", "two"]);
  });

  test("up on a bridge it only reaches what stands and drives up there", () => {
    const reached = (h: number) =>
      scorches(
        ({ kerb, ann, body, car }) => {
          kerb("tree", ann.near, "tree", 1, 0, { h });
          kerb("parked", ann.near, "car", 1, 0, { h });
          body("b", 1, 0, { h });
          car("c", 1, 0, { h });
        },
        { h: 5 },
      ).map(([, who]) => who);
    expect(reached(5.5)).toEqual(["tree", "parked", "b", "c", "parked, loose", "b, loose"]);
    expect([reached(0), reached(-5)]).toEqual([[], []]);
  });

  test("in a shop it only throws down who came in from the street", () => {
    const all = scorches(
      ({ walker, kerb, ann, body, car }) => {
        walker("w", 0, 0);
        kerb("tree", ann.near, "tree", 0, 0);
        body("b", 0, 0);
        car("c", 0, 0);
      },
      { shop: 77, x: 1, y: 0.5 },
    );
    expect(all).toEqual([["throwsDown", 1, 0.5, 77, near(1.82), "ann"]]);
  });
});

describe("who stands in a fire", () => {
  test("as wide as it is, and no more than a metre higher or lower", () => {
    const { shells, pool } = start();
    pool({ x: 20, y: -10, h: 2, wide: 1.5 });
    const holds = (x: number, y: number, h = 2) => shells.holds(x, y, h, 0);
    expect([holds(21.49, -10), holds(21.51, -10)]).toEqual([true, false]);
    expect([holds(20, -11.49), holds(20, -11.51)]).toEqual([true, false]);
    expect([holds(20, -10, 2.99), holds(20, -10, 3)]).toEqual([true, false]);
    expect([holds(20, -10, 1.01), holds(20, -10, 1)]).toEqual([true, false]);
  });

  test("whose fire it is, when that is asked: two on one spot are both asked", () => {
    const { shells, pool, ann, guest } = start();
    const [bob, cas] = [guest("bob", 9, 0), guest("cas", 9, 0)];
    pool();
    pool({ by: bob });
    pool({ x: 50, by: null });
    const holds = (x: number, by?: Guest | null) => shells.holds(x, 0, 0, 0, by);
    expect([holds(0), holds(0, ann), holds(0, bob), holds(0, cas)]).toEqual([
      true,
      true,
      true,
      false,
    ]);
    expect([holds(50), holds(50, null), holds(50, ann)]).toEqual([true, true, false]);
  });

  test("only in the same shop, or in one that is open to the street there", () => {
    const { shells, pool, open } = start();
    pool({ shop: 77 });
    pool({ x: 30, shop: 88 });
    const holds = (x: number, shop: number) => shells.holds(x, 0, 0, shop);
    expect([holds(0, 77), holds(0, 88), holds(30, 88), holds(0, 0)]).toEqual([
      true,
      false,
      true,
      false,
    ]);
    open.set(77, { x: 2, y: 0 });
    open.set(88, { x: 34, y: 0 });
    // Open there, and not only somewhere: the second one is open four metres further on.
    expect([holds(0, 0), holds(30, 0), holds(0, 88)]).toEqual([true, false, false]);
  });

  test("the floor of a building that burns counts too. What is only seen of one from outside does not", () => {
    const { shells, pool, floors } = start();
    const floor = pool({ x: 20, shop: 77, wide: 1.1 });
    shells.pools.length = 0;
    floors.push(floor);
    expect([shells.holds(20, 0, 0, 77), shells.holds(0, 0, 0, 77)]).toEqual([true, false]);
    pool({ behind: "smoke" });
    expect(shells.holds(0, 0, 0, 0)).toBe(false);
  });
});
