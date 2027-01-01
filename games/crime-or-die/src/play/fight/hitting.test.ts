/**
 * Fists and a bat: on whom and what a blow lands, and what that is. And a blow or a flame of somebody else on whoever plays here. On paper:
 * `testfight.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import type { FenceKind } from "../../drive/fencekind";
import { vehicleOf } from "../../drive/vehicles";
import { numberOfArm } from "../../people/arms";
import { type Cart, VENDORS } from "../../shops/carts";
import type { Piece } from "../../shops/pieces";
import type { Panel } from "../kerb";
import { paperFighter } from "../testfight";

const near = (n: number) => expect.closeTo(n, 6);
type On = ReturnType<typeof paperFighter>;
const only = (all: readonly (readonly unknown[])[], ...kinds: string[]) =>
  all.filter(([what]) => kinds.includes(what as string));

function start() {
  const on = paperFighter();
  /** A blow that lands now, that way. */
  const hits = (id: "fists" | "bat", aim = 0) => {
    on.holds(id);
    Object.assign(on.fight, { blow: { t: 1, dir: aim, side: 1, landed: false }, rests: 1 });
    on.step({ aim, exact: true });
    return on.heard();
  };
  return { ...on, hits };
}
/** What one blow does to the east, with this on the street. */
const blow = (id: "fists" | "bat", puts: (on: On) => void, ...kinds: string[]) => {
  const { hits, ...on } = start();
  puts(on as unknown as On);
  const all = hits(id);
  return kinds.length > 0 ? only(all, ...kinds) : all;
};
const kind = { name: "boards", high: 1.2, half: 0.1, breaks: 3, keeps: 0.9, climb: 1 };
const panel = (key: string, x: number, more: object = {}): Panel =>
  ({
    ...{ key, x, y: 0, dir: 0, vx: 0, vy: 0, spin: 0, mass: 0, long: 0.2, wide: 2 },
    kind: { ...kind, ...more } as FenceKind,
  }) as Panel;
const cart = (key: string, x: number) =>
  ({ key, x, y: 0, dx: 0, dy: 1, vendor: VENDORS[0], seed: 1 }) as unknown as Cart;

describe("people", () => {
  test("with fists one, and with a bat three: the closest first", () => {
    const four = ({ walker }: On) => {
      for (const [name, x] of [
        ["4", 1.25],
        ["2", 1.15],
        ["1", 1.1],
        ["3", 1.2],
      ] as const)
        walker(name, x, 0);
    };
    expect(blow("fists", four, "because", "punch")).toEqual([
      ["because", "1", "blow"],
      ["punch", "1", 34, 2.2, 0, "me", false],
    ]);
    expect(blow("bat", four, "punch").map(([, who, much]) => [who, much])).toEqual([
      ["1", 100],
      ["2", 100],
      ["3", 100],
    ]);
    expect(blow("bat", four, "because").map(([, , why]) => why)).toEqual(Array(3).fill("swing"));
  });

  test("another player too, and who does not play goes first", () => {
    const both = ({ walker, friend }: On) => [friend("ann", 1, 0), walker("w", 1.2, 0)];
    expect(
      blow("fists", both, "punch", "strike", "flash").map(([what, who]) => [what, who]),
    ).toEqual([
      ["punch", "w"],
      ["strike", "ann"],
      ["flash", "shout"],
    ]);
    expect(blow("bat", ({ friend }) => friend("ann", 1, 0), "strike")).toEqual([
      ["strike", "ann", 20, 4.3, 0],
    ]);
  });

  test("not who is out of reach, beside it, or on another floor", () => {
    const lands = (x: number, y: number, low = 0) =>
      blow("fists", ({ walker }) => walker("w", x, y, { low }), "punch").length;
    // 1.3 metres, and how wide they are.
    expect([lands(1.59, 0), lands(1.61, 0)]).toEqual([1, 0]);
    const wide = 0.9 + Math.atan2(0.3, 1);
    const aside = (off: number) => lands(Math.cos(off), Math.sin(off));
    expect([aside(wide - 0.01), aside(wide + 0.01), aside(-wide + 0.01)]).toEqual([1, 0, 1]);
    expect([lands(1, 0, 1.5), lands(1, 0, 1.6)]).toEqual([1, 0]);
  });

  test("somebody in between catches it all: nothing behind them gets any", () => {
    const all = blow("fists", ({ walker, car }) => [walker("w", 1, 0), car("c", 1, 0)]);
    expect(only(all, "dent", "cracks", "tearDown")).toEqual([]);
  });
});

