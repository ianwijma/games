/** Officers who come into a shop after somebody (feedback 257 and 259). */
import { describe, expect, test, vi } from "vitest";
import { finderOf } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { HIDES, WAR } from "../../play/law";
import { policeTown } from "../../play/testpolice";
import { doorsOf, roomOf } from "../../shops/floors";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity({
  ...defaults(),
  ...{ traffic: 0, walkers: 1, weather: "clear", railway: false },
});
/** Shops of some size with a room behind them, and a door between the two. */
const SHOPS: Unit[] = [...finderOf(city).everyHouse()]
  .slice(0, 4000)
  .flatMap((h) => doorsOf(city, h))
  .filter((u) => !u.mall && u.kind.id !== "gun")
  .filter((u) => {
    const { split, deep, wide } = roomOf(u);
    return split < deep - 2.5 && split > 7 && wide > 7;
  });
const on = (u: Unit, a: number, b: number) => {
  const [x, y] = onMapOf(u, a, b);
  return { x, y };
};

/** Somebody the police are after, before the door of this shop, with two officers a few steps behind them. */
function begin(u: Unit, heat = 1) {
  const { door } = roomOf(u);
  const own = policeTown(city, on(u, door, -2));
  const { me, police, run, patrol } = own;
  Object.assign(me.hero, on(u, door, -2));
  run(0.3);
  const unit = patrol(0);
  unit.leaveCar();
  // Their car is out of the way, or it would stand before the door.
  if (unit.car) Object.assign(unit.car, on(u, door, -60));
  unit.onStreet.forEach((w, k) => {
    Object.assign(w, on(u, door - 1 + k * 2, -5));
  });
  police.accuse(me, heat);
  unit.chase(police.fileOf(me));
  /** They stand in there, at this spot. */
  const stand = (a: number, b: number) => Object.assign(me.hero, on(u, a, b), { v: 0 });
  const inwards = Math.atan2(u.ux, -u.uy);
  run(0.9, { push: 1, toward: inwards, run: true });
  const at = (w: Walker) => inUnit(u, w.x, w.y);
  const inside = () => unit.onStreet.filter((w) => w.indoors !== null);
  return { ...own, unit, stand, at, inside, room: roomOf(u) };
}
const pick = (n: number) => SHOPS[Math.floor((n * SHOPS.length) / 6)] as Unit;

