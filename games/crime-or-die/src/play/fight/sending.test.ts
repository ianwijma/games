/**
 * What leaves somebody's hands and flies on by itself, as a rocket or a bottle, and the flame of a flamethrower: where it begins, how far it goes,
 * and who and what burns in it. On paper: `testfight.ts`. What happens once it flies: `shells.test.ts`. Oil on the sea: `oillit.test.ts`.
 */
import { describe, expect, test } from "vitest";
import { seatOf } from "../../drive/boatseats";
import { vehicleOf } from "../../drive/vehicles";
import { type ArmId, numberOfArm } from "../../people/arms";
import type { Muzzle } from "../muzzle";
import type { Patch } from "../slick";
import { paperFighter } from "../testfight";

const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
const only = (all: readonly (readonly unknown[])[], ...kinds: string[]) =>
  all.filter(([what]) => kinds.includes(what as string));

function start() {
  const on = paperFighter();
  /** It goes off in their hands at once: what they throw too. */
  const sends = (id: ArmId, { aim = 0, far = 9 } = {}) => {
    on.holds(id);
    Object.assign(on.fight, { blow: { t: 1, dir: aim, side: 1, landed: false, far } });
    Object.assign(on.fight, { rests: 1 });
    on.step({ aim, exact: true, far });
    return on.heard();
  };
  return { ...on, sends };
}