describe("a car right before them", () => {
  test("a loose one, one that is parked, or one in the traffic: one at a time, in that order", () => {
    const all = ({ car, kerb, body, near: round }: On) => {
      body("bus", 1, 0);
      kerb("parked", round, "car", 1, 0);
      car("loose", 1, 0);
    };
    expect(blow("fists", all, "dent", "unpark", "outOfTraffic")).toEqual([
      ["dent", "loose", 1, 2.2, 0, "me"],
    ]);
    const parked = ({ kerb, body, near: round }: On) => [
      body("bus", 1, 0),
      kerb("parked", round, "car", 1, 0),
    ];
    expect(blow("bat", parked, "dent", "unpark", "outOfTraffic")).toEqual([
      ["unpark", "parked"],
      ["dent", "parked, loose", 7, 4.3, 0, "me"],
    ]);
    expect(blow("fists", ({ body }) => body("bus", 1, 0), "dent", "outOfTraffic")).toEqual([
      ["outOfTraffic", "bus"],
      ["dent", "bus, loose", 1, 2.2, 0, "me"],
    ]);
  });

  test("of two of each the one that is there. Not a tree, a tram, or what is on a bridge", () => {
    const dents = (puts: (on: On) => void) => blow("fists", puts, "dent").map(([, c]) => c);
    expect(dents(({ car }) => [car("far", 20, 0), car("here", 1, 0)])).toEqual(["here"]);
    expect(dents(({ body }) => [body("far", 20, 0), body("here", 1, 0)])).toEqual(["here, loose"]);
    const kerbs = ({ kerb, near: round }: On) => {
      kerb("tree", round, "tree", 1, 0);
      kerb("far", round, "car", 10, 0);
      kerb("here", round, "car", 1, 0);
    };
    expect(dents(kerbs)).toEqual(["here, loose"]);
    const high = { h: 1.6 };
    expect(dents(({ car }) => car("c", 1, 0, high))).toEqual([]);
    expect(dents(({ body }) => body("b", 1, 0, high))).toEqual([]);
    expect(dents(({ kerb, near: round }) => kerb("k", round, "car", 1, 0, high))).toEqual([]);
    expect(dents(({ body }) => body("tram", 1, 0, { kind: "tram" }))).toEqual([]);
    expect(dents(({ body }) => body("bike", 1, 0, { vehicle: undefined }))).toEqual([]);
  });

  test("within a quarter of a metre of three quarters of their reach", () => {
    const dents = (x: number, y: number) =>
      blow("fists", ({ car }) => car("c", x, y, { long: 4, wide: 2 }), "dent").length;
    const reach = 1.3 * 0.75;
    expect([dents(reach + 2.24, 0), dents(reach + 2.26, 0)]).toEqual([1, 0]);
    expect([dents(1, 1.24), dents(1, 1.26)]).toEqual([1, 0]);
  });
});

