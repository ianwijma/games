/**
 * What the police see, exactly: how far, how wide and past what. Where they can go in after somebody, the trail they follow, at whom they shoot
 * and who of them drives into a car. One question at a time. How a chase goes with all of that is in `police.test.ts` and `war.test.ts`.
 */
import { describe, expect, test, vi } from "vitest";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import { Floor } from "../../play/floor";
import type { Hero } from "../../play/guest";
import { ALL_OUT, ALL_ROUND, FORCES, FROM_CAR, GO_IN, ON_FOOT, UNLIT, WAR } from "../../play/law";
import type { File } from "../../play/policefile";
import type { Premises } from "../../play/premises";
import type { StationFloor } from "../../play/stationfloor";
import { type Looks, type Player, policeLooks } from "../../play/testlooks";
import { PLAIN, testSpot } from "../../play/testspot";
import { hallId, shopId } from "../../shops/company";
import { densOf } from "../../shops/den";
import type { Walker } from "../../traffic/walker";
import { bareIn } from "./rules-eyes";
import { inDen } from "./rules-premises";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), ...PLAIN });
const HERE = testSpot(city);
const start = policeLooks(city, HERE);
const WEST = { dx: -1 };
const SHOP = 5_000_000;

/** Whether an officer `x` metres away who looks at them sees who plays, with everything else as it is here. */
function sees(
  x: number,
  is: Partial<Player> = {},
  body: Partial<Hero> = {},
  officer: Partial<Walker> = {},
  puts: (own: Looks, who: Player) => void = () => {},
  what: "blow" | "shots" = "blow",
) {
  const own = start();
  const who = own.player(0, 0, is, body);
  // Nothing stands in between: what does has a test of its own.
  vi.spyOn(own.town.stands, "wallsOf").mockReturnValue([]);
  own.officer(x, 0, { ...WEST, ...officer });
  puts(own, who);
  own.police.crime(who, what, HERE.x + 4000, HERE.y);
  return own.police.fileOf(who).heat > 0;
}

