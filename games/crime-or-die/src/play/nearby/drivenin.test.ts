/** A shop that somebody drove into is a part of the street: which one that is, what still stands of it, and what is in there. */
import { afterEach, describe, expect, test, vi } from "vitest";
import type { House } from "../../map/finder";
import { hashText } from "../../map/num";
import { shopId } from "../../shops/company";
import { densOf } from "../../shops/den";
import { levelsOf, roomOf } from "../../shops/floors";
import { frontKey, type Piece, piecesOf } from "../../shops/pieces";
import type { Mall, Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import { CLOSE, STILL, STRIP } from "./close";
import { hollow } from "./drivenin";
import { askew, begin, city, codeOf, isSolid, onHouse, square } from "./teststands";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
afterEach(() => vi.restoreAllMocks());

const numberOf = (u: Unit) => shopId(hashText(u.key));
const idOf = (h: House) => `${h.island}:${h.index}`;
/** Two shops beside each other in a building that stands askew, a mall with more floors, and a shop on the side of its building. */
const [SHOP, OTHER, MALL, SIDE] = (() => {
  const { stands, flow } = begin();
  let pair: Unit[] = [];
  let mall: Unit | undefined;
  let side: Unit | undefined;
  for (const h of askew(flow)) {
    const own = stands.unitsOf(h);
    const shops = own.filter((u) => !u.mall);
    if (pair.length === 0 && shops.length > 1 && shops.length === own.length) pair = shops;
    mall ??= own.find((u) => u.mall && !u.mall.den && levelsOf(u.mall).length > 1);
    side ??= shops.find((u) => u.face === "side");
    if (pair.length > 0 && mall && side) break;
  }
  return [pair[0], pair[1], mall, side] as [Unit, Unit, Unit, Unit];
})();
const DEN = densOf(city)[0] as Unit;
const FLOORS = levelsOf(MALL.mall as Mall);
const middle = (u: Unit) => onMapOf(u, u.wide / 2, u.deep / 2);
const opened = (...units: Unit[]) => {
  const all = begin();
  for (const u of units) all.stands.take(frontKey(u), u.x, u.y);
  all.asks.mockClear();
  return all;
};

describe("which shop is open to the street", () => {
  test("one with its front gone, until that is whole again", () => {
    const { stands } = begin();
    expect(stands.isOpen(SHOP)).toBe(false);
    stands.take(frontKey(SHOP), SHOP.x, SHOP.y);
    expect([stands.isOpen(SHOP), stands.isOpen(OTHER)]).toEqual([true, false]);
    stands.bringBack(frontKey(SHOP), SHOP.x, SHOP.y);
    expect(stands.isOpen(SHOP)).toBe(false);
  });

  test("a building is scorched when it burned in there, and not when the one next door did", () => {
    const { stands } = begin();
    const [home, mall] = [SHOP.house, MALL.house];
    stands.take(`char:${idOf(home)}9:1_1`, 0, 0);
    stands.take(`ash:${idOf(home)}:1_1`, 0, 0);
    expect(stands.isScorched(home)).toBe(false);
    stands.take(`char:${idOf(home)}:1_1`, 0, 0);
    expect([stands.isScorched(home), stands.isScorched(mall)]).toEqual([true, false]);
    stands.take(`char:mall:${idOf(mall)}:2:1_1`, 0, 0);
    expect(stands.isScorched(mall)).toBe(true);
  });

  test("by its number: a shop, a floor above another one, and a safehouse from anywhere", () => {
    const { stands, asks } = begin();
    const [x, y] = middle(SHOP);
    expect(stands.unitOf(numberOf(SHOP), x, y)?.key).toBe(SHOP.key);
    expect(stands.unitOf(numberOf(OTHER), x, y, 30)?.key).toBe(OTHER.key);
    expect(asks.mock.calls).toEqual([square(x, y, 2), square(x, y, 30)]);
    for (const u of FLOORS) {
      const [mx, my] = middle(MALL);
      expect(stands.unitOf(numberOf(u), mx, my)?.key).toBe(u.key);
    }
    expect(stands.unitOf(numberOf(DEN), x, y)?.key).toBe(DEN.key);
    expect(stands.unitOf(1, x, y)).toBeNull();
  });

  test("a safehouse is one, and a shop is none", () => {
    const { stands } = begin();
    expect(densOf(city).every((u) => stands.isDen(numberOf(u)))).toBe(true);
    expect([SHOP, OTHER, ...FLOORS].some((u) => stands.isDen(numberOf(u)))).toBe(false);
  });

  test("whether the one with this number is open, close to a spot", () => {
    const [x, y] = middle(SHOP);
    const whole = begin();
    expect(whole.stands.isOpenAt(numberOf(SHOP), x, y, 3)).toBe(false);
    // It is asked for every shot, so nobody looks for a house when nothing is open anywhere.
    expect(whole.asks).not.toHaveBeenCalled();
    const { stands, asks } = opened(SHOP);
    expect(stands.isOpenAt(numberOf(SHOP), x, y, 3)).toBe(true);
    expect(stands.isOpenAt(numberOf(OTHER), x, y, 30)).toBe(false);
    expect(stands.isOpenAt(1, x, y, 3)).toBe(false);
    expect(asks.mock.calls).toEqual([square(x, y, 3), square(x, y, 30), square(x, y, 3)]);
  });
});

describe("which shop a spot is in, or close to", () => {
  /** Spots round a shop, and how far each is from it. */
  const round: [a: number, b: number, off: number][] = [
    [SHOP.wide / 2, SHOP.deep / 2, 0],
    [0.01, 0.01, 0],
    [SHOP.wide / 2, -2, 2],
    [SHOP.wide / 2, SHOP.deep + 2, 2],
    [-2, SHOP.deep / 2, 2],
    [SHOP.wide + 2, SHOP.deep / 2, 2],
    [-3, -4, 5],
    [SHOP.wide + 3, SHOP.deep + 4, 5],
  ];
  test.each(round)("the open one at %f, %f: %f metres from it", (a, b, off) => {
    const { stands, asks } = opened(SHOP);
    const [x, y] = onMapOf(SHOP, a, b);
    expect(stands.openAt(x, y)?.key).toBe(off === 0 ? SHOP.key : undefined);
    expect(stands.openAt(x, y, off + 0.01)?.key).toBe(SHOP.key);
    expect(asks.mock.calls).toEqual([square(x, y, 1), square(x, y, 1 + off + 0.01)]);
    if (off > 0) expect(stands.openAt(x, y, off - 0.01)).toBeNull();
    const near = (reach: number) => stands.unitsNear(x, y, reach).map((u) => u.key);
    expect(near(off + 0.01)).toContain(SHOP.key);
    if (off > 0) expect(near(off - 0.01)).not.toContain(SHOP.key);
    expect(asks).toHaveBeenLastCalledWith(
      ...(square(x, y, off > 0 ? off - 0.01 : 0.01) as [number, number, number, number]),
    );
  });

  test("of two the closest one, and never one that is shut", () => {
    const both = opened(SHOP, OTHER).stands;
    const one = opened(SHOP).stands;
    for (const u of [SHOP, OTHER]) {
      const [x, y] = middle(u);
      expect(both.openAt(x, y, 20)?.key).toBe(u.key);
      expect(one.openAt(x, y, 20)?.key).toBe(SHOP.key);
      // Shut too: whoever asks this wants to know what is there.
      const near = one.unitsNear(x, y, 20).map((o) => o.key);
      expect(near).toEqual(expect.arrayContaining([SHOP.key, OTHER.key]));
    }
  });

  test("nobody looks for a house when nothing is open", () => {
    const { stands, asks } = begin();
    const [x, y] = middle(SHOP);
    expect(stands.openAt(x, y, 20)).toBeNull();
    expect(stands.openNear(x, y, 20)).toEqual([]);
    expect(asks).not.toHaveBeenCalled();
  });
});

test("a building where nothing is open is not asked for its shops", () => {
  const { stands } = opened(SHOP);
  const asked = vi.spyOn(stands, "unitsOf");
  const [x, y] = middle(SHOP);
  stands.openAt(x, y, 60);
  stands.openNear(x, y, 60);
  stands.panelsNear(x, y);
  expect(asked.mock.calls.map(([h]) => idOf(h))).toEqual([1, 2, 3].map(() => idOf(SHOP.house)));
});

test("how far anybody looks, and how thin a strip of a building goes along with a wall", () => {
  expect([CLOSE, STRIP]).toEqual([34, 1.3]);
});

describe("what is in there", () => {
  test("a room is furnished once, and of too many the oldest are forgotten", () => {
    const { stands, flow } = begin();
    const first = stands.roomIn(SHOP);
    expect(first.room.things).toEqual(roomOf(SHOP).things);
    expect(first.pieces.map((p) => p.key)).toEqual(piecesOf(SHOP, roomOf(SHOP)).map((p) => p.key));
    expect(stands.roomIn(SHOP)).toBe(first);
    const others: Unit[] = [];
    for (const h of flow.finder.everyHouse()) {
      others.push(...stands.unitsOf(h).filter((u) => !u.mall && u.key !== SHOP.key));
      if (others.length >= 48) break;
    }
    const rooms = others.slice(0, 47).map((u) => stands.roomIn(u));
    // 48 in all, and every one is still there.
    expect(stands.roomIn(SHOP)).toBe(first);
    // One more, and the first half goes: this shop, and 23 of the others.
    stands.roomIn(others[47] as Unit);
    expect(stands.roomIn(others[23] as Unit)).toBe(rooms[23]);
    expect(stands.roomIn(others[46] as Unit)).toBe(rooms[46]);
    expect(stands.roomIn(SHOP)).not.toBe(first);
    expect(stands.roomIn(others[22] as Unit)).not.toBe(rooms[22]);
  });

  test("who shows it from afar gets every open shop, with what is broken there", () => {
    const { stands, asks } = opened(SHOP);
    const [x, y] = middle(SHOP);
    const broken = () =>
      stands.openNear(x, y, 21).map((o) => [o.unit.key, o.broken.map((p) => p.key)]);
    expect(broken()).toEqual([[SHOP.key, []]]);
    expect(asks.mock.calls).toEqual([square(x, y, 21)]);
    const [one, two] = stands.roomIn(SHOP).pieces as [Piece, Piece];
    stands.take(one.key, x, y);
    expect(broken()).toEqual([[SHOP.key, [one.key]]]);
    // The same list for as long as nothing else breaks: it is asked in every picture.
    const list = stands.openNear(x, y, 21)[0]?.broken;
    expect(stands.openNear(x, y, 21)[0]?.broken).toBe(list);
    stands.take(two.key, x, y);
    expect(broken()).toEqual([[SHOP.key, [one.key, two.key]]]);
  });
});

describe("what still stands of it", () => {
  test("its floor is free, and the rest of the building is as solid as before", () => {
    const { stands } = opened(SHOP);
    const { house } = SHOP;
    const walls = stands.wallsOf(house);
    const before = begin().stands.wallsOf(house);
    const pieces = stands.roomIn(SHOP).pieces.filter((p) => p.wall);
    expect(walls.filter((w) => w.piece)).toHaveLength(pieces.length);
    let [free, solid] = [0, 0];
    for (let a = -house.width / 2 - 1; a < house.width / 2 + 1; a += 0.61) {
      for (let b = -house.depth / 2 - 1; b < house.depth / 2 + 1; b += 0.61) {
        const spot = onHouse(house, a, b);
        const [dx, dy] = [spot[0] - SHOP.x, spot[1] - SHOP.y];
        const [sa, sb] = [dx * SHOP.ux + dy * SHOP.uy, dy * SHOP.ux - dx * SHOP.uy];
        const inShop = sa > 0 && sa < SHOP.wide && sb > 0 && sb < SHOP.deep;
        // Right beside the shop a strip goes along with it: that is its wall.
        const beside =
          sa > -STRIP && sa < SHOP.wide + STRIP && sb > -STRIP && sb < SHOP.deep + STRIP;
        if (!inShop && beside) continue;
        const inWall = pieces.some((p) => sa > p.a0 && sa < p.a1 && sb > p.b0 && sb < p.b1);
        const want = inShop ? inWall : isSolid(before, spot);
        expect(isSolid(walls, spot), `${a}, ${b}`).toBe(want);
        if (want) solid++;
        else free++;
      }
    }
    expect(free).toBeGreaterThan(50);
    expect(solid).toBeGreaterThan(50);
  });

  test("a piece of its wall that breaks is no wall any more, and then it is whole again", () => {
    const { stands } = opened(SHOP);
    const first = stands.wallsOf(SHOP.house);
    const wall = stands.roomIn(SHOP).pieces.find((p) => p.wall) as Piece;
    const at = onMapOf(SHOP, (wall.a0 + wall.a1) / 2, (wall.b0 + wall.b1) / 2);
    expect(isSolid(first, at)).toBe(true);
    stands.take(wall.key, ...at);
    expect(stands.wallsOf(SHOP.house)).toHaveLength(first.length - 1);
    expect(isSolid(stands.wallsOf(SHOP.house), at)).toBe(false);
    stands.bringBack(wall.key, ...at);
    expect(stands.wallsOf(SHOP.house)).toEqual(first);
  });

  /** All of it to the millimetre, as it was before this was cut out of `nearby.ts`. */
  test.each([
    ["a shop", [SHOP], [36, 265061711], [50, 2027422188]],
    ["both shops", [SHOP, OTHER], [81, 958899589], [134, 267508958]],
    ["a mall", [MALL], [93, 1297604027], [123, 1364388458]],
    ["a shop on the side", [SIDE], [31, 2009146853], [42, 2952221522]],
  ])("%s, to the millimetre", (_, units, walls, panels) => {
    const { stands } = opened(...units);
    const [u] = units as [Unit];
    const inThere = stands.panelsNear(...middle(u)).filter((p) => p.piece);
    const now = [stands.wallsOf(u.house), inThere].map(codeOf).map((o) => [o.count, o.code]);
    expect(now).toEqual([walls, panels]);
  });

  test("a strip that is just as wide as a wall goes along with it, and a bit wider it stays", () => {
    const { stands } = begin();
    const { house } = SHOP;
    // No shop is open, so nothing else is taken out of this box in the middle of the building.
    vi.spyOn(stands, "unitsOf").mockReturnValue([]);
    const left = (wide: number) =>
      hollow(stands, house, [{ x: house.x, y: house.y, dir: 0, long: 5, wide, ...STILL }]).length;
    expect([left(STRIP), left(STRIP + 0.01)]).toEqual([0, 1]);
  });

  test("what is in the way comes out of the room that the stands keep", () => {
    const { stands } = opened(SHOP);
    const { room, pieces } = stands.roomIn(SHOP);
    const one = pieces[3] as Piece;
    vi.spyOn(stands, "roomIn").mockReturnValue({ room, pieces: [one] });
    const seen = stands.panelsNear(...middle(SHOP)).filter((p) => p.piece);
    expect(seen.map((p) => p.key)).toEqual([one.key]);
  });

  test("what stands in there is in the way like a fence, as far as anybody looks", () => {
    const { stands, asks } = opened(SHOP);
    const { pieces } = stands.roomIn(SHOP);
    const [gone, ...left] = pieces as [Piece, ...Piece[]];
    stands.take(gone.key, SHOP.x, SHOP.y);
    const [mx, my] = middle(SHOP);
    let some = 0;
    for (const [dx, dy] of [
      [0, 0],
      [CLOSE, 0],
      [-CLOSE, 0],
      [0, CLOSE],
      [0, -CLOSE],
    ] as const) {
      const [x, y] = [mx + dx, my + dy];
      const fits = ({ a0, a1, b0, b1 }: Piece) => {
        const [px, py] = onMapOf(SHOP, (a0 + a1) / 2, (b0 + b1) / 2);
        return Math.abs(px - x) <= CLOSE && Math.abs(py - y) <= CLOSE;
      };
      asks.mockClear();
      const seen = stands.panelsNear(x, y).filter((p) => p.piece);
      const want = left.filter(fits);
      expect(seen.map((p) => p.key)).toEqual(want.map((p) => p.key));
      expect(seen.map((p) => p.kind)).toEqual(want.map((p) => p.kind));
      // The fences look for houses too.
      expect(asks.mock.calls).toContainEqual(square(x, y, CLOSE));
      if (want.length > 0 && want.length < left.length) some++;
      // Chairs round a table leave a bit of their edge free.
      for (const [k, p] of want.entries()) {
        const { long, wide } = seen[k] as { long: number; wide: number };
        const [w, d] = [p.a1 - p.a0 - 2 * p.less, p.b1 - p.b0 - 2 * p.less];
        expect(long).toBeCloseTo(Math.max(w, d), 6);
        expect(wide).toBeCloseTo(Math.min(w, d), 6);
      }
    }
    expect(some).toBe(4);
    const shut = begin();
    expect(shut.stands.panelsNear(mx, my).some((p) => p.piece)).toBe(false);
    expect(shut.asks.mock.calls).not.toContainEqual(square(mx, my, CLOSE));
  });
});