describe("things", () => {
  test("a bat breaks what stands there: all of the loose things, one piece of a fence and one cart", () => {
    const all = (on: On) => {
      for (const name of ["a", "b"]) on.kerb(name, on.near, "loose", 1, 0.1);
      on.kerb("lamp post", on.near, "loose", 1, 0, { pole: true });
      on.near.panels = [panel("far", 1.6), panel("fence", 1.2)];
      on.near.carts = [named(on, "cart", 1.5), named(on, "other", 1.9)];
    };
    const named = (on: On, name: string, x: number) => on.named(name, cart(name, x));
    expect(blow("bat", all, "smash", "tearDown", "trample")).toEqual([
      ["smash", "a", 4.3, 0, "me"],
      ["smash", "b", 4.3, 0, "me"],
      ["tearDown", "fence", 1.2, 0, 4.3, 0, "boards", "me"],
      ["trample", "cart", 4.3, 0, "me"],
    ]);
    // With fists nothing of that.
    expect(blow("fists", all, "smash", "tearDown", "trample")).toEqual([]);
  });

  test("not a fence that is heavy, one that is a hedge, or wire", () => {
    for (const more of [{ heavy: true }, { solid: true }, { name: "wire" }]) {
      const fence = (on: On) => Object.assign(on.near, { panels: [panel("fence", 1.2, more)] });
      expect(blow("bat", fence, "tearDown")).toEqual([]);
    }
  });

  test("a window: right before them, and only when nothing else caught it", () => {
    const window = (on: On) => Object.assign(on.gives, { panes: 1 });
    expect(blow("bat", window)).toEqual([
      ["cracks", near(1.33), near(0), 0.55, 4, 0],
      ["noise", "bump", 1, 0, 1, 0],
    ]);
    expect(blow("bat", (on) => [window(on), on.walker("w", 1, 0)], "cracks")).toEqual([]);
  });

  test("how it sounds and how much it shakes: on somebody, on a thing, and nothing at all in the air", () => {
    const feels = (id: "fists" | "bat", puts: (on: On) => void) => {
      const { hits, me, ...on } = start();
      me.shake = 0;
      puts({ ...on, me } as unknown as On);
      return [only(hits(id), "noise").map(([, what]) => what), me.shake];
    };
    const somebody = ({ walker }: On) => walker("w", 1, 0);
    const something = ({ car }: On) => car("c", 1, 0);
    expect([feels("fists", somebody), feels("bat", somebody)]).toEqual([
      [["punch"], 0.07],
      [["whack"], 0.22],
    ]);
    expect([feels("bat", something), feels("bat", () => {})]).toEqual([
      [["bump"], 0.22],
      [[], 0],
    ]);
    expect(feels("fists", ({ friend }) => friend("ann", 1, 0))).toEqual([["punch"], 0.07]);
  });
});