describe("officers in a shop", () => {
  test("they come in after somebody, find them and hold on to them", () => {
    expect(SHOPS.length).toBeGreaterThan(20);
    for (const n of [0, 1, 2, 3]) {
      const u = pick(n);
      const { me, stand, inside, until, room } = begin(u);
      expect(me.inside?.unit.key, u.title.name).toBe(u.key);
      // At a rack in the shop itself.
      const spot = room.spots[Math.floor(room.spots.length / 2)] ?? { a: room.door, b: 4 };
      // Right beside the door they are out with somebody in the same step, so this counts on the way.
      let most = 0;
      const took = until(14, () => {
        stand(spot.a, spot.b);
        most = Math.max(most, inside().length);
        return me.arrested;
      });
      expect(took, u.title.name).toBeLessThan(14);
      expect(most, u.title.name).toBeGreaterThan(0);
    }
  });

  test("they never walk through a wall in there", () => {
    const u = pick(4);
    const { run, stand, at, unit, room, town } = begin(u, 2);
    const walls = town.stands.roomIn(u).pieces.filter((p) => p.wall && p.high > 1.2);
    let most = 0;
    run(9, {}, () => {
      stand(room.inner, room.split + 1.6);
      for (const w of unit.onStreet) {
        const { a, b } = at(w);
        // Through the door they come in the middle.
        if (!w.indoors || b < 0.6) continue;
        most = Math.max(most, b);
        const through = walls.some((p) => a > p.a0 && a < p.a1 && b > p.b0 && b < p.b1);
        expect(through, `${a.toFixed(1)}, ${b.toFixed(1)}`).toBe(false);
      }
    });
    expect(most).toBeGreaterThan(3);
  });

  test("whoever is not to be found is free after a while, and the officers go out again", () => {
    const u = pick(2);
    const { me, police, unit, run, inside, until } = begin(u);
    expect(until(6, () => inside().length > 0)).toBeLessThan(6);
    // Out of the back, and far away. Nobody saw that.
    vi.spyOn(police as unknown as { watches: () => boolean }, "watches").mockReturnValue(false);
    vi.spyOn(police as unknown as { sees: () => boolean }, "sees").mockReturnValue(false);
    const { x, y } = me.hero;
    const away = () => Object.assign(me.hero, { x: x + 70, y, v: 0 });
    me.inside = null;
    run(1, {}, away);
    expect(me.heat).toBe(1);
    run(HIDES[0] + 1, {}, away);
    expect(me.heat).toBe(0);
    run(12, {}, away);
    expect(inside()).toHaveLength(0);
    for (const w of unit.onStreet) expect(w.indoors).toBeNull();
  });

  test("a shelf or a wall hides somebody, and then they only know where they were", () => {
    const u = pick(1);
    const { police, town, room } = begin(u);
    const floor = (police as unknown as { floorOf: (g: object) => never }).floorOf.bind(police);
    const own = floor(town.guests[0] as object) as { clear: (p: object, q: object) => boolean };
    const side = room.inner > room.wide / 2 ? 1 : room.wide - 1;
    expect(own.clear(on(u, side, room.split - 1), on(u, side, room.split + 1.5))).toBe(false);
    expect(own.clear(on(u, room.door, 1), on(u, room.door, 1.8))).toBe(true);
  });

  test("at heat 3 they shoot in there, and whoever is in there can shoot back", () => {
    const u = pick(3);
    const { me, town, run, stand, room, unit, inside, until } = begin(u, WAR);
    const spot = room.spots[0] ?? { a: room.door, b: 3 };
    const shot = vi.spyOn(town, "shootsAt");
    vi.spyOn(me, "hurt").mockImplementation(() => {});
    const seen = vi.spyOn(me, "glimpse");
    run(9, {}, () => {
      stand(spot.a, spot.b);
    });
    expect(inside().length).toBeGreaterThan(0);
    const indoors = shot.mock.calls.filter(([, , , , floor]) => floor);
    expect(indoors.length).toBeGreaterThan(2);
    expect(seen.mock.calls.some(([, , shop]) => shop === me.shop)).toBe(true);
    expect(me.arrested).toBe(false);
    // Right before them: they see each other.
    const [w] = inside() as [Walker];
    me.fight.give("shotgun");
    me.fight.take(me.fight.gear.findIndex((n, k) => k > 3 && n > 0));
    const down = until(12, () => {
      stand(spot.a, spot.b);
      if (w.state === "fly" || w.state === "lie") return true;
      const aim = Math.atan2(w.y - me.hero.y, w.x - me.hero.x);
      run(0.1, { fire: true, tap: true, aim });
      return false;
    });
    expect(down).toBeLessThan(12);
    expect(unit.officers.length).toBeLessThan(3);
    run(2, {}, () => {
      stand(spot.a, spot.b);
    });
    // They lie in the shop, and not on the pavement before it.
    expect(me.inside?.holds(inUnit(u, w.x, w.y))).toBe(true);
  });

  test("who shoots out of the window is shot at from the street, for a moment (feedback 344)", () => {
    /** Straight through the door is as good as a window. */
    const u = SHOPS.find((o) => {
      const { grid, door } = roomOf(o);
      return [1, 2, 3].every((b) => grid.at(grid.col(door), grid.row(b)) !== 1);
    }) as Unit;
    const { me, police, town, run, stand, unit, room } = begin(u, WAR);
    vi.spyOn(police, "hasRoom").mockReturnValue(false);
    vi.spyOn(me, "hurt").mockImplementation(() => {});
    const [w] = unit.onStreet as [Walker];
    // One officer before the door. The others are far away, and nobody comes in.
    const hold = () => {
      stand(room.door, 3);
      for (const o of unit.onStreet) {
        Object.assign(o, on(u, room.door, o === w ? -5 : -40), { indoors: null });
      }
    };
    for (const o of unit.officers) Object.assign(o, { floor: null });
    run(2, {}, hold);
    expect(me.inside?.unit.key).toBe(u.key);
    expect(police.targetFor(w, null, 12)).toBeNull();
    const shot = vi.spyOn(town, "shootsAt");
    const hit = vi.spyOn(me, "mugged");
    const heard = vi.spyOn(town, "bang");
    me.fight.give("pistol");
    me.fight.take(me.fight.gear.findIndex((n, k) => k > 1 && n > 0));
    const aim = Math.atan2(-u.ux, u.uy);
    // Past the officer, who has to live for this.
    const past = { fire: true, aim: aim + 0.2, exact: true };
    run(0.5, past, hold);
    expect(heard).toHaveBeenCalled();
    for (let k = 0; k < 8; k++) {
      run(0.2, past, hold);
      run(0.8, {}, hold);
    }
    const through = shot.mock.calls.filter(([, , , , how]) => how?.into);
    expect(through.length).toBeGreaterThan(2);
    expect(hit).toHaveBeenCalled();
    // They put the gun away and stay in there: a moment later nobody on the street sees them.
    run(8, {}, hold);
    expect(police.targetFor(w, null, 12)).toBeNull();
  });

  test("not into a safehouse", () => {
    const { police, town } = begin(pick(0));
    const [den] = town.guests.flatMap((g) => (g as unknown as { dens: Unit[] }).dens);
    if (!den) throw new Error("no safehouse");
    const me = town.guests[0] as unknown as {
      comeHome: (u: Unit, n: number, night: boolean) => void;
    };
    me.comeHome(den, 0, false);
    const floorOf = (police as unknown as { floorOf: (g: object) => object | null }).floorOf;
    expect(floorOf.call(police, town.guests[0] as object)).toBeNull();
  });
});
