/**
 * A shot with bullets: where each of them goes and what it does to what it meets, who hears it, and what others see of it on their page. On
 * paper: `testfight.ts`. How a bullet flies: `shots.ts` and `ways.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { hash, unit } from "../../map/num";
import { type ArmId, armOf, numberOfArm } from "../../people/arms";
import { type Cart, VENDORS } from "../../shops/carts";
import type { Piece } from "../../shops/pieces";
import { paperFighter } from "../testfight";
import { MOST_TRACES } from "./numbers";

const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
/** How far to the side the dice send bullet number `k` of a page, from -1 to 1. */
const roll = (k: number) => unit(hash(k, 5, 11, 83)) * 2 - 1;

/** They shoot once to the east. */
function start(id: ArmId = "sniper") {
  const on = paperFighter();
  const shoots = (arm = id, aim = 0) => {
    // The barrels of a minigun turn already.
    Object.assign(on.holds(arm), { spun: armOf(numberOfArm(arm)).spins ?? 0 });
    on.step({ fire: true, aim, exact: true });
    return on.heard();
  };
  return { ...on, shoots };
}
const only = (all: readonly (readonly unknown[])[], ...kinds: string[]) =>
  all.filter(([what]) => kinds.includes(what as string));

describe("the way of every bullet", () => {
  test("one throw of the dice for each, in their order, and they go on from there with the next shot", () => {
    const { fight, shoots } = start();
    shoots("smg");
    shoots("smg");
    shoots("shotgun");
    const { spread } = armOf(numberOfArm("shotgun")).gun as { spread: number };
    const fan = Array.from({ length: 7 }, (_, k) => {
      return near((((k + 0.5) / 7) * 2 - 1) * 0.7 * spread + roll(k + 2) * 0.3 * spread);
    });
    expect(fight.traces.map((t) => t.dir)).toEqual([
      near(roll(0) * 0.08),
      near(roll(1) * 0.08),
      ...fan,
    ]);
    expect(fight.traces.map((t) => t.first)).toEqual([
      ...[true, true, true, false, false, false, false, false, false],
    ]);
  });

  test("two who shoot each throw their own", () => {
    const { fight, fighter, shoots, holds, step } = start();
    const bob = fighter("bob", 0, 40);
    shoots("smg");
    shoots("smg");
    holds("smg", 20, bob);
    step({ fire: true, aim: 0, exact: true }, bob);
    expect(bob.fight.traces.map((t) => t.dir)).toEqual([near(roll(0) * 0.08)]);
    expect(fight.traces).toHaveLength(2);
  });

  test("what it was, from where, when and how far: to what stops it, and sparks where that is hard", () => {
    const { fight, wall, near: round, shoots, town } = start();
    wall(round, 9, 0);
    const all = shoots();
    expect(fight.traces).toEqual([
      {
        ...{ x: 0, y: 0, h: 0, dir: 0, arm: numberOfArm("sniper"), far: near(8.8), hard: true },
        ...{ first: true, car: null, since: town.now },
      },
    ]);
    expect(only(all, "ping")).toEqual([["ping", near(8.8), 0, 0]]);
    const free = start();
    expect(only(free.shoots(), "ping")).toEqual([]);
    expect(free.fight.traces).toMatchObject([{ far: 58, hard: false }]);
  });

  test("no more of them than somebody sees: the oldest goes", () => {
    const { fight, shoots } = start();
    for (let k = 0; k < MOST_TRACES + 2; k++) shoots("smg");
    expect(fight.traces).toHaveLength(MOST_TRACES);
    expect(fight.traces[0]?.dir).toBeCloseTo(roll(2) * 0.08, 9);
  });
});