describe("an officer sees", () => {
  const far = ON_FOOT.far;
  test("as far as thirty-two metres, and with too much cash half as far again", () => {
    expect([sees(far - 0.1), sees(far + 0.1)]).toEqual([true, false]);
    const rich = { flashy: true };
    expect([sees(far * 1.5 - 0.1, rich), sees(far * 1.5 + 0.1, rich)]).toEqual([true, false]);
  });
  test("only what is before them, on both sides as wide, but all round within ten metres", () => {
    const turned = (angle: number, x = 30, what: "blow" | "shots" = "blow") => {
      const to = { dx: -Math.cos(angle), dy: Math.sin(angle) };
      return sees(x, {}, {}, to, () => {}, what);
    };
    for (const side of [1, -1]) {
      expect(turned(side * (ON_FOOT.wide - 0.01))).toBe(true);
      expect(turned(side * (ON_FOOT.wide + 0.01))).toBe(false);
    }
    expect([turned(Math.PI, ALL_ROUND - 0.1), turned(Math.PI, ALL_ROUND + 0.1)]).toEqual([
      ...[true, false],
    ]);
    expect(turned(Math.PI, 30, "shots")).toBe(true);
    // The same from a corner, where both ways count.
    const slant = (angle: number) => {
      const own = start();
      const who = own.player();
      vi.spyOn(own.town.stands, "wallsOf").mockReturnValue([]);
      const way = Math.atan2(-16, -12) + angle;
      own.officer(12, 16, { dx: Math.cos(way), dy: Math.sin(way) });
      own.police.crime(who, "blow", HERE.x + 4000, HERE.y);
      return own.police.fileOf(who).heat > 0;
    };
    expect([1.29, -1.29, 1.31, -1.31].map(slant)).toEqual([true, true, false, false]);
  });
  test("nobody who is more than six metres higher or lower", () => {
    expect([sees(20, {}, { h: 5.9 }), sees(20, {}, { h: 6.1 })]).toEqual([true, false]);
    expect([sees(20, {}, { h: 4 }, { low: 9.9 }), sees(20, {}, { h: 4 }, { low: 10.1 })]).toEqual([
      ...[true, false],
    ]);
  });
  test("down into a storm channel only from its edge, or when they are down there too", () => {
    expect([sees(20, {}, { h: -1.19 }), sees(20, {}, { h: -1.21 })]).toEqual([true, false]);
    expect([sees(9.9, {}, { h: -3 }), sees(10.1, {}, { h: -3 })]).toEqual([true, false]);
    expect([
      sees(20, {}, { h: -3 }, { low: -1.21 }),
      sees(20, {}, { h: -3 }, { low: -1.19 }),
    ]).toEqual([...[true, false]]);
  });
  test("a car without lamps less far in the dark, and by day as far as any", () => {
    const dims = (x: number, hour: number, dim: boolean, seat: "car" | "rides" = "car") =>
      sees(x, {}, {}, {}, (own, who) => {
        own.flow.hour = hour;
        who.hero[seat] = own.car("merrow", 0, 0, 0, { dim });
      });
    const close = far * (1 - UNLIT);
    for (const seat of ["car", "rides"] as const) {
      expect([dims(close - 0.1, 1, true, seat), dims(close + 0.1, 1, true, seat)]).toEqual([
        ...[true, false],
      ]);
    }
    expect([dims(far - 0.1, 1, false), dims(far - 0.1, 13, true)]).toEqual([true, true]);
  });
  test("nobody in a big bin, but for who they found in there", () => {
    const binned = { binned: true };
    expect(sees(5, binned)).toBe(false);
    const found = (own: Looks, who: Player) => {
      own.police.fileOf(who).bin = "found";
    };
    expect(sees(5, binned, {}, {}, found)).toBe(true);
    const own = start();
    const who = own.player(0, 0, binned);
    expect(own.police.hides(who)).toBe(true);
    own.police.fileOf(who).bin = "found";
    expect(own.police.hides(who)).toBe(false);
    own.police.fileOf(who).bin = "hides";
    expect(own.police.hides(who)).toBe(true);
    expect(own.police.hides(own.player())).toBe(false);
  });
  test("out of a car further, and not who is in a shop, unless that one shoots out of the window", () => {
    const own = start();
    vi.spyOn(own.town.stands, "wallsOf").mockReturnValue([]);
    own.patrol(FROM_CAR.far - 0.1, 0, Math.PI);
    const who = own.player();
    own.police.crime(who, "blow", HERE.x + 4000, HERE.y);
    expect(own.police.fileOf(who).heat).toBe(1);
    const inside = (clear: boolean) =>
      sees(20, { shop: SHOP, away: true }, {}, {}, (o, one) => {
        o.shop(SHOP, { clear: () => clear });
        o.police.bares(one);
      });
    expect([inside(true), inside(false)]).toEqual([true, false]);
  });
  test("for six seconds after every shot, and never into a station: that has no windows", () => {
    const bare = (ago: number, station = false) => {
      const own = start();
      const who = own.player(0, 0, { shop: SHOP, away: true });
      own.shop(SHOP);
      if (station) own.police["floors"].set(SHOP, { id: SHOP } as Floor);
      own.police.bares(who);
      own.town.now += ago;
      return bareIn(own.police, who) !== null;
    };
    expect([bare(5.9), bare(6.1), bare(1, true)]).toEqual([true, false, false]);
    for (const is of ["off", "officer"] as const) {
      const own = start();
      const who = own.player(0, 0, is === "officer" ? { police: true } : {});
      if (is === "off") own.police.strength = "off";
      own.police.bares(who);
      expect(own.police.files.size).toBe(0);
    }
  });
});

