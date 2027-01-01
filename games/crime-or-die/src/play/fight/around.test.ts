/**
 * Who is there to hit, and whom somebody means: who stands in front of them when they do not aim, and who is closest to where a thumb points. On the
 * street, in a shop, out of its window, in a station and out of a car. On paper: `testfight.ts`.
 */
import { describe, expect, test } from "vitest";
import { type ArmId, numberOfArm } from "../../people/arms";
import { paperFighter } from "../testfight";

const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
/** Puts somebody so many metres away, that way. */
const at = (dir: number, far: number): [number, number] => [
  Math.cos(dir) * far,
  Math.sin(dir) * far,
];

describe("without aiming", () => {
  /** Which way a blow goes of somebody who looks to the east. */
  const goes = (id: ArmId, puts: (on: On) => void) => {
    const on = paperFighter();
    on.holds(id);
    puts(on);
    on.step({ fire: true });
    return on.fight.blow?.dir;
  };
  const one =
    (dir: number, far: number, more: object = {}) =>
    ({ walker }: On) =>
      walker("w", ...at(dir, far), more);

  test("straight on, or at the closest in front of them, and that is not the first", () => {
    expect(goes("fists", () => {})).toBe(0);
    const two = ({ walker }: On) => [walker("far", ...at(1, 1.9)), walker("close", ...at(-1, 1))];
    expect(goes("fists", two)).toBeCloseTo(-1, 6);
  });

  test("with fists as far as a step more, with a gun as far as it shoots", () => {
    expect([goes("fists", one(1, 1.99)), goes("fists", one(1, 2.01))]).toEqual([near(1), 0]);
    expect([goes("smg", one(0.5, 21.9)), goes("smg", one(0.5, 22.1))]).toEqual([near(0.5), 0]);
  });

  test("with fists wide to both sides, with a gun half of that, and never behind them", () => {
    expect([goes("fists", one(1.49, 1)), goes("fists", one(1.51, 1))]).toEqual([near(1.49), 0]);
    expect([goes("smg", one(-0.74, 5)), goes("smg", one(-0.76, 5))]).toEqual([near(-0.74), 0]);
  });

  test("out of a car to every side, from where that car ends", () => {
    const behind =
      (far: number) =>
      ({ walker, sits }: On) => [sits("own", "car", { long: 4, wide: 2 }), walker("w", -far, 0)];
    expect([goes("smg", behind(23.9)), goes("smg", behind(24.1))]).toEqual([near(Math.PI), 0]);
  });

  test("only who is as high as they are", () => {
    const high = (low: number) => goes("fists", one(1, 1, { low }));
    expect([high(1.5), high(1.6), high(-1.5), high(-1.6)]).toEqual([near(1), 0, near(1), 0]);
  });

  test("nobody who flies or lies there", () => {
    const state = (name: string) => goes("fists", one(1, 1, { state: name }));
    expect([state("walk"), state("fly"), state("lie")]).toEqual([near(1), 0, 0]);
  });
});

describe("other players", () => {
  const goes = (puts: (on: On) => void) => {
    const on = paperFighter();
    on.holds("smg");
    puts(on);
    on.step({ fire: true });
    return on.fight.blow?.dir !== 0;
  };

  test("when friendly fire is on, and they are on their feet in the same place", () => {
    const friend = (more: object = {}) =>
      goes((on) => on.friend("ann", ...at(0.5, 5), more as { shop?: number }));
    expect(friend()).toBe(true);
    expect(
      goes((on) => [
        on.friend("ann", ...at(0.5, 5)),
        Object.assign(on.town, { friendlyFire: false }),
      ]),
    ).toBe(false);
    expect(friend({ shop: 77 })).toBe(false);
    for (const state of ["walk", "run", "climb", "help", "inside", "gown", "station"]) {
      expect([state, friend({ state })]).toEqual([state, true]);
    }
    for (const state of ["drive", "ride", "down", "bin"]) {
      expect([state, friend({ state })]).toEqual([state, false]);
    }
  });

  test("of two in a shop with them only who is in that shop", () => {
    const on = paperFighter();
    on.holds("smg");
    const shop = on.shop();
    const spot = (a: number): [number, number] => shop.toMap(30 + a, 6);
    Object.assign(on.hero, { dx: 0.6, dy: -0.8 });
    on.friend("elsewhere", ...spot(2), { shop: 77 });
    on.friend("here", ...spot(5), { shop: shop.id });
    const stop = on.fight.sight(Math.atan2(-0.8, 0.6));
    expect([stop.friend?.id, stop.far]).toEqual(["here", near(4.55)]);
  });
});

