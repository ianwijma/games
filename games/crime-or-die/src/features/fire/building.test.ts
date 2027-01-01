/** Fire that creeps over the floor through a whole building, until nothing is left or the fire brigade comes (feedback 203, 221 to 224). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { HANDS_OFF, STEP } from "../../drive/car";
import { parkedIn } from "../../drive/parked";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { HOSPITAL } from "../../people/health";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import type { Town } from "../../play/town";
import { World } from "../../play/world";
import { shopId } from "../../shops/company";
import { levelsOf, towerOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import { ashKey, frontKey, type Piece } from "../../shops/pieces";
import { around } from "../../shops/sides";
import type { Rect } from "../../shops/spots";
import { type Square, squaresOf } from "../../shops/squares";
import type { Unit } from "../../shops/unit";
import { onMapOf, unitsOf } from "../../shops/units";
import { Flow } from "../../traffic/flow";
import { Rides } from "../../traffic/rides";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);
const [SHOP] = freeShops(city, 1) as [Unit];

function begin(x: number, y: number) {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = { x0: x - 60, y0: y - 45, x1: x + 60, y1: y + 45 };
  flow.advance(100, look);
  const me = new World(flow, x, y, parkedIn);
  me.town.police.strength = "off";
  // Not on the closest pavement, where everybody comes in.
  Object.assign(me.hero, { x, y });
  let now = 100;
  const run = (seconds: number, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look);
      me.step({ ...HANDS_OFF, run: false });
      each?.();
    }
  };
  return { me, town: me.town, run };
}
let all: ReturnType<typeof begin>;
let shop: Inside;
beforeEach(() => {
  const at = outside(SHOP, 4);
  all = begin(at.x, at.y);
  all.run(0.4);
  shop = all.me.shops.get(SHOP.key) as Inside;
  shop.people.length = 0;
});
const wood = (p: Piece) => p.kind.name === "boards";
const mid = (r: Rect) => ({ a: (r.a0 + r.a1) / 2, b: (r.b0 + r.b1) / 2 });
const spotOf = (u: Unit, r: Rect) => onMapOf(u, mid(r).a, mid(r).b);
const idOf = (u: Unit) => shopId(hashText(u.key));
/** Sets the middle of the shop on fire. */
function lights() {
  const first = shop.pieces.filter(wood)[Math.floor(shop.pieces.filter(wood).length / 2)] as Piece;
  const [x, y] = spotOf(SHOP, first);
  all.town.systems.fire.spread.light(x, y, 0, shop.id, 0.5, 1, all.me);
  expect(all.town.systems.fire.spread.all.length).toBeGreaterThan(0);
}
/** The same clock, without a step of the whole town for a few minutes. Gives back how long it burned. */
function burns(town: Town, most: number): number {
  let t = 0;
  while (t < most && town.systems.fire.spread.all.length > 0) {
    town.now += STEP;
    town.systems.fire.spread.step(STEP);
    t += STEP;
  }
  return t;
}
const squares = (town: Town, u: Unit) => squaresOf(u, town.stands.roomIn(u).room);
const black = (town: Town, list: readonly Square[]) =>
  list.filter((s) => town.stands.taken.has(s.key)).length / Math.max(1, list.length);
/** The first building of a kind, and a fire in the middle of its ground floor. */
function buildings(fits: (tower: NonNullable<ReturnType<typeof towerOf>>) => boolean) {
  for (const h of all.me.flow.finder.everyHouse()) {
    const tower = towerOf(city, h);
    if (tower && fits(tower)) return levelsOf(tower);
  }
  throw new Error("No such building");
}
function burnsAt(town: Town, u: Unit, r: Rect) {
  const [x, y] = spotOf(u, r);
  town.systems.fire.spread.catches(x, y, 0, idOf(u), 9, all.me);
  expect(town.systems.fire.spread.all).toHaveLength(1);
}