describe("in a shop", () => {
  const indoors = (looks = false) => {
    const { hits, ...on } = start();
    const shop = on.shop({ guests: 1 }, { looks });
    Object.assign(shop.people[0] as object, { a: 80, b: 14, down: 0 });
    const [x, y] = shop.wayOnMap(1, 0);
    const piece = (key: string, more: object = {}) =>
      ({
        ...{
          key,
          kind: { name: `of ${key}` },
          wall: false,
          outer: false,
          less: 0,
          high: 1,
          takes: 1,
        },
        ...{ a0: 30.5, a1: 31.5, b0: 5, b1: 7, ...more },
      }) as unknown as Piece;
    const pieces = (...all: Piece[]) => vi.spyOn(shop, "pieces", "get").mockReturnValue(all);
    return {
      ...on,
      shop,
      piece,
      pieces,
      hits: (id: "fists" | "bat") => hits(id, Math.atan2(y, x)),
    };
  };

  test("whoever is in there, and no car or window of the street", () => {
    const { shop, hits, car, hero } = indoors();
    car("outside", hero.x, hero.y);
    Object.assign(shop.people[0] as object, { a: 31, b: 6 });
    const [vx, vy] = shop.wayOnMap(2.2, 0).map(near);
    const all = hits("fists");
    expect(only(all, "brawl", "because")).toEqual([
      ["because", "person 0", "blow"],
      ["brawl", "shop", 0, 34, { vx, vy, hurts: false, burns: false }, "me"],
    ]);
    expect(only(all, "dent")).toEqual([]);
    Object.assign(shop.people[0] as object, { down: 1 });
    expect(only(hits("fists"), "brawl", "dent")).toEqual([]);
  });

  test("what stands right before them: one thing with fists, and two with a bat. Never a wall or glass", () => {
    const { shop, piece, pieces, hits } = indoors();
    const pane = piece("pane", { pane: {} });
    pieces(piece("wall", { wall: true }), piece("one"), piece("two"), piece("three"), pane);
    const wears = vi.spyOn(shop, "wears").mockReturnValue(true);
    const torn = (id: "fists" | "bat") => {
      wears.mockClear();
      const all = hits(id);
      return [
        only(all, "tearDown").map(([, key]) => key),
        wears.mock.calls.map(([, much]) => much),
      ];
    };
    expect(torn("fists")).toEqual([["one"], [1]]);
    expect(torn("bat")).toEqual([
      ["one", "two"],
      [7, 7],
    ]);
    // It breaks when it had enough, in its middle, and who works there saw it.
    const [x, y] = shop.toMap(31, 6);
    const all = hits("fists");
    const [vx, vy] = shop.wayOnMap(2.2, 0);
    expect(only(all, "tearDown")).toEqual([
      ["tearDown", "one", near(x), near(y), near(vx), near(vy), "of one", "me"],
    ]);
    expect(only(all, "panic")).toEqual([
      ["panic", { a: near(31), b: near(6) }, "blow", "foe in their shop", "runs"],
    ]);
    wears.mockReturnValue(false);
    expect(only(hits("fists"), "tearDown", "panic")).toEqual([]);
    pieces(pane);
    wears.mockReturnValue(true);
    expect(only(hits("bat"), "tearDown")).toEqual([]);
  });

  test("it looks at what is right before them, and that makes a noise. Not when somebody stood in between", () => {
    const { shop, piece, pieces, hits, kerb, near: round, hero } = indoors();
    pieces(piece("one"));
    vi.spyOn(shop, "wears").mockReturnValue(true);
    const asks = vi.spyOn(shop, "piecesAt");
    // That is out on the street.
    kerb("bench", round, "loose", hero.x, hero.y);
    const all = hits("bat");
    expect(asks.mock.calls).toEqual([[{ a: near(30 + 1.9 * 0.7), b: near(6) }, 0.45]]);
    expect(only(all, "noise", "smash").map(([what, how]) => [what, how])).toEqual([
      ["noise", "bump"],
    ]);
    Object.assign(shop.people[0] as object, { a: 31, b: 6 });
    expect(only(hits("bat"), "tearDown")).toEqual([]);
  });

  test("in a safehouse no window breaks, also when nobody stands there", () => {
    const { shop, hits } = indoors();
    Object.assign(shop.unit, { mall: { den: {}, level: 0 } });
    expect(only(hits("bat"), "cracks")).toEqual([]);
  });

  test("from the street into a shop that is open: then nobody in there is scared by it", () => {
    const { shop, piece, pieces, hits, hero } = indoors(true);
    const [x, y] = shop.toMap(30, 6);
    Object.assign(hero, { x, y });
    pieces(piece("one"));
    vi.spyOn(shop, "wears").mockReturnValue(true);
    const all = hits("fists");
    expect(only(all, "tearDown").map(([, key]) => key)).toEqual(["one"]);
    expect(only(all, "panic")).toEqual([]);
  });

  test("in a safehouse a blow does nothing to anybody, and breaks no window", () => {
    const { shop, hits } = indoors();
    Object.assign(shop.unit, { mall: { den: {}, level: 0 } });
    Object.assign(shop.people[0] as object, { a: 31, b: 6 });
    expect(only(hits("bat"), "brawl", "because", "cracks")).toEqual([]);
  });
});

describe("from another spot, at a slant and up on a bridge", () => {
  const way = -0.9;
  const [c, s] = [Math.cos(way), Math.sin(way)];
  const at = (far: number): [number, number] => [3 + c * far, -4 + s * far];
  const slant = (h: number, puts: (on: On) => void, id: "fists" | "bat" = "bat") => {
    const { hits, ...on } = start();
    Object.assign(on.hero, { x: 3, y: -4, h });
    puts(on as unknown as On);
    return hits(id, way);
  };

  test("a car, somebody and a window, each right before them", () => {
    const push = [near(c * 4.3), near(s * 4.3)];
    const car = slant(5, (on) => on.car("c", ...at(1.5), { h: 5, long: 1, wide: 1 }));
    expect(only(car, "dent", "noise")).toEqual([
      ["dent", "c", 7, ...push, "me"],
      ["noise", "bump", near(3 + c), near(-4 + s), 1, 5],
    ]);
    const walker = slant(5, (on) => on.walker("w", ...at(1), { low: 5 }));
    expect(only(walker, "punch")).toEqual([["punch", "w", 100, ...push, "me", true]]);
    const [x, y] = at(1.9 * 0.7).map(near);
    expect(
      only(
        slant(5, () => {}),
        "cracks",
      ),
    ).toEqual([["cracks", x, y, 0.55, near(c * 4), near(s * 4)]]);
  });

  test("a fence and a cart stand on the street, so up there nobody reaches them", () => {
    const both = (on: On) => {
      on.near.panels = [{ ...panel("fence", 0), x: at(1.2)[0], y: at(1.2)[1] }];
      const [x, y] = at(1.5);
      on.near.carts = [on.named("cart", { ...cart("cart", x), y })];
    };
    const many = [0, 1.5, 1.6, 5].map((h) => only(slant(h, both), "tearDown", "trample").length);
    expect(many).toEqual([2, 2, 0, 0]);
  });
});