describe("in a shop", () => {
  /** Somebody at so many metres from the left and from the front, and whoever plays at 10 and 6. They look to the front door side. */
  const start = (plan: Parameters<On["shop"]>[0] = {}, id: ArmId = "smg") => {
    const on = paperFighter();
    on.holds(id);
    const shop = on.shop(plan, { a: 10, b: 6 });
    const way = (da: number, db: number) => {
      const [x, y] = shop.wayOnMap(da, db);
      return Math.atan2(y, x);
    };
    const look = (da: number, db: number) => {
      const [dx, dy] = shop.wayOnMap(da, db);
      Object.assign(on.hero, { dx, dy });
    };
    const puts = (n: number, a: number, b: number, more: object = {}) =>
      Object.assign(shop.people[n] as object, { a, b, down: 0, ...more });
    const dir = () => {
      on.step({ fire: true });
      return on.fight.blow?.dir;
    };
    return { ...on, shop, way, look, puts, dir };
  };

  test("who works and shops in there, as long as they are on their feet. Not who walks past outside", () => {
    const { look, puts, way, dir, walker, shop } = start({ guests: 2 });
    look(1, 0);
    puts(0, 13, 7, { down: 1 });
    puts(1, 14, 5);
    // Behind a wall, and closer.
    walker("outside", ...shop.toMap(40, -1));
    expect(dir()).toBeCloseTo(way(4, -1), 6);
  });

  test("the police who came in after them too", () => {
    const { look, way, dir, walker, shop } = start();
    look(1, 0);
    walker("officer", ...shop.toMap(13, 6.5));
    expect(dir()).toBeCloseTo(way(3, 0.5), 6);
  });

  test("with a gun also who walks past the window, on the street", () => {
    const passes = (id: ArmId, a: number, b: number, more: object = {}) => {
      const { look, dir, way, walker, shop } = start({}, id);
      look(0, -1);
      walker("outside", ...shop.toMap(a, b), more);
      return Math.abs((dir() ?? 9) - way(a - 10, b - 6)) < 1e-6;
    };
    // The window goes up to the door, at 19 metres.
    expect(passes("smg", 11, -3)).toBe(true);
    expect(passes("bat", 10.1, -3)).toBe(false);
    for (const more of [{ state: "fly" }, { state: "lie" }, { indoors: {} }]) {
      expect(passes("smg", 11, -3, more)).toBe(false);
    }
    expect([passes("smg", 11, -15.9), passes("smg", 11, -16.1)]).toEqual([true, false]);
  });

  test("but not through a wall, and not from another floor than that of the street", () => {
    const { look, dir, way, walker, shop, hero } = start();
    const [x, y] = shop.toMap(40, 6);
    Object.assign(hero, { x, y });
    look(0, -1);
    walker("outside", ...shop.toMap(41, -3));
    expect(dir()).toBeCloseTo(way(0, -1), 6);
    const upstairs = start();
    Object.assign(upstairs.shop.unit, { mall: { level: 1 } });
    upstairs.look(0, -1);
    upstairs.walker("outside", ...upstairs.shop.toMap(11, -3));
    expect(upstairs.dir()).toBeCloseTo(upstairs.way(0, -1), 6);
  });
});

test("from the street: who is in the shop that they look into", () => {
  const on = paperFighter();
  on.holds("smg");
  const shop = on.shop({ guests: 1 }, { looks: true });
  const [x, y] = shop.toMap(10, -3);
  const [dx, dy] = shop.wayOnMap(0, 1);
  Object.assign(on.hero, { x, y, dx, dy });
  Object.assign(shop.people[0] as object, { a: 11, b: 3, down: 0 });
  on.step({ fire: true });
  const [wx, wy] = shop.wayOnMap(1, 6);
  expect(on.fight.blow?.dir).toBeCloseTo(Math.atan2(wy, wx), 6);
});

describe("other players on the other side of a window", () => {
  const meets = (looks: boolean, puts: (on: On, shop: ReturnType<On["shop"]>) => void) => {
    const on = paperFighter();
    on.holds("smg");
    const shop = on.shop({}, { a: 10, b: 6, looks });
    const [x, y] = shop.toMap(10, looks ? -3 : 6);
    Object.assign(on.hero, { x, y });
    puts(on, shop);
    const [dx, dy] = shop.wayOnMap(0, looks ? 1 : -1);
    return on.fight.sight(Math.atan2(dy, dx)).friend?.id;
  };
  const friend =
    (b: number, more: (shop: { id: number }) => object) => (on: On, shop: ReturnType<On["shop"]>) =>
      void on.friend("ann", ...shop.toMap(10, b), more(shop));

  test("out of a shop: who is on the street, and not who is in another shop", () => {
    expect(
      meets(
        false,
        friend(-3, () => ({ shop: 0 })),
      ),
    ).toBe("ann");
    expect(
      meets(
        false,
        friend(-3, () => ({ shop: 77 })),
      ),
    ).toBeUndefined();
    expect(
      meets(
        false,
        friend(-3, () => ({ shop: 0, state: "down" })),
      ),
    ).toBeUndefined();
  });

  test("into a shop: who is in that one", () => {
    expect(
      meets(
        true,
        friend(4, ({ id }) => ({ shop: id })),
      ),
    ).toBe("ann");
    expect(
      meets(
        true,
        friend(4, () => ({ shop: 77 })),
      ),
    ).toBeUndefined();
  });

  test("nobody when friendly fire is off, or out of a safehouse", () => {
    const off = (on: On, shop: ReturnType<On["shop"]>) => {
      friend(-3, () => ({ shop: 0 }))(on, shop);
      Object.assign(on.town, { friendlyFire: false });
    };
    expect(meets(false, off)).toBeUndefined();
    const safe = (on: On, shop: ReturnType<On["shop"]>) => {
      on.friend("ann", ...shop.toMap(10, 3), { shop: shop.id });
      Object.assign(shop.unit, { mall: { den: {}, level: 0 } });
    };
    expect(meets(false, safe)).toBeUndefined();
  });
});