describe("whom they search for they know from afar", () => {
  const knows = (
    does: (own: Looks, who: Player, file: File) => void,
    seat: "car" | "rides" | null = null,
  ) => {
    const own = start();
    const who = own.player();
    const file = own.police.fileOf(who);
    file.circle = { x: HERE.x, y: HERE.y, r: 90 };
    if (seat) who.hero[seat] = own.car("merrow", 0);
    does(own, who, file);
    return own.police.recognises(who);
  };
  const carOf = ({ hero }: Player) => (hero.car ?? hero.rides) as NonNullable<Hero["car"]>;
  const face = (own: Looks, who: Player) => void own.police["faces"].set(who, 1e9);
  const looks = (_: Looks, _who: Player, file: File) => void Object.assign(file, { looks: true });
  test("on foot by how they look, of this chase or of one before it", () => {
    expect([knows(() => {}), knows(looks), knows(face)]).toEqual([false, true, true]);
  });
  test("in a car by that car alone", () => {
    for (const seat of ["car", "rides"] as const) {
      expect([knows(() => {}, seat), knows(looks, seat), knows(face, seat)]).toEqual([
        ...[false, false, false],
      ]);
      expect(knows((_, who, file) => void Object.assign(file, { car: carOf(who) }), seat)).toBe(
        true,
      );
      expect(knows((own, who) => void own.police["known"].set(carOf(who), 1e9), seat)).toBe(true);
    }
  });
  test("and by anything as long as they only just lost them", () => {
    const fresh = (_: Looks, _who: Player, file: File) =>
      void Object.assign(file, { circle: null });
    expect([knows(fresh), knows(fresh, "car")]).toEqual([true, true]);
  });
});

describe("past a building", () => {
  /** A wall of a house halfway between the spot and ten metres further, and whether they see past it. */
  const past = (
    is: object = {},
    to: { x: number; y: number } = { x: HERE.x + 10, y: HERE.y },
    into: Floor | null = null,
  ) => {
    const own = start();
    const house = { index: 3, island: 0 };
    const asked = vi.spyOn(own.flow.finder, "housesIn").mockReturnValue(new Set([house]) as never);
    const wall = { x: HERE.x + 5, y: HERE.y, dir: Math.PI / 2, long: 4, wide: 0.4, ...is };
    vi.spyOn(own.town.stands, "wallsOf").mockReturnValue([wall] as never);
    return { clear: own.police.clear(HERE, to, into), asked: asked.mock.calls };
  };
  test("nobody looks through a wall, but over a low one and through a fence", () => {
    expect(past().clear).toBe(false);
    expect([past({ low: true }).clear, past({ bar: true }).clear]).toEqual([true, true]);
    expect(past({ y: HERE.y + 3 }).clear).toBe(true);
  });
  test("only what is in between counts, and not the wall they stand against", () => {
    const at = (x: number) => past({ x: HERE.x + x }).clear;
    // The near side of it, at 20 centimetres from where they look at.
    expect([at(9.95), at(10.05), at(12), at(-3)]).toEqual([false, true, true, true]);
    // Right beside each other nothing is in between.
    const close = (x: number) => past({ x: HERE.x + 0.5 }, { x: HERE.x + x, y: HERE.y }).clear;
    expect([close(0.99), close(1.01)]).toEqual([true, false]);
    const slant = { x: HERE.x + 8, y: HERE.y - 6 };
    expect(past({ x: HERE.x + 4, y: HERE.y - 3, dir: 1 }, slant).clear).toBe(false);
    expect(past({ x: HERE.x + 4, y: HERE.y + 3, dir: 1 }, slant).clear).toBe(true);
  });
  test("it looks at the houses between the two spots, whichever is first", () => {
    const box = (to: { x: number; y: number }) => past({}, to).asked[0];
    const [x, y] = [HERE.x, HERE.y];
    expect(box({ x: x + 8, y: y + 2 })).toEqual([x, y, x + 8, y + 2]);
    expect(box({ x: x - 8, y: y - 2 })).toEqual([x - 8, y - 2, x, y]);
  });
  test("into a shop they look through its own window, past its own house but not past another one", () => {
    const shop = (index: number, island: number, clear = true) =>
      ({ clear: () => clear, unit: { house: { index, island } } }) as unknown as Floor;
    const to = { x: HERE.x + 10, y: HERE.y };
    expect(past({}, to, shop(3, 0)).clear).toBe(true);
    expect([past({}, to, shop(4, 0)).clear, past({}, to, shop(3, 1)).clear]).toEqual([
      false,
      false,
    ]);
    expect(past({}, to, shop(3, 0, false)).clear).toBe(false);
  });
});