describe("a rocket or a bottle", () => {
  const from = (x: number, y: number, dir = 0) => {
    return expect.objectContaining({ x: near(x), y: near(y), h: 0, dir: near(dir) });
  };

  test("what goes on until something stops it has its whole reach, whatever stands there now", () => {
    const { walker, sends } = start();
    walker("w", 9, 0);
    expect(only(sends("rocket"), "launch")).toEqual([
      ["launch", "me", numberOfArm("rocket"), from(0, 0), 32],
    ]);
    // What comes down lands before them, or where they point.
    expect(only(sends("launcher", { far: 20 }), "launch").map((l) => l[4])).toEqual([near(8.55)]);
    expect(only(sends("launcher", { far: 6 }), "launch").map((l) => l[4])).toEqual([6]);
  });

  test("out of a car from its window, to the same spot. In a boat from the seat of who steers, or the one beside it", () => {
    /** Where it begins, and where it comes down. */
    const spots = (as: "car" | "rides", more: object) => {
      const { sits, sends } = start();
      sits("own", as, more);
      const [line] = only(sends("grenade", { aim: Math.PI / 2 }), "launch");
      const [, , , begun, far] = line as [string, string, number, Muzzle, number];
      const { x, y, dir } = begun;
      return [
        [near(x), near(y)],
        [x + Math.cos(dir) * far, y + Math.sin(dir) * far],
      ];
    };
    for (const as of ["car", "rides"] as const) {
      expect(spots(as, { long: 4, wide: 2 })[0]).toEqual([near(0.1), near(1.12)]);
      expect(spots(as, { long: 4, wide: 2 })[1]).toEqual([near(0), near(9)]);
    }
    const vehicle = vehicleOf("splashback");
    for (const [n, as] of (["car", "rides"] as const).entries()) {
      const { a, b } = seatOf(vehicle, n);
      expect(spots(as, { vehicle })).toEqual([
        [near(a), near(b)],
        [near(0), near(9)],
      ]);
    }
    expect(seatOf(vehicle, 0)).not.toEqual(seatOf(vehicle, 1));
  });

  test("everybody hears a rocket leave, and nobody something that is thrown", () => {
    const { sends } = start();
    for (const id of ["rocket", "launcher", "fireworks"] as const) {
      expect(only(sends(id), "bang", "booms")).toEqual([
        ["bang", 0, 0, "me"],
        ["booms", 0, 0],
      ]);
    }
    for (const id of ["molotov", "grenade", "teddy"] as const) {
      expect(only(sends(id), "bang", "booms", "offends")).toEqual([]);
    }
  });

  test("a rocket out of a window keeps its reach, also when somebody walks there now", () => {
    const { shop: opens, sends, walker } = start();
    const shop = opens({}, { a: 10, b: 6 });
    walker("w", ...shop.toMap(10, -4));
    const [dx, dy] = shop.wayOnMap(0, -1);
    const rocket = sends("rocket", { aim: Math.atan2(dy, dx) });
    expect(only(rocket, "launch").map((l) => l[4])).toEqual([near(32 - 6.05)]);
  });

  test("in a shop it goes as far as it can in there, and who works there does not like it", () => {
    const { shop: opens, sends, hero } = start();
    const shop = opens({ guests: 1 });
    Object.assign(shop.people[0] as object, { a: 36, b: 6, down: 0 });
    const [x, y] = shop.wayOnMap(1, 0);
    const aim = Math.atan2(y, x);
    const rocket = sends("rocket", { aim });
    expect(only(rocket, "launch")).toEqual([
      ["launch", "me", numberOfArm("rocket"), from(hero.x, hero.y, aim), near(5.55)],
    ]);
    expect(only(rocket, "panic", "offends")).toHaveLength(2);
    // A bottle makes no bang.
    expect(only(sends("molotov", { aim }), "panic", "offends", "loud")).toEqual([
      ["offends", "shop", null, true],
    ]);
    Object.assign(shop.unit, { mall: { den: {}, level: 0 } });
    expect(only(sends("molotov", { aim }), "offends")).toEqual([]);
  });

  test("out of the window it is something on the street: from there, for what is left of its way", () => {
    const { shop: opens, sends } = start();
    const shop = opens({}, { a: 10, b: 6 });
    const [dx, dy] = shop.wayOnMap(0, -1);
    const aim = Math.atan2(dy, dx);
    const [x, y] = shop.toMap(10, -0.05);
    const rocket = sends("rocket", { aim });
    expect(only(rocket, "launch")).toEqual([
      ["launch", "me", numberOfArm("rocket"), from(x, y, aim), near(32 - 6.05), true],
    ]);
    expect(only(rocket, "cracks", "bang", "booms").map(([what]) => what)).toEqual([
      ...["cracks", "bang", "booms"],
    ]);
    const bottle = sends("molotov", { aim, far: 9 });
    expect(only(bottle, "launch").map((l) => [l[4], l[5]])).toEqual([[near(9 - 6.05), true]]);
    // The rocket broke that window already.
    expect(only(bottle, "cracks")).toEqual([]);
  });

  test("in a station it goes no further than what stops it in there", () => {
    const { station, sends } = start();
    station([], { far: 7 });
    expect(only(sends("rocket"), "launch").map((l) => l[4])).toEqual([7]);
  });

  test("the camera stays on it until it is down, and a bit longer for what lies there first", () => {
    const watches = (id: ArmId) => {
      const { sends, fight, town, step } = start();
      sends(id, { far: 9 });
      const begun = town.now;
      for (let k = 0; fight.watch && k < 600; k++) step();
      return town.now - begun;
    };
    const seconds = (["rocket", "molotov", "grenade"] as const).map(watches);
    const all = [32 / 27 + 1.1, 9 / 13 + 1.1, 9 / 14 + 1.1 + 1.2];
    for (const [k, n] of all.entries()) expect(Math.abs((seconds[k] ?? 0) - n)).toBeLessThan(0.05);
  });

  test("it shakes them more when it is a rocket", () => {
    const { me, sends } = start();
    const shakes = (["rocket", "launcher", "grenade"] as const).map((id) => {
      me.shake = 0;
      sends(id);
      return me.shake;
    });
    expect(shakes).toEqual([0.3, 0.16, 0.06]);
    me.shake = 0.9;
    sends("rocket");
    expect(me.shake).toBe(0.9);
  });
});

