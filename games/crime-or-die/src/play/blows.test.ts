/**
 * What an explosion does to a building (feedback 359 and 361), and a car against the wall between two shops (feedback 360). See
 * docs/crime-or-die/driving-in.md.
 */
import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, inBox, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { TRAMCAR, vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { hashText } from "../map/num";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { shopId } from "../shops/company";
import { levelsOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { nextDoor } from "../shops/nextdoor";
import { frontKey, type Piece } from "../shops/pieces";
import type { Unit } from "../shops/unit";
import { inUnit, onMapOf } from "../shops/units";
import { Flow } from "../traffic/flow";
import { Rides } from "../traffic/rides";
import { bangOf } from "./bang";
import { reachOf } from "./blows";
import { freeShops } from "./testshops";
import { PLAIN } from "./testspot";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });
const city: City = makeCity({ ...defaults(), ...PLAIN });
const rides = Rides.of(city);
const SHOPS = freeShops(city, 90);

/** A city without anybody in the street, and somebody who plays there. */
function begin() {
  const flow = new Flow(city, rides.street());
  Object.assign(flow, { cars: 0, walkers: 0, hour: 14 });
  const look = { x: 0, y: 0 };
  const view = () => ({ x0: look.x - 60, y0: look.y - 45, x1: look.x + 60, y1: look.y + 45 });
  flow.advance(100, view());
  const me = new World(flow, 0, 0, parkedIn);
  me.town.police.strength = "off";
  const { town } = me;
  let now = 100;
  const run = (seconds: number, gas = 0, each?: () => void) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, view());
      me.step({ ...HANDS_OFF, run: false, gas });
      each?.();
    }
  };
  /** Nothing is broken any more, and this is where it happens. */
  const goes = (x: number, y: number) => {
    Object.assign(look, { x, y });
    for (const name of [...town.stands.taken]) town.stands.bringBack(name, x, y);
    for (const c of [...town.loose]) town.remove(c);
    me.near.look(x, y);
  };
  return { me, town, run, goes };
}
const all = begin();
const { me, town, run, goes } = all;
const { stands } = town;
const idOf = (u: Unit) => shopId(hashText(u.key));
const lies = (u: Unit, x: number, y: number) => {
  const { a, b } = inUnit(u, x, y);
  return a > 0 && a < u.wide && b > 0 && b < u.deep;
};
/** The shop on that side of this one, wall against wall. */
function besideOf(u: Unit, side: 0 | 1): Unit | undefined {
  const [x, y] = onMapOf(u, side ? u.wide + 0.8 : -0.8, Math.min(3, u.deep / 2));
  return stands.unitsNear(x, y, 0.01).find((o) => !o.mall && o.key !== u.key && lies(o, x, y));
}
/** Small, and with a shop beside it in the same building. */
const small = SHOPS.filter((u) => u.wide < 12 && u.deep < 16).flatMap((u) => {
  const next = besideOf(u, 0) ?? besideOf(u, 1);
  return next && next.house === u.house ? [{ u, next }] : [];
});
type Pair = (typeof small)[0];
// Nobody went down yet in the second one.
const [PAIR, FRESH] = small as [Pair, Pair];
const isWall = (p: Piece) => p.wall && !p.pane;
/** Which part of the pieces of a shop is gone. */
const goneOf = (u: Unit, which: (p: Piece) => boolean = () => true) => {
  const own = stands.roomIn(u).pieces.filter((p) => which(p) && p.kind.breaks < 99);
  return own.filter((p) => stands.taken.has(p.key)).length / own.length;
};
const sizeOf = (name: string) => {
  const v = vehicleOf(name);
  return bangOf({ vehicle: v, long: v.long, trailer: null }).pushes;
};
/** Something this big goes off in the middle of a shop that is open to the street, while whoever did it is far away. */
function bangs(u: Unit, size: number) {
  const [x, y] = onMapOf(u, u.wide / 2, Math.min(u.deep / 2, 6));
  goes(x, y);
  Object.assign(me.hero, { x: x + 70, y: y + 70 });
  stands.take(frontKey(u), u.x, u.y);
  const bang = { wrecks: size / 3, pushes: size, spreads: false, pays: 0 };
  town.burst({ x, y, h: 0 }, bang, me, null);
}

