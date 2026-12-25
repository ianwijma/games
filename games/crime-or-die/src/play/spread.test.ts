/** Fire that goes from shelf to shelf until a shop is gone (feedback 203). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { parkedIn } from "../draw/props";
import { Rides } from "../draw/rides";
import { HANDS_OFF, STEP } from "../drive/car";
import { vehicleOf } from "../drive/vehicles";
import { type City, defaults, hashText, makeCity } from "../map/index";
import type { Inside } from "../shops/inside";
import { ashKey, frontKey, type Piece } from "../shops/pieces";
import { onMapOf, type Unit } from "../shops/units";
import { Flow } from "../traffic/flow";
import { shopId } from "./company";
import { freeShops, outside } from "./testshops";
import { PLAIN } from "./testspot";
import { World } from "./world";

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
const spotOf = (p: Piece) => onMapOf(SHOP, (p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2);
/** Sets something in the middle of the shop on fire. */
function lights() {
  const first = shop.pieces.filter(wood)[Math.floor(shop.pieces.filter(wood).length / 2)] as Piece;
  const [x, y] = spotOf(first);
  all.town.spread.light(x, y, 0, shop.id, 0.5, 1, all.me);
  expect(all.town.spread.all.length).toBeGreaterThan(0);
  return first;
}

describe("fire in a shop", () => {
  test("it goes on slowly, and in the end the shop is a ruin that is open to the street", () => {
    lights();
    const many = shop.pieces.filter(wood).length;
    all.run(6);
    const soon = shop.broken.length;
    expect(soon).toBeLessThan(many * 0.4);
    let [most, long] = [0, 6];
    while (all.town.spread.all.length > 0 && long < 400) {
      all.run(2);
      long += 2;
      most = Math.max(most, all.town.spread.all.length);
    }
    const left = shop.pieces.filter(wood).length;
    expect(left).toBeLessThan(many * 0.45);
    // Slowly: a player has time to look at it, and to get out.
    expect(long).toBeGreaterThan(20);
    expect(long).toBeLessThan(240);
    expect(most).toBeGreaterThan(2);
    expect(most).toBeLessThanOrEqual(14);
    expect(all.town.stands.taken.has(frontKey(SHOP))).toBe(true);
    expect(shop.pieces.some((p) => p.pane && p.outer)).toBe(false);
    // The walls and what is made of steel still stand.
    expect(shop.pieces.some((p) => p.wall && !p.pane)).toBe(true);
    const burnt = shop.broken.filter((p) => !p.wall);
    expect(burnt.length).toBeGreaterThan(3);
    expect(burnt.every((p) => all.town.stands.taken.has(ashKey(p.key)))).toBe(true);
  });

  test("it pays who lit it", () => {
    const { score } = all.me;
    lights();
    all.run(18);
    expect(all.me.score).toBeGreaterThan(score);
  });

  test("in a mall it takes the whole shop it is in, and not the whole mall", () => {
    const { town, me } = all;
    for (const u of me.malls.slice(0, 2)) {
      const { room, pieces } = town.stands.roomIn(u);
      const [stall] = room.halls?.stalls ?? [];
      if (!stall) throw new Error("A mall without shops");
      const r = stall.rect;
      const [x, y] = onMapOf(u, (r.a0 + r.a1) / 2, (r.b0 + r.b1) / 2);
      town.spread.catches(x, y, 0, shopId(hashText(u.key)), 9, me);
      expect(town.spread.all).toHaveLength(1);
      // The same clock, without a step of the whole town for a few minutes.
      for (let k = 0; k < 400 / STEP && town.spread.all.length > 0; k++) town.spread.step(STEP);
      const all_ = pieces.filter(wood);
      const own = all_.filter((p) => p.a0 >= r.a0 && p.a1 <= r.a1 && p.b0 >= r.b0 && p.b1 <= r.b1);
      const gone = (list: Piece[]) => list.filter((p) => town.stands.taken.has(p.key)).length;
      expect(gone(own) / own.length, u.key).toBeGreaterThan(0.9);
      expect(gone(all_) / all_.length, u.key).toBeLessThan(0.5);
      expect(town.stands.isOpen(u)).toBe(false);
    }
  });

  test("a bottle through the window of a closed shop sets it on fire", () => {
    const pane = shop.pieces.find((p) => p.pane && p.outer && p.b0 < 0.1) as Piece;
    const [x, y] = onMapOf(SHOP, (pane.a0 + pane.a1) / 2, -0.2);
    all.town.throughWindow(x, y, 0, all.me);
    expect(all.town.stands.taken.has(pane.key)).toBe(true);
    expect(all.town.spread.all.length).toBeGreaterThan(0);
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
    const ash = shop.broken.filter((p) => shop.isAsh(p));
    expect(town.spread.all.length + ash.length).toBeGreaterThan(0);
  });

  test("whoever stands in it burns, and right beside it not yet", () => {
    const first = lights();
    const [x, y] = spotOf(first);
    const { me, town } = all;
    expect(town.shells.holds(x, y, 0, shop.id)).toBe(true);
    // The street does not feel it as long as the shop is closed.
    expect(town.shells.holds(x, y, 0, 0)).toBe(false);
    town.stands.take(frontKey(SHOP), x, y);
    me.town.guests[0]?.near.look(x, y);
    expect(town.shells.holds(x, y, 0, 0)).toBe(true);
  });

  test("water puts it out, and what still stands stays", () => {
    lights();
    const [f] = all.town.spread.all;
    if (!f) throw new Error("Nothing burns");
    all.town.spread.quench((x, y) => Math.hypot(x - f.x, y - f.y) < 3);
    expect(all.town.spread.all).not.toContain(f);
    all.run(1);
    expect(all.town.stands.taken.has(f.piece.key)).toBe(false);
  });
});