test("with a bat nobody turns to who walks past the window, or to the helicopter", () => {
  const on = paperFighter();
  const shop = on.shop({}, { a: 10, b: 0.9 });
  on.holds("bat");
  const [dx, dy] = shop.wayOnMap(0, -1);
  Object.assign(on.hero, { dx, dy });
  on.walker("outside", ...shop.toMap(10.5, -0.5));
  on.step({ fire: true });
  expect(on.fight.blow?.dir).toBeCloseTo(Math.atan2(dy, dx), 6);
  const street = paperFighter();
  street.holds("bat");
  street.helicopters.flying = { x: 1, y: 1, h: 30, falls: null };
  street.step({ fire: true });
  expect(street.fight.blow?.dir).toBe(0);
});

test("whoever hits is not always the first of the list: each from where they stand, and the way they look", () => {
  const on = paperFighter();
  const bob = on.fighter("bob", 50, 0);
  Object.assign(bob.hero, { dx: 0, dy: -1 });
  on.step({ fire: true }, bob);
  on.step({ fire: true });
  expect([bob.fight.blow?.dir, on.fight.blow?.dir]).toEqual([near(-Math.PI / 2), 0]);
  on.walker("before bob", 50.5, -0.9);
  Object.assign(bob.fight, { rests: 0 });
  on.step({ fire: true }, bob);
  expect(bob.fight.blow?.dir).toBeCloseTo(Math.atan2(-0.9, 0.5), 6);
});

test("in a station: who stands on that floor, and not the street above it", () => {
  const on = paperFighter();
  on.holds("smg");
  on.station([{ a: 5, b: 2, down: 0 }]);
  on.walker("above", 503, -1);
  on.step({ fire: true });
  expect(on.fight.blow?.dir).toBeCloseTo(Math.atan2(2, 5), 6);
});

describe("a thumb that is a bit off", () => {
  const aims = (aim: number, puts: (on: On) => void, id: ArmId = "smg", exact = false) => {
    const on = paperFighter();
    on.holds(id);
    puts(on);
    on.step({ aim, exact });
    return on.fight.aims;
  };

  test("is helped to who is closest to that way, and not to who is closest", () => {
    const two = ({ walker }: On) => [
      walker("close", ...at(0.1, 3)),
      walker("there", ...at(-0.05, 15)),
    ];
    expect(aims(0, two)).toBeCloseTo(-0.05, 6);
    expect(aims(0, two, "smg", true)).toBe(0);
  });

  test("only as much as that gun allows, and as far as it shoots", () => {
    const w = (dir: number, far: number) => (on: On) => on.walker("w", ...at(dir, far));
    expect([aims(0, w(0.139, 9)), aims(0, w(0.141, 9))]).toEqual([near(0.139), 0]);
    expect([aims(0, w(0.1, 21.9)), aims(0, w(0.1, 22.1))]).toEqual([near(0.1), 0]);
    // Of what they throw they see where it comes down.
    expect(aims(0, w(0.1, 9), "grenade")).toBe(0);
  });

  test("is helped to the helicopter of the police, however high that is", () => {
    const flies = (more: object = {}) => {
      return ({ helicopters }: On) => {
        helicopters.flying = { x: 20, y: 1, h: 30, falls: null, ...more };
      };
    };
    const there = near(Math.atan2(1, 20));
    expect([aims(0, flies()), aims(0, flies({ falls: {} })), aims(0, flies({ x: 23 }))]).toEqual([
      ...[there, 0, 0],
    ]);
    // Not out of a station, and not with the cannon: that does not go up so high.
    const on = paperFighter();
    on.holds("smg");
    on.station();
    on.helicopters.flying = { x: 520, y: 1, h: 30, falls: null };
    on.step({ aim: 0 });
    expect(on.fight.aims).toBe(0);
    const tank = paperFighter();
    tank.sits("tank", "car", { vehicle: { name: "army-tank" }, arm: 0 });
    tank.helicopters.flying = { x: 20, y: 1, h: 30, falls: null };
    tank.step();
    tank.step({ aim: 0 });
    expect([tank.fight.armed, tank.fight.aims]).toEqual([numberOfArm("cannon"), near(0)]);
  });
});