describe("in there with them", () => {
  const looks = (x: number, y = 0, is: Partial<Premises> = {}) => {
    const own = start();
    const w = own.someone(0, 0, { dx: 1, dy: 0 });
    return own.police.watches(own.shop(SHOP, is), w, own.player(x, y));
  };
  test("an officer sees as far as that place is clear, before them or right behind them", () => {
    expect([looks(27.9), looks(28.1)]).toEqual([true, false]);
    expect([looks(41, 0, { sight: 42 }), looks(5, 0, { clear: () => false })]).toEqual([
      ...[true, false],
    ]);
    expect([looks(-2.9), looks(-3.1)]).toEqual([true, false]);
    const at = (angle: number) => looks(Math.cos(angle) * 9, Math.sin(angle) * 9);
    expect([1.39, -1.39, 1.41, -1.41].map(at)).toEqual([true, true, false, false]);
    // The same from a corner, where both ways count.
    const slant = (angle: number) => {
      const own = start();
      const way = Math.atan2(-4, 3) + angle;
      const w = own.someone(0, 0, { dx: Math.cos(way), dy: Math.sin(way) });
      return own.police.watches(own.shop(SHOP), w, own.player(6, -8));
    };
    expect([1.39, -1.39, 1.41, -1.41].map(slant)).toEqual([true, true, false, false]);
  });
  test("no more of them go in than there is room for at that heat", () => {
    const room = (heat: number, there: number) => {
      const own = start();
      const [floor, other] = [own.shop(SHOP), own.shop(SHOP + 1)];
      const unit = own.unit(...Array.from({ length: there }, (_, k) => own.someone(k)));
      for (const o of unit.officers) o.floor = floor;
      own.officer(9, 0, {}, other);
      own.officer(12);
      return own.police.hasRoom({ inside: floor, heat } as unknown as File);
    };
    for (const [k, most] of GO_IN.entries()) {
      expect([room(k + 1, most - 1), room(k + 1, most)]).toEqual([true, false]);
    }
    const own = start();
    expect(own.police.hasRoom({ inside: null, heat: 1 } as unknown as File)).toBe(false);
  });
  test("they follow into a shop on the street floor, and not into a safehouse, upstairs or their own place", () => {
    const into = (mall: object | undefined, found = true) => {
      const own = start();
      const unit = { key: "a shop", mall };
      const asked = vi
        .spyOn(own.town.stands, "unitOf")
        .mockReturnValue((found ? unit : undefined) as never);
      const who = own.player(0, 0, { shop: SHOP, away: true });
      const floor = own.police["floorOf"](who);
      expect(own.police["floorOf"](who) === floor).toBe(true);
      // What they found out once they do not ask again.
      expect(asked.mock.calls.length).toBe(floor ? 1 : 2);
      expect(asked.mock.calls[0]).toEqual([SHOP, HERE.x, HERE.y]);
      return floor instanceof Floor && floor.id === SHOP;
    };
    expect([into(undefined), into({}), into({ level: 0 })]).toEqual([true, true, true]);
    expect([into({ level: 1 }), into({ den: {} }), into(undefined, false)]).toEqual([
      ...[false, false, false],
    ]);
    const civic = (what: string) => into({ civic: { site: { what } } });
    expect([civic("police"), civic("hospital")]).toEqual([false, true]);
    const own = start();
    expect(own.police["floorOf"](own.player())).toBeNull();
  });
  test("they know every safehouse, and nothing else, as one", () => {
    const own = start();
    const [den] = densOf(city);
    if (!den) throw new Error("no safehouse");
    const isDen = (shop: number) => inDen(own.police, own.player(0, 0, { shop }));
    expect([isDen(shopId(hashText(den.key))), isDen(SHOP), isDen(0)]).toEqual([true, false, false]);
  });
  test("a station they get to know a bit at a time, one of them in every look", () => {
    const own = start();
    const plan = (ready: boolean) => ({ ready, exits: [1], explore: vi.fn() });
    const plans = [plan(false), plan(false), plan(true)];
    for (const [k, one] of plans.entries()) {
      own.police["stops"].set(hallId(0, k), { plan: one } as never);
    }
    const asks = (stop: number) =>
      own.police["floorOf"](own.player(0, 0, { shop: hallId(0, stop) }));
    for (const _ of [1, 2]) for (const k of [0, 1, 2]) expect(asks(k) !== null).toBe(k === 2);
    expect(plans.map((p) => p.explore.mock.calls)).toEqual([[[500]], [], []]);
    own.town.now += 0.1;
    asks(2);
    asks(1);
    expect(plans.map((p) => p.explore.mock.calls.length)).toEqual([1, 1, 0]);
  });
  test("a real one is ready after a while, and then stays the same", () => {
    const own = start();
    const stops = city.islands.flatMap(({ transit }, island) =>
      transit.stops.map(({ system }, stop) => ({ system, id: hallId(island, stop) })),
    );
    const real = stops.find(({ system }) => system === "metro");
    const without = stops.find(({ system }) => !system);
    if (!real) throw new Error("no metro");
    const asks = (id: number) => own.police["floorOf"](own.player(0, 0, { shop: id }));
    let [floor, tries] = [asks(real.id), 1];
    for (; !floor && tries < 200; tries++) {
      own.town.now += 0.1;
      floor = asks(real.id);
    }
    expect(tries).toBeGreaterThan(1);
    expect([floor?.id, floor?.level, asks(real.id) === floor]).toEqual([real.id, -1, true]);
    expect(asks(hallId(0, 999))).toBeNull();
    if (without) expect(asks(without.id)).toBeNull();
    expect([...own.police["stops"].keys()]).toEqual([real.id]);
    // Under the street, and somebody on the platform can be seen along it.
    const low = Math.min(...(floor as StationFloor).plan.spots.map(({ at }) => at.z));
    expect(low).toBeLessThan(-4);
  });
});