describe("an explosion in a small shop", () => {
  test("the bigger it is, the more goes: a rocket, a car, a bus and a fuel truck", () => {
    const parts = [7, sizeOf("merrow"), sizeOf("citybus"), sizeOf("slosher")].map((size) => {
      bangs(PAIR.u, size);
      run(1.2);
      return { all: goneOf(PAIR.u), walls: goneOf(PAIR.u, isWall), next: goneOf(PAIR.next) };
    });
    type Part = (typeof parts)[0];
    const [rocket, car, bus, truck] = parts as [Part, Part, Part, Part];
    expect(rocket.all).toBeGreaterThan(0.05);
    expect(rocket.all).toBeLessThan(0.5);
    expect(car.all).toBeGreaterThan(rocket.all);
    expect(bus.all).toBeGreaterThan(car.all);
    expect(bus.walls).toBeGreaterThan(rocket.walls);
    expect(rocket.next).toBe(0);
    // Everything, and what is close by in the shop next door.
    expect(truck.next).toBeGreaterThan(bus.next);
    expect(truck.all).toBeGreaterThan(0.9);
    expect(truck.walls).toBeGreaterThan(0.9);
    expect(truck.next).toBeGreaterThan(0.1);
    expect(stands.isOpen(PAIR.next)).toBe(true);
  });

  test("a rocket right at a wall does make a hole in it", () => {
    const { u, next } = PAIR;
    const side = besideOf(u, 0) === next ? 0.6 : u.wide - 0.6;
    const [x, y] = onMapOf(u, side, 4);
    goes(x, y);
    town.boom(x, y, 0, idOf(u), me);
    run(0.5);
    const walls = goneOf(u, (p) => isWall(p) && p.outer);
    expect(walls).toBeGreaterThan(0);
    expect(walls).toBeLessThan(0.4);
    expect(stands.isOpen(u)).toBe(true);
  });

  test("it runs outwards, so not everything breaks in the same moment", () => {
    bangs(PAIR.u, 32);
    let [most, had] = [0, stands.taken.size];
    const begun = had;
    run(1.2, 0, () => {
      most = Math.max(most, stands.taken.size - had);
      had = stands.taken.size;
    });
    expect(had - begun).toBeGreaterThan(40);
    expect(most).toBeLessThan((had - begun) / 2);
  });

  test("who is next door goes down too, also who plays", () => {
    const { u, next } = FRESH;
    const [x, y] = onMapOf(u, u.wide / 2, Math.min(u.deep / 2, 6));
    const floored = () => {
      const { people } = new Inside(next, stands.roomIn(next).room, stands.taken);
      return people.filter((_, n) => town.isFloored(idOf(next), n)).length;
    };
    bangs(u, 7);
    run(0.5);
    expect(floored()).toBe(0);
    const cut = vi.spyOn(town, "cut");
    bangs(u, 32);
    // The glass cuts people too, but never as much as exactly 100.
    const thrown = cut.mock.calls.filter(([place, , much]) => {
      return place.id === idOf(next) && much === 100;
    });
    cut.mockRestore();
    expect(thrown.length).toBeGreaterThan(0);
    /** Somebody at that spot goes straight away from where it was. */
    const isAway = (px: number, py: number, vx: number, vy: number) => {
      const [far, v] = [Math.hypot(px - x, py - y), Math.hypot(vx, vy)];
      expect(((px - x) * vx + (py - y) * vy) / (far * v)).toBeCloseTo(1, 6);
    };
    for (const [place, n, , { vx, vy }, by] of thrown) {
      const { a = 0, b = 0 } = place.people[n] ?? {};
      isAway(...place.toMap(a, b), vx, vy);
      expect(by).toBe(me);
    }
    run(0.5);
    expect(floored()).toBeGreaterThan(0);
    const { a, b } = inUnit(next, x, y);
    const [hx, hy] = onMapOf(next, Math.max(1, Math.min(next.wide - 1, a)), Math.max(1, b));
    const other = new World(me.flow, hx, hy, parkedIn, undefined, undefined, town);
    Object.assign(other.hero, { x: hx, y: hy });
    other.inside = new Inside(next, stands.roomIn(next).room, stands.taken);
    expect(other.shop).toBe(idOf(next));
    const mugged = vi.spyOn(other, "mugged");
    bangs(u, 32);
    for (const [, vx, vy] of mugged.mock.calls) isAway(hx, hy, vx, vy);
    expect(mugged).toHaveBeenCalled();
    town.guests.pop();
    expect(other.vitals.health).toBeLessThan(80);
    // Whoever is not in there feels nothing of it.
    expect(me.vitals.health).toBe(100);
  });

  test("then you look into the shop next door from there", () => {
    const { u, next } = PAIR;
    const [own, other] = [u, next].map((o) => new Inside(o, stands.roomIn(o).room, stands.taken));
    if (!own || !other) throw new Error("No shops");
    bangs(u, 7);
    run(0.5);
    expect(nextDoor(own, [own, other])).toEqual([]);
    bangs(u, 32);
    run(1);
    expect(nextDoor(own, [own, other])).toEqual([other]);
    expect(nextDoor(other, [own, other])).toEqual([own]);
  });
});