describe("what it does", () => {
  test("to somebody on the street: as hard as it pushes, and their ragdoll hears what hit them first", () => {
    const { walker, shoots, me } = start();
    me.shake = 0;
    walker("w", 9, 0);
    expect(only(shoots(), "because", "punch", "dent", "strike")).toEqual([
      ["because", "w", "shot"],
      ["punch", "w", 100, 6, 0, "me", true],
    ]);
    expect(me.shake).toBeCloseTo(0.05 + 6 * 0.008, 9);
  });

  test("all of a shotgun in one is one blow. In two people it is two", () => {
    const { walker, shoots } = start();
    walker("w", 2, 0);
    expect(only(shoots("shotgun"), "punch").map(([, who, much]) => [who, much])).toEqual([
      ["w", 100],
    ]);
    const two = start();
    two.walker("left", 4, -0.5);
    two.walker("right", 4, 0.5);
    const hit = only(two.shoots("shotgun"), "punch").map(([, who, much]) => [who, much]);
    expect(hit.map(([who]) => who)).toEqual(["left", "right"]);
    // 40 each: two of them are 80, and never more than 100.
    for (const [, much] of hit) expect([40, 80, 100]).toContain(much);
  });

  test("to a soldier: the town halves it for what they wear, so a sniper rifle that goes through that asks twice as much", () => {
    const much = (id: ArmId) => {
      const { soldier, shoots } = start();
      soldier("s", 9, 0);
      return only(shoots(id), "punch").map(([, , n]) => n);
    };
    expect([much("pistol"), much("sniper")]).toEqual([[50], [200]]);
  });

  test("to another player, a thing on the street, a cart and a car", () => {
    const meets = (puts: (on: On) => void) => {
      const { shoots, ...on } = start("sniper");
      puts(on as unknown as On);
      return only(shoots(), "strike", "flash", "smash", "trample", "shootsInto", "dent", "punch");
    };
    expect(meets(({ friend }) => friend("ann", 9, 0))).toEqual([
      ["strike", "ann", 62, 6, 0],
      ["flash", "shout", 9, 0],
    ]);
    const thing = { round: 0.3 };
    expect(meets(({ kerb, near: round }) => kerb("k", round, "loose", 9, 0, thing))).toEqual([
      ["smash", "k", 6, 0, "me"],
    ]);
    // A tree only stops it.
    expect(meets(({ kerb, near: round }) => kerb("k", round, "tree", 9, 0, thing))).toEqual([]);
    const car = meets(({ car: puts }) => puts("c", 9, 0, { long: 4, wide: 2 }));
    expect(car).toEqual([
      // Who sits in there first, and then the car.
      ["shootsInto", "c", [{ a: near(-9), b: near(0), way: near(0) }], "me"],
      ["dent", "c", 34, 6, 0, "me"],
    ]);
    const loose = meets(({ kerb, near: round }) => kerb("parked", round, "car", 9, 0));
    expect(loose.map(([what, who]) => [what, who])).toEqual([
      ["shootsInto", "parked, loose"],
      ["dent", "parked, loose"],
    ]);
  });

  test.each(["car", "rides"] as const)(
    "not to the car they sit in, and from its edge on it goes as far as on foot: %s",
    (as) => {
      const { sits, fight, shoots, car } = start();
      const own = sits("own", as, { long: 4, wide: 2 });
      car("behind it", 9, 0, { long: 4, wide: 2 });
      expect(only(shoots("smg", Math.PI), "dent", "shootsInto")).toEqual([]);
      expect(fight.traces).toMatchObject([{ far: near(22 + 2 / Math.cos(roll(0) * 0.08)) }]);
      expect(fight.traces[0]?.car === own).toBe(true);
      expect(only(shoots("smg"), "dent").map(([, who]) => who)).toEqual(["behind it"]);
    },
  );

  test("in the helicopter of the police: over what stands in the street, but not through somebody before it", () => {
    const flies = (puts: (on: On) => void, more: object = {}) => {
      const { shoots, ...on } = start();
      on.helicopters.flying = { x: 20, y: 0.5, h: 30, falls: null, ...more };
      puts(on as unknown as On);
      const all = shoots();
      return [only(all, "hit"), only(all, "punch").length, on.fight.traces[0]?.far];
    };
    const far = 20 - Math.sqrt(1.9 ** 2 - 0.5 ** 2);
    const INTO = [[["hit", 34, "me"]], 0, near(far)];
    expect(flies(() => {})).toEqual(INTO);
    expect(flies((on) => on.wall(on.near, 9, 0))).toEqual(INTO);
    expect(flies(({ walker }) => walker("before", 9, 0))).toEqual([[], 1, near(8.55)]);
    expect(flies(({ walker }) => walker("behind", 30, 0))).toEqual(INTO);
    expect(flies(() => {}, { falls: {} })).toEqual([[], 0, 58]);
    expect(flies(() => {}, { x: 60 })).toEqual([[], 0, 58]);
    // All that hit it in one shot together.
    const many = start();
    many.helicopters.flying = { x: 5, y: 0, h: 30, falls: null };
    expect(only(many.shoots("shotgun"), "hit")).toEqual([["hit", 35, "me"]]);
  });

  test("a wall with glass: there a window breaks, right where it came", () => {
    const { wall, near: round, shoots } = start();
    wall(round, 9, 0);
    expect(only(shoots(), "cracks")).toEqual([["cracks", near(8.8), 0, 0.9, 4, 0]]);
    expect(only(start().shoots(), "cracks")).toEqual([]);
  });
});