describe("the trail of somebody", () => {
  const trail = (...at: readonly number[]) =>
    ({ crumbs: at.map((x, n) => ({ x, y: 0, n: n + 10 })) }) as unknown as File;
  const own = { crumb: -1 };
  const follow = (file: File, x: number, crumb = -1, reach?: number) => {
    const { police } = start();
    own.crumb = crumb;
    const next = police.follow(file, { x, y: 0 }, own, reach);
    return [next?.x ?? null, own.crumb];
  };
  test("has a piece every two and a half metres, and the last seventy of them", () => {
    const { police, player } = start();
    const who = player();
    police.accuse(who, 1);
    const file = police.fileOf(who);
    const goes = (x: number) => {
      who.hero.x += x;
      police.accuse(who, 1);
      return file.crumbs.length;
    };
    expect([goes(2.4), goes(0.2), goes(2.4), goes(0.2)]).toEqual([1, 2, 2, 3]);
    expect(file.crumbs[1]).toEqual({ x: HERE.x + 2.6, y: HERE.y, n: 1 });
    for (let k = 3; k < 70; k++) expect(goes(3)).toBe(k + 1);
    expect([goes(3), file.crumbs[0]?.n, file.crumbs[69]?.n]).toEqual([70, 1, 70]);
  });
  test("begins at the piece closest to who follows it, the later one when two are as close", () => {
    expect(follow(trail(0, 10, 20, 30), 12)).toEqual([10, 11]);
    expect(follow(trail(0, 10, 20, 30), 15)).toEqual([20, 12]);
    expect(follow(trail(0, 10), -39)).toEqual([0, 10]);
    expect(follow(trail(0, 10), -41)).toEqual([null, -1]);
    expect(follow(trail(), 0)).toEqual([null, -1]);
  });
  test("goes on with the piece they were at, to the next one that is not under their feet", () => {
    expect(follow(trail(0, 10, 20, 30), 29, 11)).toEqual([10, 11]);
    expect(follow(trail(0, 10, 20, 30), 29, 10)).toEqual([0, 10]);
    expect(follow(trail(0, 10, 20, 30), 8.5, 11)).toEqual([20, 12]);
    expect(follow(trail(0, 10, 20, 30), 8.3, 11)).toEqual([10, 11]);
    expect(follow(trail(0, 1, 2, 30), 1, 10)).toEqual([30, 13]);
    expect(follow(trail(0, 10, 20, 30), 12, 10, 13)).toEqual([30, 13]);
  });
  test("ends where they get to its last piece", () => {
    expect(follow(trail(0, 10), 8.5, 11)).toEqual([null, 11]);
    expect(follow(trail(0, 10), 8.3, 11)).toEqual([10, 11]);
  });
});