describe("fire in a shop", () => {
  test("it goes on slowly, and in the end the shop is a ruin that is open to the street", () => {
    lights();
    const many = shop.pieces.filter(wood).length;
    all.run(6);
    expect(shop.broken.length).toBeLessThan(many * 0.4);
    const long = 6 + burns(all.town, 400);
    // Slowly: a player has time to look at it, and to get out.
    expect(long).toBeGreaterThan(30);
    expect(long).toBeLessThan(300);
    expect(shop.pieces.filter(wood).length).toBeLessThan(many * 0.3);
    expect(all.town.stands.taken.has(frontKey(SHOP))).toBe(true);
    expect(shop.pieces.some((p) => p.pane && p.outer)).toBe(false);
    const burnt = shop.broken.filter((p) => !p.wall);
    expect(burnt.length).toBeGreaterThan(3);
    expect(burnt.every((p) => all.town.stands.taken.has(ashKey(p.key)))).toBe(true);
  });

  test("the floor itself burns, and stays black", () => {
    expect(shop.scorched).toHaveLength(0);
    lights();
    const few = shop.scorched.length;
    expect(few).toBeGreaterThan(0);
    expect(few).toBeLessThan(6);
    burns(all.town, 400);
    expect(black(all.town, squares(all.town, SHOP))).toBeGreaterThan(0.75);
    expect(shop.scorched.length).toBeGreaterThan(few * 3);
  });

  test("a bottle that breaks against a wall lights the floor beside it too", () => {
    const { town } = all;
    let tried = 0;
    for (const p of shop.pieces.filter((o) => o.wall && !o.pane)) {
      const { a, b } = mid(p);
      const beside = squares(town, SHOP).filter(
        (s) => Math.hypot(mid(s).a - a, mid(s).b - b) < 1.6 && !town.stands.taken.has(s.key),
      );
      if (beside.length === 0) continue;
      const [x, y] = spotOf(SHOP, p);
      const { length } = town.systems.fire.spread.all;
      town.systems.fire.spread.catches(x, y, 0, shop.id, 4.5, all.me);
      expect(town.systems.fire.spread.all.length, p.key).toBe(length + 1);
      tried++;
    }
    expect(tried).toBeGreaterThan(5);
  });

  test("a wall that burns shows on the street: outside of the building, and it looks away from it", () => {
    const { town } = all;
    lights();
    all.run(30);
    const { walls } = town.systems.fire.spread;
    expect(walls.length).toBeGreaterThan(1);
    for (const w of walls) {
      const out = w.out ?? 0;
      const step = (far: number) => [w.x + Math.cos(out) * far, w.y + Math.sin(out) * far] as const;
      expect(around(city).built(w.x, w.y)).toBe(false);
      expect(around(city).built(...step(1))).toBe(false);
      expect(around(city).built(...step(-2.6))).toBe(true);
    }
    // One of a low building comes over its roof as well.
    const { height } = SHOP.house;
    const roofs = walls.filter((w) => w.behind === "roof");
    if (height < 9) expect(roofs.length).toBe(walls.length / 2);
    expect(roofs.every((w) => w.h > 0 && w.h <= height + 0.01)).toBe(true);
    burns(town, 400);
    expect(town.systems.fire.spread.walls).toEqual([]);
  });

  test("it pays who lit it, but one fire never pays for a whole day", () => {
    const { score } = all.me;
    lights();
    all.run(24);
    expect(all.me.score).toBeGreaterThan(score);
    let paid = 0;
    const { town, me } = all;
    vi.spyOn(town, "tearDown").mockImplementation((key, x, y, _vx, _vy, _made, by) => {
      town.stands.take(key, x, y);
      if (by) paid++;
    });
    const [ground] = buildings((t) => !t.hotel && !t.bank && !t.civic && !t.warehouse && !t.den);
    if (!ground) throw new Error("No mall");
    town.systems.fire.spread.quench(() => true);
    burnsAt(town, ground, squares(town, ground)[400] as Square);
    burns(town, 400);
    expect(paid).toBeGreaterThan(30);
    expect(paid).toBeLessThanOrEqual(40);
    expect(me.town.systems.fire.spread.all.length).toBeGreaterThan(0);
  });

  test("a bottle through the window of a closed shop sets it on fire", () => {
    const pane = shop.pieces.find((p) => p.pane && p.outer && p.b0 < 0.1) as Piece;
    const [x, y] = onMapOf(SHOP, mid(pane).a, -0.2);
    all.town.systems.glass.throughWindow(x, y, 0, all.me);
    expect(all.town.stands.taken.has(pane.key)).toBe(true);
    expect(all.town.systems.fire.spread.all.length).toBeGreaterThan(0);
    expect(all.town.stands.isOpen(SHOP)).toBe(false);
  });

  test("a car that burns in there takes the shop along", () => {
    const { town, me } = all;
    const at = outside(SHOP, 7);
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, at.x, at.y, at.dir);
    car.driven = false;
    me.hero.car = car;
    Object.assign(car, { vx: Math.cos(at.dir) * 17, vy: Math.sin(at.dir) * 17 });
    all.run(0.9);
    Object.assign(car, { vx: 0, vy: 0, damage: 90 });
    me.hero.car = null;
    const far = outside(SHOP, 6);
    Object.assign(me.hero, { x: far.x, y: far.y });
    all.run(5);
    expect(town.systems.fire.spread.all.length).toBeGreaterThan(0);
  });

  test("whoever stands in it burns, and on the street not as long as the shop is closed", () => {
    lights();
    const { me, town } = all;
    const [f] = town.systems.fire.spread.all;
    if (!f) throw new Error("Nothing burns");
    const { x, y } = f;
    expect(town.systems.shells.holds(x, y, 0, shop.id)).toBe(true);
    expect(town.systems.shells.holds(x, y, 0, 0)).toBe(false);
    town.stands.take(frontKey(SHOP), x, y);
    me.town.guests[0]?.near.look(x, y);
    expect(town.systems.shells.holds(x, y, 0, 0)).toBe(true);
  });

  test("water puts it out, and what still stands stays", () => {
    lights();
    const { town } = all;
    const [f] = town.systems.fire.spread.all;
    if (!f) throw new Error("Nothing burns");
    town.systems.fire.spread.quench(() => true);
    expect(town.systems.fire.spread.all).toHaveLength(0);
    expect(town.systems.fire.spread.burnsIn(SHOP.house)).toBe(false);
    all.run(20);
    expect(town.systems.fire.spread.all).toHaveLength(0);
    for (const p of f.at.holds.filter((o) => !o.wall)) {
      expect(town.stands.taken.has(p.key)).toBe(false);
    }
  });
});