describe("who hears it", () => {
  const LOUD = [
    ["bang", 0, 0, "me"],
    ["booms", 0, 0],
  ];

  test("on the street everybody, and who is in a shop close by", () => {
    const { shoots } = start();
    expect(only(shoots(), "bang", "booms", "loud", "panic", "offends")).toEqual(LOUD);
  });

  test("in a station only who is in there", () => {
    const { station, shoots } = start();
    station();
    expect(only(shoots(), "bang", "booms", "loud", "panic", "offends")).toEqual([
      ["panic", { a: 0, b: 0 }, "shot", "foe in another"],
      ["loud", "me", 12, 500, 0],
    ]);
  });
});

describe("in a shop", () => {
  const indoors = (at: { a?: number; b?: number } = {}, plan: Parameters<On["shop"]>[0] = {}) => {
    const on = start();
    const shop = on.shop(plan, at);
    /** A shot to the front or along it, in the measures of the shop. */
    const shot = (da: number, db: number, id: ArmId = "sniper") => {
      const [x, y] = shop.wayOnMap(da, db);
      return on.shoots(id, Math.atan2(y, x));
    };
    return { ...on, shop, shot };
  };

  test("whoever is in there gets it, by their number. The street hears nothing, and the shop all of it", () => {
    const { shop, shot, hero } = indoors({}, { guests: 2 });
    Object.assign(shop.people[0] as object, { a: 50, b: 6, down: 1 });
    Object.assign(shop.people[1] as object, { a: 36, b: 6, down: 0 });
    const all = shot(1, 0);
    const [x, y] = shop.wayOnMap(6, 0);
    expect(only(all, "because", "brawl")).toEqual([
      ["because", "person 1", "shot"],
      ["brawl", "shop", 1, 100, { vx: near(x), vy: near(y), hurts: true, burns: false }, "me"],
    ]);
    expect(only(all, "bang", "booms", "loud", "panic", "offends")).toEqual([
      ["panic", { a: near(30), b: near(6) }, "shot", "foe in their shop"],
      ["loud", "me", shop.id, hero.x, hero.y],
      ["offends", "shop", null, true],
    ]);
  });

  test("out of its window it is a shot on the street too: from half a metre outside, for who did it", () => {
    const { shop, shot, walker } = indoors({ a: 10, b: 6 });
    walker("outside", ...shop.toMap(10, -4));
    const all = shot(0, -1);
    expect(only(all, "punch").map(([, who]) => who)).toEqual(["outside"]);
    const [x, y] = shop.toMap(10, -0.55);
    expect(only(all, "bang", "booms").map(([what, bx, by]) => [what, bx, by])).toEqual([
      ["bang", near(x), near(y)],
      ["booms", near(x), near(y)],
    ]);
    // Of the glass first, and then of the shot.
    expect(only(all, "panic").map(([, , what]) => what)).toEqual(["blow", "shot"]);
    expect(only(all, "loud", "offends")).toHaveLength(2);
    // The window on its way is broken, from the inside.
    const [[, cx, cy, reach, vx, vy]] = only(all, "cracks") as [unknown[]];
    const { b } = shop.toRoom(cx as number, cy as number);
    expect(b).toBeGreaterThan(0);
    expect(b).toBeLessThan(0.31);
    const [wx, wy] = shop.wayOnMap(0, -4);
    expect([reach, vx, vy]).toEqual([0.2, near(wx), near(wy)]);
  });

  test("of a shotgun out of the window it bangs where the first bullet came out, and not the last", () => {
    const { shop, shot, fight, hero } = indoors({ a: 10, b: 6 });
    const [[, bx, by]] = only(shot(0, -1, "shotgun"), "bang") as [unknown[]];
    const ways = fight.traces.map((t) => t.dir);
    expect(Math.atan2((by as number) - hero.y, (bx as number) - hero.x)).toBeCloseTo(
      ways[0] ?? 0,
      6,
    );
    expect(Math.abs((ways[0] ?? 0) - (ways.at(-1) ?? 0))).toBeGreaterThan(0.1);
    expect(shop.toRoom(bx as number, by as number).b).toBeLessThan(-0.5);
  });

  test("a counter on its way is skimmed: the last one, or all of them with a minigun", () => {
    const skims = (id: ArmId) => {
      const { shop, shot } = indoors();
      const piece = (key: string, on: number, high: number): Piece => ({
        ...{
          key,
          kind: { name: key } as never,
          wall: false,
          outer: false,
          less: 0,
          high,
          takes: 1,
        },
        ...{ a0: 30 + on, a1: 30.2 + on, b0: 4, b1: 8 },
      });
      const pieces = [piece("first", 2, 0.8), piece("second", 3, 0.5), piece("rack", 5, 2)];
      vi.spyOn(shop, "pieces", "get").mockReturnValue(pieces);
      const wears = vi.spyOn(shop, "wears").mockImplementation((p) => p.key !== "first");
      const all = shot(1, 0, id);
      return [
        wears.mock.calls.map(([p, much]) => [p.key, much]),
        only(all, "tearDown").map(([, key, , , vx, vy, made, who]) => {
          return [key, Math.round(Math.hypot(vx as number, vy as number) * 1000) / 1000, made, who];
        }),
        only(all, "panic").map(([, , what, , haste]) => [what, haste]),
      ];
    };
    const broken = (key: string) => [key, 4, key, "me"];
    const [blow, bang] = [
      ["blow", "runs"],
      ["shot", undefined],
    ];
    expect(skims("sniper")).toEqual([
      ...[
        [
          ["rack", 34],
          ["second", 34],
        ],
        ["rack", "second"].map(broken),
        [blow, blow, bang],
      ],
    ]);
    expect(skims("minigun")).toEqual([
      [
        ["rack", 4],
        ["second", 4],
        ["first", 4],
      ],
      ["rack", "second"].map(broken),
      [blow, blow, bang],
    ]);
  });

  test("in a safehouse nobody gets hurt, nothing breaks and nobody minds", () => {
    const { shop, shot, fight } = indoors({}, { guests: 1 });
    Object.assign(shop.unit, { mall: { den: {}, level: 0 } });
    Object.assign(shop.people[0] as object, { a: 36, b: 6, down: 0 });
    const all = shot(1, 0);
    expect(all.map(([what]) => what)).toEqual([]);
    expect(fight.traces).toMatchObject([{ far: near(5.55) }]);
  });
});