describe("at whom they shoot", () => {
  /** An officer, or a car of theirs, and players at heat 3 whom they see. The number of who is aimed at, or -1. */
  const aims = (
    all: readonly (readonly [x: number, is?: Partial<Player>, file?: Partial<File>])[],
    { floor = null as number | null, reach = 20, clear = true } = {},
  ) => {
    const own = start();
    const from = own.someone(0);
    vi.spyOn(own.police, "clear").mockReturnValue(clear);
    for (const id of [SHOP, SHOP + 1]) own.shop(id);
    const players = all.map(([x, is, file]) => {
      const who = own.player(x, 0, is);
      Object.assign(own.police.fileOf(who), { heat: WAR, seen: true, ...file });
      return who;
    });
    const at = floor === null ? null : (own.police["floors"].get(floor) ?? null);
    const target = own.police.targetFor(from, at, reach);
    return target ? players.indexOf(target.who as Player) : -1;
  };
  test("the closest one within reach whom they want for shooting and see now", () => {
    expect(aims([[15], [-9], [12]])).toBe(1);
    expect([aims([[19.9]]), aims([[20.1]])]).toEqual([0, -1]);
    expect(aims([[5, {}, { heat: WAR - 1 }], [9]])).toBe(1);
    expect(aims([[5, {}, { seen: false }], [9]])).toBe(1);
    expect(aims([[5]], { clear: false })).toBe(-1);
    // Of two who are as close the last one.
    expect(aims([[9], [-9]])).toBe(1);
  });
  test("nobody who is gone, lies there, or sits in their car", () => {
    for (const is of [{ gone: true }, { helpless: true }] as Partial<Player>[]) {
      expect(aims([[5, is], [9]])).toBe(1);
    }
    const own = start();
    const who = own.player(5);
    Object.assign(own.police.fileOf(who), { heat: WAR, seen: true });
    const from = own.someone(0);
    expect(own.police.targetFor(from, null, 20)?.who === who).toBe(true);
    who.law.cuffs = true;
    expect(own.police.targetFor(from, null, 20)).toBeNull();
  });
  test("in a shop only who is in there too, and from the street nobody in a shop or on a train", () => {
    const inside = (id: number): Partial<Player> => ({ shop: id, away: true });
    expect(aims([[5], [9, inside(SHOP)]], { floor: SHOP })).toBe(1);
    expect(aims([[5, inside(SHOP + 1)]], { floor: SHOP })).toBe(-1);
    expect(aims([[5, inside(SHOP + 1), { bare: 1e9 }]], { floor: SHOP })).toBe(-1);
    expect(aims([[5, inside(SHOP)], [9]])).toBe(1);
    expect(aims([[5, { away: true }], [9]])).toBe(1);
    // What is between two of them in a shop only the shop knows.
    expect(aims([[9, inside(SHOP)]], { floor: SHOP, clear: false })).toBe(0);
    expect(aims([[5, inside(SHOP), { bare: 1e9 }], [9]])).toBe(0);
  });
  test("how far somebody is counts from the car they sit in", () => {
    const own = start();
    const car = own.car("merrow", 30);
    const who = own.player(5, 0, {}, { car });
    Object.assign(own.police.fileOf(who), { heat: WAR, seen: true });
    vi.spyOn(own.police, "clear").mockReturnValue(true);
    const from = own.someone(0);
    expect([29, 31].map((far) => own.police.targetFor(from, null, far) !== null)).toEqual([
      ...[false, true],
    ]);
  });

  test("the more of them aimed at somebody half a second ago, the less each of them hits", () => {
    const own = start();
    const who = own.player(5);
    const file = own.police.fileOf(who);
    Object.assign(file, { heat: WAR, seen: true });
    vi.spyOn(own.police, "clear").mockReturnValue(true);
    const shoots = vi.spyOn(own.town, "shootsAt").mockImplementation(() => {});
    const all = Array.from({ length: 8 }, (_, k) => own.someone(-k));
    for (const w of all) own.police.targetFor(w, null, 20);
    expect(file.guns.size).toBe(8);
    const from = { x: HERE.x, y: HERE.y, h: 0 };
    const floor = own.shop(SHOP);
    const gun = { arm: "pistol" };
    own.police.fires(from, who, 0.6, "police", { floor, gun } as never);
    const { aims: much, guns } = FORCES.normal;
    expect(shoots).toHaveBeenCalledTimes(1);
    const [given, at, chance, how, shot] = shoots.mock.calls[0] ?? [];
    expect([given === from, at === who, how]).toEqual([true, true, "police"]);
    expect(chance).toBeCloseTo(much * 0.6 * Math.sqrt(guns / 8), 9);
    expect([shot?.floor === floor, shot?.into, shot?.gun === gun]).toEqual([true, null, true]);
    own.town.now += 0.45;
    own.police.targetFor(all[0] as Walker, null, 20);
    expect(file.guns.size).toBe(8);
    own.town.now += 0.1;
    own.police.targetFor(all[1] as Walker, null, 20);
    expect(file.guns.size).toBe(2);
    own.police.fires(from, who, 1, "fbi");
    expect(shoots.mock.calls[1]?.[2]).toBeCloseTo(much, 9);
  });
  test("a shot from the street goes through the window of who shoots out of it", () => {
    const own = start();
    const who = own.player(5, 0, { shop: SHOP, away: true });
    const floor = own.shop(SHOP);
    const shoots = vi.spyOn(own.town, "shootsAt").mockImplementation(() => {});
    const from = { x: HERE.x, y: HERE.y, h: 0 };
    own.police.bares(who);
    own.police.fires(from, who, 1, "police");
    expect(shoots.mock.calls[0]?.[4]?.into === floor).toBe(true);
    own.police.fires(from, who, 1, "police", { floor });
    expect(shoots.mock.calls[1]?.[4]?.into).toBeNull();
    own.police.strength = "off";
    own.police.fires(from, who, 1, "police");
    expect(shoots.mock.calls[2]?.[2]).toBe(0);
  });
});