describe("what holds", () => {
  const goesOff = (u: Unit, level: number, size: number, at?: Piece) => {
    const { pieces, room } = stands.roomIn(u);
    const [first] = pieces.filter((p) => isWall(p) && p.outer && p.a0 > 6);
    const p = at ?? (first as Piece);
    const [a, b] = [(p.a0 + p.a1) / 2, (p.b0 + p.b1) / 2];
    // Half a metre in from that wall.
    const [x, y] = onMapOf(u, a + (a > room.wide / 2 ? -0.5 : 0.5), b + (b > 2 ? -0.5 : 0.5));
    goes(x, y);
    Object.assign(me.hero, { x: x + 70, y: y + 70 });
    town.boom(x, y, level * 4, idOf(u), me, size);
    run(1);
  };
  test("the outside of a building on its upper floors, but not the walls in there", () => {
    const up = me.hotels.flatMap((h) => (h.mall ? levelsOf(h.mall).slice(1, 2) : []))[0] as Unit;
    goesOff(up, 1, 32);
    expect(goneOf(up, (p) => isWall(p) && p.outer)).toBe(0);
    expect(goneOf(up, (p) => isWall(p) && !p.outer)).toBeGreaterThan(0);
  });
  test("the steel of a vault, unless it is right there", () => {
    const steel = (p: Piece) => p.steel === true && isWall(p);
    const bank = me.banks.find((u) => stands.roomIn(u).pieces.some(steel)) as Unit;
    const [door] = stands.roomIn(bank).pieces.filter(steel);
    goesOff(bank, 0, 32, door);
    expect(goneOf(bank, steel)).toBeGreaterThan(0);
    expect(goneOf(bank, steel)).toBeLessThan(0.7);
  });
  test("a safehouse", () => {
    const den = me.dens[0] as Unit;
    const before = stands.taken.size;
    goesOff(den, 0, 32, stands.roomIn(den).pieces[0]);
    expect([...stands.taken].filter((k) => k.includes(den.key))).toEqual([]);
    expect(before).toBeGreaterThanOrEqual(0);
  });
});

test("from a scooter to a petrol truck it reaches further and further", () => {
  const reach = ["zizzer", "merrow", "cratewell", "citybus", TRAMCAR, "slosher"].map((name) =>
    reachOf(sizeOf(name)),
  );
  expect(reach).toEqual([...reach].sort((a, b) => a - b));
  expect(reach[1]).toBeLessThan(7);
  expect(reach.at(-1)).toBeGreaterThan(16);
});

describe("a car against the wall between two shops", () => {
  /** With this speed at a wall, and whether it gets to the other side of it. */
  const drives = (at: [number, number], dir: number, v: number, there: Unit[], deep = 0.3) => {
    const [x, y] = at;
    const shut = [...me.near.wallsAt(0)].some((w) => inBox(w, x, y, 1.6) && !w.piece);
    if (shut) return null;
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, y, dir);
    car.driven = false;
    me.hero.car = car;
    Object.assign(car, { vx: Math.cos(dir) * v, vy: Math.sin(dir) * v });
    let through = false;
    for (let k = 0; k < 24 && !through && speedOf(car) > 0.6; k++) {
      run(0.05, 1);
      const [nx, ny] = [car.x + Math.cos(dir) * 1.6, car.y + Math.sin(dir) * 1.6];
      through = there.some((u) => lies(u, nx, ny) && inUnit(u, nx, ny).b > deep);
    }
    const { damage } = car;
    me.hero.car = null;
    return { through, damage };
  };
  const pairs = SHOPS.flatMap((u) =>
    ([0, 1] as const).flatMap((side) => {
      const next = besideOf(u, side);
      return next ? [{ u, next, side }] : [];
    }),
  ).slice(0, 30);
  type Try = ReturnType<typeof drives>;
  const part = (tries: Try[]) => {
    const own = tries.filter((t) => t !== null);
    expect(own.length).toBeGreaterThan(12);
    return own.filter((t) => t.through).length / own.length;
  };

  test("from the street right at where they meet it gets in, but not slowly", () => {
    const at = (v: number) =>
      part(
        pairs.map(({ u, next, side }) => {
          const [x, y] = onMapOf(u, side ? u.wide : 0, -4);
          goes(x, y);
          return drives([x, y], Math.atan2(u.ux, -u.uy), v, [u, next], 1.5);
        }),
      );
    expect(at(17)).toBeGreaterThan(0.75);
    expect(at(6)).toBeLessThan(0.1);
  });

  test("from one shop it gets into the next, and that is a real crash", () => {
    const crosses = ({ u, next, side }: (typeof pairs)[0], v: number) => {
      const out = side ? 1 : -1;
      const [x, y] = onMapOf(u, (side ? u.wide : 0) - out * 3.4, Math.min(4, u.deep / 2));
      goes(x, y);
      stands.take(frontKey(u), u.x, u.y);
      me.near.look(x, y);
      return drives([x, y], Math.atan2(u.uy * out, u.ux * out), v, [next]);
    };
    const fast = pairs.map((p) => crosses(p, 17));
    expect(part(fast)).toBeGreaterThan(0.75);
    const damage = fast.filter((t) => t?.through).map((t) => t?.damage ?? 0);
    expect(damage.reduce((sum, d) => sum + d, 0) / damage.length).toBeGreaterThan(20);
    expect(part(pairs.map((p) => crosses(p, 6)))).toBeLessThan(0.15);
  });
});