describe("from another spot, at a slant and up on a bridge", () => {
  const WAY = -0.9;
  const [c, s] = [Math.cos(WAY), Math.sin(WAY)];
  const AT = { x: 3, y: -4, h: 5 };
  const on = (far: number): [number, number] => [AT.x + c * far, AT.y + s * far];
  const slant = (puts: (on: On) => void, id: ArmId = "sniper") => {
    const { shoots, ...own } = start(id);
    Object.assign(own.hero, AT);
    puts(own as unknown as On);
    return { all: shoots(id, WAY), ...own };
  };

  test("a wall: the sparks and the window are where the bullet ends", () => {
    const { all } = slant((own) => own.wall(own.near, ...on(9), WAY));
    const [x, y] = on(8.8).map(near);
    expect(only(all, "ping", "cracks")).toEqual([
      ["ping", x, y, 5],
      ["cracks", x, y, 0.9, near(c * 4), near(s * 4)],
    ]);
  });

  test("who and what it hits flies that way", () => {
    const { all } = slant(({ walker }) => walker("w", ...on(9), { low: 5 }));
    expect(only(all, "punch")).toEqual([["punch", "w", 100, near(c * 6), near(s * 6), "me", true]]);
    expect(only(all, "bang")).toEqual([["bang", 3, -4, "me"]]);
    const car = slant((own) => own.car("c", ...on(9), { h: 5 }));
    expect(only(car.all, "dent")).toEqual([["dent", "c", 34, near(c * 6), near(s * 6), "me"]]);
  });
});