test("how far off a fence and a cart still break, and each of them makes a noise", () => {
  const breaks = (puts: (on: On) => void) =>
    blow("bat", puts, "tearDown", "trample", "smash", "noise").map(([what]) => what);
  const fence = (x: number) => (on: On) => Object.assign(on.near, { panels: [panel("fence", x)] });
  const food = (x: number) => (on: On) => {
    on.near.carts = [on.named("cart", cart("cart", x))];
  };
  expect([breaks(fence(2.79)), breaks(fence(2.81))]).toEqual([["tearDown", "noise"], []]);
  expect([breaks(food(2.69)), breaks(food(2.71))]).toEqual([["trample", "noise"], []]);
  const bench = ({ kerb, near: round }: On) => kerb("k", round, "loose", 1, 0);
  expect(breaks(bench)).toEqual(["smash", "noise"]);
  const two = (on: On) => [fence(1.2)(on), food(1.5)(on)];
  expect(breaks(two)).toEqual(["tearDown", "trample", "noise"]);
  // A tree does not break.
  expect(breaks(({ kerb, near: round }) => kerb("k", round, "tree", 1, 0))).toEqual([]);
});

test("one of both caught it: then nothing behind them gets any either", () => {
  const all = ({ walker, friend, car }: On) => [
    walker("w", 1, 0),
    friend("ann", 1, 0),
    car("c", 1, 0),
  ];
  expect(blow("bat", all, "dent", "punch", "strike").map(([what]) => what)).toEqual([
    "punch",
    "strike",
  ]);
});

test("who stands almost in them is in front of them too", () => {
  const lands = (off: number) =>
    blow("fists", ({ walker }) => walker("w", Math.cos(off) * 0.1, Math.sin(off) * 0.1), "punch")
      .length;
  const wide = 0.9 + Math.PI / 4;
  expect([lands(wide - 0.02), lands(wide + 0.02)]).toEqual([1, 0]);
});

test("a parked car and one in the traffic: also within a quarter of a metre", () => {
  const reach = 1.3 * 0.75;
  const { long } = vehicleOf("merrow");
  const parked = (x: number) =>
    blow("fists", ({ kerb, near: round }) => kerb("k", round, "car", x, 0), "unpark").length;
  const driven = (x: number) => blow("fists", ({ body }) => body("b", x, 0), "outOfTraffic").length;
  const edge = reach + 0.25;
  expect([parked(edge + long / 2 - 0.01), parked(edge + long / 2 + 0.01)]).toEqual([1, 0]);
  expect([driven(edge + 1.99), driven(edge + 2.01)]).toEqual([1, 0]);
});

test("a parked car anywhere in the city, and a car to the south of them as far as one to the east", () => {
  const { hits, hero, kerb, near: round, ...on } = start();
  Object.assign(hero, { x: 1000, y: -2000 });
  kerb("k", round, "car", 1001, -2000);
  expect(only(hits("fists"), "unpark")).toEqual([["unpark", "k"]]);
  const south = (far: number) => {
    on.loose.length = 0;
    on.car("c", 1000, -2000 + far, { long: 4, wide: 2 });
    return only(hits("fists", Math.PI / 2), "dent").length;
  };
  const edge = 1.3 * 0.75 + 0.25 + 1;
  expect([south(edge - 0.01), south(edge + 0.01)]).toEqual([1, 0]);
});