describe("a flamethrower", () => {
  /** What one step of it does that somebody aims to the east. */
  const spews = (puts: (on: On) => void, ...kinds: string[]) => {
    const { sends, ...on } = start();
    puts(on as unknown as On);
    return only(sends("flamer"), ...kinds);
  };
  const aside = (off: number, far = 5): [number, number] => [
    Math.cos(off) * far,
    Math.sin(off) * far,
  ];

  test("everybody on the street in its cone burns, the closest first, and six at most", () => {
    const row = ({ walker }: On) => {
      for (const k of [7, 2, 5, 3, 6, 4, 1]) walker(`${k}`, k, 0.1);
    };
    // Whoever stands in front stops it, so only who is right behind them is in it too.
    expect(spews(row, "torch")).toEqual([["torch", "1", 1, 0.1, "me"]]);
    const fan = ({ walker }: On) => {
      for (const k of [1, 2, 3, 4, 5, 6, 7]) walker(`${k}`, 4 + k * 0.1, k % 2 === 0 ? 0.8 : -0.8);
    };
    expect(spews(fan, "torch").map(([, who]) => who)).toEqual(["1", "2", "3", "4", "5", "6"]);
  });

  test("as wide as it is, with how wide they are, and as high as they stand", () => {
    const burns = (off: number, far = 5, low = 0) =>
      spews(({ walker }) => walker("w", ...aside(off, far), { low }), "torch").length;
    const wide = 0.24 + Math.atan2(0.3, 5);
    expect([burns(wide - 0.01), burns(wide + 0.01), burns(-wide + 0.01)]).toEqual([1, 0, 1]);
    expect([burns(0.2, 7.79), burns(0.2, 7.81)]).toEqual([1, 0]);
    expect([burns(0.2, 5, 1.5), burns(0.2, 5, 1.6)]).toEqual([1, 0]);
  });

  test("not behind a wall, but around what is thin", () => {
    const wall = (on: On) => [on.wall(on.near, 4, 0), on.walker("w", 4.9, 0.9)];
    expect(spews(wall, "torch")).toEqual([]);
    expect(spews((on) => [on.wall(on.near, 4, 0), on.walker("w", 4.5, 0.9)], "torch")).toHaveLength(
      1,
    );
  });

  test("other players burn a bit, when friendly fire is on", () => {
    const friend = ({ friend: puts }: On) => puts("ann", 5, 0);
    expect(spews(friend, "scald", "strike")).toEqual([["scald", "ann", 2]]);
    const off = (on: On) => [friend(on), Object.assign(on.town, { friendlyFire: false })];
    expect(spews(off, "scald")).toEqual([]);
  });

  test("trees in it catch fire, and a car gets a bit more broken without moving", () => {
    const tree = ({ kerb, near: round }: On) => {
      kerb("tree", round, "tree", ...aside(0.3));
      kerb("bench", round, "loose", ...aside(0.3));
    };
    expect(spews(tree, "lights")).toEqual([["lights", "tree"]]);
    expect(spews(({ car }) => car("c", 5, 0), "dent")).toEqual([["dent", "c", 2.5, 0, 0, "me"]]);
  });

  test("oil right before its end is lit where it ends, when it does not burn yet and lies as low as they are", () => {
    const oil = (off: number, lit: number, h = 0) =>
      spews(
        ({ gives, hero }) => {
          gives.oil = { off, patch: { lit } as Patch };
          hero.h = h;
        },
        ...["oil?", "kindles"],
      );
    const asks = ["oil?", near(6.5), near(0)];
    expect(oil(0.9, -1)).toEqual([asks, ["kindles", near(6.5), near(0), 0, 0, "me"]]);
    expect([oil(1, -1), oil(0.9, 0), oil(0.9, -1, 1.5)]).toEqual([[asks], [asks], [asks]]);
    expect(oil(0.9, -1, 1.4)).toHaveLength(2);
    // A wall before it: then there.
    const wall = (on: On) => on.wall(on.near, 4, 0);
    expect(spews(wall, "oil?", "kindles")).toEqual([["oil?", near(2.8), near(0)]]);
  });

  test("from another spot, at a slant and up on a bridge", () => {
    const way = -0.9;
    const [c, s] = [Math.cos(way), Math.sin(way)];
    const at = (far: number): [number, number] => [3 + c * far, -4 + s * far];
    const slant = (h: number, puts: (on: On) => void) => {
      const { sends, ...on } = start();
      Object.assign(on.hero, { x: 3, y: -4, h });
      puts(on as unknown as On);
      return sends("flamer", { aim: way });
    };
    const high = slant(5, ({ walker, kerb, near: round }) => {
      walker("w", ...at(5), { low: 5 });
      kerb("tree", round, "tree", ...at(5), { h: 5 });
    });
    expect(only(high, "torch", "lights")).toEqual([
      ["torch", "w", near(c * 5), near(s * 5), "me"],
      ["lights", "tree"],
    ]);
    const low = slant(0, ({ gives }) => {
      gives.oil = { off: 0.5, patch: { lit: -1 } as Patch };
    });
    const [x, y] = at(6.5).map(near);
    expect(only(low, "oil?", "kindles")).toEqual([
      ["oil?", x, y],
      ["kindles", x, y, 0, 0, "me"],
    ]);
  });

  test("a tree is wider than a person, and nothing there is no car", () => {
    const lights = (off: number) =>
      spews(({ kerb, near: round }) => kerb("tree", round, "tree", ...aside(off)), "lights").length;
    const wide = 0.24 + Math.atan2(0.5, 5);
    expect([lights(wide - 0.01), lights(wide + 0.01)]).toEqual([1, 0]);
    expect(spews(() => {}, "dent")).toEqual([]);
  });

  test("out of a car it reaches as far from the edge of that", () => {
    const burns = (far: number) =>
      spews(({ sits, walker }) => {
        sits("own", "car", { long: 4, wide: 2 });
        walker("w", far, 1.5);
      }, "torch").length;
    expect([burns(9.5), burns(9.8)]).toEqual([1, 0]);
  });

  test("in a station it lights no oil and no floor", () => {
    const { sends, station, gives } = start();
    station();
    gives.oil = { off: 0.5, patch: { lit: -1 } as Patch };
    expect(only(sends("flamer"), "oil?", "kindles", "lights")).toEqual([]);
  });

  test("everybody hears it, and it shakes them a little", () => {
    expect(spews(() => {}, "bang", "booms")).toHaveLength(2);
    const { me, sends } = start();
    me.shake = 0;
    sends("flamer");
    expect(me.shake).toBe(0.04);
  });

  describe("in a shop", () => {
    const indoors = (at: { a: number; b: number }, way: [number, number], puts = (_: On) => {}) => {
      const { sends, ...on } = start();
      const shop = on.shop({ guests: 2 }, at);
      const put = (n: number, a: number, b: number) =>
        Object.assign(shop.people[n] as object, { a, b, down: 0 });
      for (const n of [0, 1]) put(n, 80, 14);
      const [x, y] = shop.wayOnMap(...way);
      puts(on as unknown as On);
      return { ...on, shop, put, burns: () => sends("flamer", { aim: Math.atan2(y, x) }) };
    };

    test("its people burn, and the floor where it ends. No tree outside, and no oil", () => {
      const { shop, put, burns, kerb, near: round, hero } = indoors({ a: 30, b: 6 }, [1, 0]);
      kerb("tree", round, "tree", hero.x, hero.y);
      put(1, 35, 6);
      const all = burns();
      const push = shop.wayOnMap(3.4, 0).map(near);
      expect(only(all, "brawl", "because")).toEqual([
        ["because", "person 1", "blow"],
        ["brawl", "shop", 1, 100, { vx: push[0], vy: push[1], hurts: true, burns: true }, "me"],
      ]);
      const [x, y] = shop.toMap(34.55, 6);
      expect(only(all, "kindles")).toEqual([["kindles", near(x), near(y), 0, shop.id, "me"]]);
      expect(only(all, "lights", "oil?")).toEqual([]);
    });

    test("out of its window it burns who walks there, and the window breaks", () => {
      const { shop, burns, walker } = indoors({ a: 10, b: 3 }, [0, -1]);
      walker("outside", ...shop.toMap(10, -3));
      walker("beside", ...shop.toMap(40, -3));
      const all = burns();
      expect(only(all, "torch").map(([, who]) => who)).toEqual(["outside"]);
      expect(only(all, "cracks")).toHaveLength(1);
      // It ends on the street, so nothing in there burns.
      expect(only(all, "kindles")).toEqual([]);
      expect(only(all, "bang")).toHaveLength(1);
    });
  });

  test("out of a shop trees on the street burn too", () => {
    const { sends, shop: opens, near: round, kerb } = start();
    const shop = opens({}, { a: 10, b: 3 });
    const [dx, dy] = shop.wayOnMap(0, -1);
    kerb("tree", round, "tree", ...shop.toMap(10, -3));
    const all = sends("flamer", { aim: Math.atan2(dy, dx) });
    expect(only(all, "lights")).toEqual([["lights", "tree"]]);
  });

  test("from the street into a shop: the floor in there burns, for the town as of the street", () => {
    const { sends, shop: opens, hero } = start();
    const shop = opens({}, { looks: true });
    const [x, y] = shop.toMap(10, -2);
    Object.assign(hero, { x, y });
    const [dx, dy] = shop.wayOnMap(0, 1);
    const all = sends("flamer", { aim: Math.atan2(dy, dx) });
    const [ex, ey] = shop.toMap(10, 5.5);
    expect(only(all, "kindles")).toEqual([["kindles", near(ex), near(ey), 0, 0, "me"]]);
  });
});