test("a cart falls over", () => {
  const { near: round, named, shoots } = start();
  const cart = { x: 9, y: 0, dx: 0, dy: 1, vendor: VENDORS[0], key: "cart", seed: 1 };
  round.carts = [named("cart", cart as unknown as Cart)];
  expect(only(shoots(), "trample", "dent")).toEqual([["trample", "cart", 6, 0, "me"]]);
});

describe("the helicopter, once more", () => {
  const flying = { x: 20, y: 0, h: 30, falls: null };

  test("a friend, a car or somebody in a shop that stands before it gets the bullet", () => {
    for (const [what, puts] of [
      ["strike", ({ friend }: On) => friend("ann", 9, 0)],
      ["dent", ({ car }: On) => car("c", 9, 0)],
    ] as const) {
      const { shoots, ...on } = start();
      on.helicopters.flying = flying;
      puts(on as unknown as On);
      expect(only(shoots(), what, "hit").map(([kind]) => kind)).toEqual([what]);
    }
    const { shoots, ...on } = start();
    const shop = on.shop({ guests: 1 }, { looks: true });
    const [x, y] = shop.toMap(10, -3);
    const [dx, dy] = shop.wayOnMap(0, 1);
    Object.assign(on.hero, { x, y });
    Object.assign(shop.people[0] as object, { a: 10, b: 3, down: 0 });
    on.helicopters.flying = { ...flying, x: x + dx * 20, y: y + dy * 20 };
    expect(
      only(shoots("sniper", Math.atan2(dy, dx)), "brawl", "hit").map(([kind]) => kind),
    ).toEqual(["brawl"]);
  });

  test("not out of a station, and only the first bullet that goes up there gives light", () => {
    const { shoots, ...on } = start();
    on.station();
    on.helicopters.flying = { ...flying, x: 520 };
    expect(only(shoots(), "hit")).toEqual([]);
    const many = start();
    many.helicopters.flying = { ...flying, x: 5 };
    many.shoots("shotgun");
    expect(many.fight.traces.map((t) => t.first)).toEqual([true, ...Array(6).fill(false)]);
  });
});

describe("the windows of a shop, once more", () => {
  const shot = (change: (shop: ReturnType<On["shop"]>, on: On) => void) => {
    const { shoots, ...on } = start();
    const shop = on.shop({}, { a: 10, b: 6 });
    change(shop, on as unknown as On);
    const [dx, dy] = shop.wayOnMap(0, -1);
    return only(shoots("sniper", Math.atan2(dy, dx)), "cracks").map(([, , , reach]) => reach);
  };

  test("upstairs the glass stops it and breaks. In a safehouse it does not even do that", () => {
    const mall = (more: object) => (shop: ReturnType<On["shop"]>) => {
      Object.assign(shop.unit, { mall: more });
    };
    expect(shot(mall({ level: 1 }))).toEqual([0.2]);
    expect(shot(mall({ level: 0, den: {} }))).toEqual([]);
  });

  test("across the street it meets another window: that one breaks as from the street", () => {
    const wall = (shop: ReturnType<On["shop"]>, on: On) => {
      const [dx, dy] = shop.wayOnMap(0, -1);
      on.wall(on.near, ...shop.toMap(10, -9), Math.atan2(dy, dx));
    };
    expect(shot(wall)).toEqual([0.9, 0.2]);
  });
});