test("in a station the windows of the street above it are not theirs", () => {
  const { station, hits, gives } = start();
  station();
  gives.panes = 1;
  expect(only(hits("bat"), "cracks")).toEqual([]);
});

describe("what somebody else does to them", () => {
  const HIT = [14, 3, 4] as const;

  test("a light blow pushes them a bit, and it hurts", () => {
    const { me, hero, fight, heard } = start();
    me.shake = 0;
    fight.beaten(...HIT);
    expect([hero.x, hero.y, hero.down, me.shake]).toEqual([near(0.12), near(0.16), 0, 0.2]);
    expect(heard()).toEqual([
      ["flinch", hero],
      ["splash", near(0.12), near(0.16), near(1.2), near(1.6), 0],
      ["hurt", 14, "friend"],
    ]);
  });

  test("a hard one throws them over, because of who did it", () => {
    const { me, hero, fight, heard } = start();
    fight.beaten(15, 3, 4, "police");
    expect([hero.x, hero.down]).toEqual([0, 0.7]);
    expect(heard().map(([what, ...all]) => (what === "flinch" ? [what] : [what, ...all]))).toEqual([
      ["throws", "police"],
      ["knock", 3, 4],
      ["flinch"],
      ["splash", 0, 0, near(1.2), near(1.6), 0],
      ["hurt", 15, "police"],
    ]);
    me.shake = 0.9;
    fight.beaten(...HIT);
    expect(me.shake).toBe(0.9);
  });

  test("in a shop nobody flies through a wall, and nobody is pushed", () => {
    const { shop, hero, fight, heard } = start();
    shop();
    const { x, y } = hero;
    fight.beaten(...HIT);
    fight.beaten(20, 3, 4);
    expect([hero.x, hero.y, hero.down]).toEqual([x, y, 0.7]);
    expect(only(heard(), "knock", "throws")).toEqual([["throws", "friend"]]);
  });

  test("in a station they are pushed along the floor there", () => {
    const { station, hero, fight, heard } = start();
    station();
    fight.beaten(...HIT);
    expect([hero.x, only(heard(), "nudge")]).toEqual([
      500,
      [["nudge", hero, near(0.12), near(0.16)]],
    ]);
  });

  test("in a car it comes through the window: it only hurts", () => {
    for (const as of ["car", "rides"] as const) {
      const { me, sits, hero, fight, heard } = start();
      me.shake = 0;
      sits("own", as);
      fight.beaten(40, 3, 4, "police");
      expect([hero.down, me.shake, heard()]).toEqual([0, 0.2, [["hurt", 40, "police"]]]);
    }
  });

  test("on a train, or when they lie there already, nothing", () => {
    for (const change of [
      (on: On) => Object.assign(on.me, { travels: { now: { kind: "ride" } } }),
      (on: On) => on.me.vitals.drop(),
    ]) {
      const { hits: _, ...on } = start();
      change(on as unknown as On);
      on.fight.beaten(40, 3, 4);
      on.fight.scalded(5);
      expect(on.heard()).toEqual([]);
    }
  });

  test("a flame sets them on fire for three seconds, but not in a car", () => {
    const { sits, hero, fight, heard } = start();
    fight.scalded(2);
    expect(heard()).toEqual([
      ["ignite", hero, 3],
      ["hurt", 2, "friend"],
    ]);
    sits("own", "rides");
    fight.scalded(2);
    expect(heard()).toEqual([]);
  });
});

test("two who hit in the same step each hit who stands before them, for themselves", () => {
  const { fighter, holds, step, walker, heard, fight } = start();
  const bob = fighter("bob", 50, 0);
  walker("of ann", 1, 0);
  walker("of bob", 51, 0);
  holds("fists", 20, bob);
  for (const who of [fight, bob.fight]) {
    Object.assign(who, { blow: { t: 1, dir: 0, side: 1, landed: false }, rests: 1 });
  }
  step();
  step({}, bob);
  expect(only(heard(), "punch").map(([, who, , , , by]) => [who, by])).toEqual([
    ["of ann", "me"],
    ["of bob", "bob"],
  ]);
  expect(fight.armed).toBe(numberOfArm("fists"));
});