describe("fire in a whole building", () => {
  test("in a mall it goes from shop to shop, and wears down the walls between them", () => {
    const { town } = all;
    const [ground] = buildings((t) => !t.hotel && !t.bank && !t.civic && !t.warehouse && !t.den);
    if (!ground) throw new Error("No mall");
    const { room, pieces } = town.stands.roomIn(ground);
    const stalls = room.halls?.stalls ?? [];
    const [stall] = stalls;
    if (!stall) throw new Error("A mall without shops");
    burnsAt(town, ground, stall.rect);
    const within = ({ rect: r }: { rect: Rect }) =>
      squares(town, ground).filter((s) => {
        const { a, b } = mid(s);
        return a > r.a0 && a < r.a1 && b > r.b0 && b < r.b1;
      });
    burns(town, 20);
    const inner = pieces.filter((p) => p.wall && !p.outer && !p.pane);
    const gone = (list: Piece[]) => list.filter((p) => town.stands.taken.has(p.key)).length;
    // A wall holds it for a while.
    expect(gone(inner)).toBeLessThan(4);
    const long = burns(town, 600);
    expect(long).toBeGreaterThan(300);
    expect(black(town, within(stall))).toBeGreaterThan(0.8);
    expect(stalls.filter((s) => black(town, within(s)) > 0.5).length).toBeGreaterThan(2);
    expect(gone(inner) / inner.length).toBeGreaterThan(0.1);
  });

  test("up the stairs, never down, and nobody falls out of the second floor", () => {
    const { town } = all;
    const floors = buildings((t) => t.civic?.site.what === "hospital" && t.levels > 1);
    const [ground, above] = floors as [Unit, Unit];
    const lifts = town.stands.roomIn(ground).room.halls?.lifts ?? [];
    const up = lifts.find((l) => l.to === 1);
    const down = town.stands.roomIn(above).room.halls?.lifts.find((l) => l.to === 0);
    if (!up || !down) throw new Error("No stairs");
    const foot = { a0: up.a, a1: up.a, b0: up.b, b1: up.b };
    burnsAt(town, ground, foot);
    burns(town, 5);
    expect(black(town, squares(town, above))).toBe(0);
    burns(town, 120);
    expect(black(town, squares(town, above))).toBeGreaterThan(0.01);
    const { pieces } = town.stands.roomIn(above);
    burns(town, 400);
    const outside_ = pieces.filter((p) => p.outer && !p.pane);
    expect(outside_.some((p) => town.stands.taken.has(p.key))).toBe(false);
    // Another town, where it begins upstairs.
    const at = outside(SHOP, 4);
    all = begin(at.x, at.y);
    burnsAt(all.town, above, { a0: down.a, a1: down.a, b0: down.b, b1: down.b });
    burns(all.town, 400);
    expect(black(all.town, squares(all.town, above))).toBeGreaterThan(0.1);
    expect(black(all.town, squares(all.town, ground))).toBe(0);
  });

  test("never more burns at once than a phone can draw, in one building and in the city", () => {
    const { town } = all;
    let most = 0;
    for (const [n, u] of [...all.me.malls.slice(0, 2), ...all.me.hospitals.slice(0, 1)].entries()) {
      const [x, y] = spotOf(u, squares(town, u)[300] as Square);
      town.systems.fire.spread.light(x, y, 0, idOf(u), 30, 0.5, null);
      const own = town.systems.fire.spread.all.filter((f) => f.in.house === u.house).length;
      expect(own, `${n}`).toBeGreaterThan(15);
      expect(own, `${n}`).toBeLessThanOrEqual(60);
    }
    for (let k = 0; k < 90 / STEP; k++) {
      town.now += STEP;
      town.systems.fire.spread.step(STEP);
      most = Math.max(most, town.systems.fire.spread.all.length);
    }
    expect(most).toBeLessThanOrEqual(100);
  });

  test("the vault of a bank stands, whatever burns round it", () => {
    const { town } = all;
    const [bank] = buildings((t) => Boolean(t.bank));
    if (!bank) throw new Error("No bank");
    const { room, pieces } = town.stands.roomIn(bank);
    const steel = pieces.filter((p) => p.steel);
    expect(steel.length).toBeGreaterThan(4);
    burnsAt(town, bank, { a0: room.door, a1: room.door, b0: 2, b1: 2 });
    burns(town, 500);
    expect(black(town, squares(town, bank))).toBeGreaterThan(0.3);
    expect(steel.some((p) => town.stands.taken.has(p.key))).toBe(false);
  });

  test("it goes through the wall to the shop next door", () => {
    const { town } = all;
    let pair: [Unit, Unit] | null = null;
    for (const h of all.me.flow.finder.everyHouse()) {
      const own = unitsOf(city, h).filter((u) => u.face === "front");
      const [p, q] = own;
      if (!p || !q || towerOf(city, h)) continue;
      const [x, y] = onMapOf(p, p.wide, 0);
      if (Math.hypot(x - q.x, y - q.y) < 0.6 && p.deep > 6 && q.deep > 6) {
        pair = [p, q];
        break;
      }
    }
    if (!pair) throw new Error("No two shops side by side");
    const [p, q] = pair;
    burnsAt(town, p, { a0: p.wide / 2, a1: p.wide / 2, b0: p.deep / 2, b1: p.deep / 2 });
    burns(town, 300);
    expect(black(town, squares(town, p))).toBeGreaterThan(0.6);
    expect(black(town, squares(town, q))).toBeGreaterThan(0.6);
  });

  test("when everybody left it goes out by itself", () => {
    const { town, me } = all;
    const [ground] = buildings((t) => t.civic?.site.what === "hospital");
    if (!ground) throw new Error("No hospital");
    burnsAt(town, ground, squares(town, ground)[200] as Square);
    Object.assign(me.hero, { x: ground.x + 900, y: ground.y });
    const now = me.flow.now;
    let t = 0;
    while (town.systems.fire.spread.all.length > 0 && t < 400) {
      t += STEP;
      Object.assign(me.flow, { now: now + t });
      town.now += STEP;
      town.systems.fire.spread.step(STEP);
    }
    expect(t).toBeGreaterThan(120);
    expect(t).toBeLessThan(260);
    expect(black(town, squares(town, ground))).toBeLessThan(0.6);
  });

  test("nobody is brought to a hospital that burned", () => {
    const { town, me } = all;
    const wakes = () => {
      me.hurt(500);
      all.run(HOSPITAL + 0.2);
      return me.inBed?.shop.unit.house;
    };
    const first = wakes();
    if (!first) throw new Error("They woke up on the street");
    expect(town.stands.isScorched(first)).toBe(false);
    const ground = me.hospitals.find((u) => u.house === first) as Unit;
    town.stands.take((squares(town, ground)[0] as Square).key, first.x, first.y);
    expect(town.stands.isScorched(first)).toBe(true);
    me.inBed = null;
    const second = wakes();
    expect(second).not.toBe(first);
  });
});