describe("where they aim", () => {
  test("how far a bullet of theirs would go, and where a bottle would land", () => {
    const { holds, fight, step, walker } = start();
    walker("w", 9, 0);
    holds("smg");
    expect(fight.sight(0)).toMatchObject({ far: near(8.55) });
    expect(fight.sight(1).far).toBe(22);
    holds("grenade");
    step({ aim: 1, exact: true, far: 7 });
    expect([fight.sight(1).far, fight.sight(1, 1).far, fight.sight(1, 99).far]).toEqual([7, 2, 16]);
  });

  test("out of a car from its edge on, for a bullet and for a bottle", () => {
    const { holds, fight, sits } = start();
    sits("own", "car", { long: 4, wide: 2 });
    holds("smg");
    expect(fight.sight(0).far).toBe(24);
    holds("grenade");
    expect([fight.sight(0, 1).far, fight.sight(0, 99).far]).toEqual([4, 18]);
    expect(start().fight.flame({ x: 0, y: 0, h: 0, dir: 0 }, 7.5, null)).toBe(7.5);
  });

  test("the barrel of a gun that they aim, for who stands before it. Not of what comes down", () => {
    const { holds, fight, step, hero, sits } = start();
    Object.assign(hero, { x: 3, y: 4, h: 1 });
    holds("smg");
    step();
    expect(fight.barrel).toBeNull();
    step({ aim: 1, exact: true });
    expect(fight.barrel).toEqual({ x: 3, y: 4, h: 1, dir: 1, reach: 22 });
    holds("grenade");
    step({ aim: 1, exact: true });
    expect(fight.barrel).toBeNull();
    sits("own", "car", { long: 4, wide: 2 });
    holds("rocket");
    step({ aim: 0, exact: true });
    expect(fight.barrel?.reach).toBe(34);
  });

  test("how far a flame goes that they see, out of a car from its edge on", () => {
    const { fight, walker, wall, near: round, car } = start();
    const from = { x: 0, y: 0, h: 0, dir: 0 };
    const own = car("own", 0, 0, { long: 4, wide: 2 });
    expect([fight.flame(from, 7.5, own), fight.flame({ ...from, dir: 3 }, 7.5, null)]).toEqual([
      ...[9.5, 0],
    ]);
    walker("w", 5, 0);
    wall(round, 8, 0);
    expect(fight.flame(from, 7.5, own)).toBeCloseTo(4.55, 6);
  });
});

describe("a shot of somebody else", () => {
  const FROM = { x: 0, y: 0, h: 0, dir: 0 };

  test("only shows its bullets, to what stops them here. Their own dice go on with it", () => {
    const { fight, walker, car, heard, me } = start();
    walker("w", 9, 0);
    // It came out of no car, also when there is one.
    car("parked", 0, 30);
    me.shake = 0;
    fight.seen(FROM, numberOfArm("sniper"));
    fight.seen(FROM, numberOfArm("smg"));
    expect(fight.traces.map(({ arm, dir, first }) => [arm, dir, first])).toEqual([
      [numberOfArm("sniper"), 0, true],
      [numberOfArm("smg"), near(roll(1) * 0.08), true],
    ]);
    expect(fight.traces[0]?.far).toBeCloseTo(8.55, 6);
    expect(fight.traces.map((t) => t.car)).toEqual([null, null]);
    expect([heard(), me.shake, fight.blows]).toEqual([[], 0, 0]);
  });

  test("all of a shotgun, and only the first of them gives light", () => {
    const { fight } = start();
    fight.seen(FROM, numberOfArm("shotgun"));
    expect(fight.traces.map((t) => t.first)).toEqual([true, ...Array(6).fill(false)]);
  });

  test("out of a car from its edge on, and not into that car. What flies or burns is shown elsewhere", () => {
    const { fight, car } = start();
    const own = car("own", 0, 0, { long: 4, wide: 2 });
    fight.seen(FROM, numberOfArm("sniper"), own);
    expect(fight.traces).toMatchObject([{ far: 60 }]);
    expect(fight.traces[0]?.car === own).toBe(true);
    for (const id of ["rocket", "flamer", "bat", "molotov"] as const) {
      fight.seen(FROM, numberOfArm(id));
    }
    expect(fight.traces).toHaveLength(1);
  });

  test("another player does not stop it here, as they would stop their own", () => {
    const { fight, friend } = start();
    friend("ann", 9, 0);
    fight.seen(FROM, numberOfArm("sniper"));
    expect(fight.traces[0]?.far).toBe(58);
  });
});