describe("who drives into somebody", () => {
  const chased = (heat = WAR) => {
    const own = start();
    const who = own.player();
    own.police.accuse(who, heat);
    const file = own.police.fileOf(who);
    const units = [own.patrol(-10), own.patrol(-20)] as const;
    for (const u of units) u.chase(file);
    return { ...own, who, file, units };
  };
  test("only from heat 3 on, and not again for six seconds after they did", () => {
    const calm = chased(WAR - 1);
    expect(calm.police.rams(calm.file, calm.units[0])).toBe(false);
    const { police, file, units, town } = chased();
    expect(police.rams(file, units[0])).toBe(true);
    police.rammed(file);
    expect([file.ram, file.rammer]).toEqual([town.now + FORCES.normal.rams, null]);
    town.now += FORCES.normal.rams - 0.01;
    expect(police.rams(file, units[0])).toBe(false);
    town.now += 0.02;
    expect(police.rams(file, units[0])).toBe(true);
    police.strength = "off";
    police.rammed(file);
    expect(file.ram).toBe(town.now);
  });
  test("one at a time: another one only when that one is gone, after somebody else, or four metres further", () => {
    const turns = (does: (own: ReturnType<typeof chased>) => void) => {
      const own = chased();
      const [first, second] = own.units;
      expect(own.police.rams(own.file, first)).toBe(true);
      expect(own.police.rams(own.file, first)).toBe(true);
      does(own);
      const takes = own.police.rams(own.file, second);
      expect(own.file.rammer === (takes ? second : first)).toBe(true);
      return takes;
    };
    expect(turns(() => {})).toBe(false);
    expect(turns(({ units }) => void Object.assign(units[0], { gone: true }))).toBe(true);
    expect(turns(({ units }) => void Object.assign(units[0], { car: null }))).toBe(true);
    expect(turns(({ units }) => void Object.assign(units[0], { file: null }))).toBe(true);
    const at = (x: number) => (own: ReturnType<typeof chased>) =>
      void Object.assign(own.units[0].car as object, { x: HERE.x + x });
    expect([turns(at(-23.9)), turns(at(-24.1))]).toEqual([false, true]);
  });
  test("a riot truck waits for nobody", () => {
    const own = chased(ALL_OUT);
    const truck = own.patrol(-30, 0, 0, "patrol-riot");
    own.police.rams(own.file, own.units[0]);
    own.police.rammed(own.file);
    expect(own.police.rams(own.file, truck)).toBe(true);
    expect(own.file.rammer).toBeNull();
  });
});
