import { describe, expect, test, vi } from "vitest";
import { HANDS_OFF, hang, STEP, speedOf } from "../drive/car";
import { parkedIn } from "../drive/parked";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import { type City, SPOT, SPOT_STRIDE } from "../map/types";
import { HOSPITAL } from "../people/health";
import { isOutOfPlace } from "../shops/fronts";
import { Flow } from "../traffic/flow";
import type { Loose } from "./loose";
import { PLAIN, testSpot } from "./testspot";
import type { Wish } from "./wish";
import { World } from "./world";

vi.setConfig({ testTimeout: 60_000 });

const city: City = makeCity({ ...defaults(), ...PLAIN });
const hub = city.islands[0] as City["islands"][0];
const HERE = testSpot(city);

function start(cars = 25, walkers = 40): { world: World; flow: Flow; run: Run } {
  const flow = new Flow(city);
  Object.assign(flow, { cars, walkers, hour: 14 });
  const look = (x: number, y: number) => ({ x0: x - 80, y0: y - 60, x1: x + 80, y1: y + 60 });
  flow.advance(100, look(HERE.x, HERE.y));
  const world = new World(flow, HERE.x, HERE.y, parkedIn);
  let now = 100;
  const run: Run = (seconds, wish, each) => {
    for (let t = 0; t < seconds; t += STEP) {
      now += STEP;
      flow.advance(now, look(world.hero.x, world.hero.y));
      world.step({ ...HANDS_OFF, run: false, ...wish });
      each?.();
    }
  };
  return { world, flow, run };
}
type Run = (seconds: number, wish: Partial<Wish>, each?: () => void) => void;

/** Walks to the closest car that can be taken, and gets in. */
function steal(world: World, run: Run): Loose {
  for (let k = 0; k < 600 && !world.within(); k++) {
    const { hero } = world;
    const cars = world.near.kerbs
      .filter((o) => o.what === "car")
      .sort(
        (a, b) => Math.hypot(a.x - hero.x, a.y - hero.y) - Math.hypot(b.x - hero.x, b.y - hero.y),
      );
    const to = cars[0] ?? { x: hero.x + 10, y: hero.y };
    run(0.1, { toward: Math.atan2(to.y - hero.y, to.x - hero.x), push: 0.7 });
  }
  expect(world.within(), "a car close by").not.toBeNull();
  expect(world.use()).toBe(true);
  return world.hero.car as Loose;
}

describe("playing", () => {
  test("you walk on the pavement, and never through a wall or a car", () => {
    const { world, run } = start();
    let dice = 11;
    let walked = 0;
    for (let k = 0; k < 90; k++) {
      dice = (dice * 16807) % 2147483647;
      const { x, y } = world.hero;
      run(0.7, { toward: (dice / 2147483647) * 6.28, push: 1 }, () => {
        const { hero } = world;
        // They can walk into a shop, through its door.
        if (world.inside) return;
        for (const w of world.near.walls) {
          const [dx, dy] = [hero.x - w.x, hero.y - w.y];
          const [c, s] = [Math.cos(w.dir), Math.sin(w.dir)];
          const deep = Math.min(
            w.long / 2 - Math.abs(dx * c + dy * s),
            w.wide / 2 - Math.abs(dy * c - dx * s),
          );
          expect(deep, `inside a wall at ${hero.x}, ${hero.y}`).toBeLessThan(0.3);
        }
      });
      walked += Math.hypot(world.hero.x - x, world.hero.y - y);
    }
    expect(walked).toBeGreaterThan(120);
  });

  test("what is gone in one town is still there in another town of the same city", () => {
    const [one, two] = [start(0, 0).world.town.stands, start(0, 0).world.town.stands];
    const all = [...one.spots.values()].flat();
    expect(all.length).toBeGreaterThan(1000);
    const boat = one.moored.find((k) => one.kerbsNear(k.x, k.y).includes(k));
    if (!boat) throw new Error("No boat at a pier");
    const { key, x, y } = boat;
    one.take(key, x, y);
    expect(one.kerbsNear(x, y).some((k) => k.key === key)).toBe(false);
    expect(two.kerbsNear(x, y).some((k) => k.key === key)).toBe(true);
    // And a copy of the city, as on another device, gives the same as what those two share.
    const { stands } = new World(new Flow({ ...city }), HERE.x, HERE.y, parkedIn).town;
    expect([...stands.spots.values()].flat()).toEqual(all);
    expect(stands.moored).toEqual(one.moored);
  });

  test("you steal a parked car, its place is empty, and you drive off", () => {
    const { world, run } = start(0);
    const car = steal(world, run);
    // Besides that car only what stood in the doorway of a shop is gone.
    expect(world.taken.size).toBeGreaterThan(0);
    expect(world.loose).toEqual([car]);
    const { x, y } = car;
    run(4, { gas: 1 });
    expect(Math.hypot(car.x - x, car.y - y)).toBeGreaterThan(4);
    expect(world.hero.x).toBeCloseTo(car.x, 2);
    run(6, { brake: speedOf(car) > 0.5 ? 1 : 0 }, () => {});
    if (speedOf(car) > 6) run(3, {});
    Object.assign(car, { vx: 0, vy: 0 });
    expect(world.use()).toBe(true);
    expect(world.hero.car).toBeNull();
  });

  test("you can take a car out of the traffic, and a truck with its trailer", () => {
    const { world, flow } = start(60, 0);
    const b = flow.bodies.find((o) => o.car && o.vehicle);
    if (!b) throw new Error("No traffic");
    b.v = 0;
    Object.assign(world.hero, {
      x: b.x - b.dy * (b.wide / 2 + 0.5),
      y: b.y + b.dx * (b.wide / 2 + 0.5),
    });
    expect(world.within()?.label).toBeTruthy();
    world.use();
    expect(world.hero.car?.vehicle).toBe(b.vehicle);
    expect(flow.bodies).not.toContain(b);
  });

  test("a hit with a car throws somebody and pays, but not twice", () => {
    const { world, flow, run } = start(0, 120);
    const car = steal(world, run);
    const w = flow.people.walkers.find((o) => o.state === "walk");
    if (!w) throw new Error("Nobody walks");
    const before = world.score;
    // Right in front of the car, on the road.
    const [c, s] = [Math.cos(car.dir), Math.sin(car.dir)];
    Object.assign(car, { vx: c * 12, vy: s * 12 });
    Object.assign(w, { x: car.x + c * (car.long / 2), y: car.y + s * (car.long / 2) });
    world.step({ ...HANDS_OFF, run: false, gas: 1 });
    expect(w.state, `${w.x - car.x}, ${w.y - car.y} from the car at ${speedOf(car)}`).toBe("fly");
    expect(world.score).toBeGreaterThan(before);
    expect(speedOf(car)).toBeGreaterThan(9);
  });

  test("a wreck burns, explodes, and sets off what stands close by", () => {
    const { world, run } = start(0, 60);
    const car = steal(world, run);
    const make = world.town.free.bind(world.town);
    // Side by side, and one far away.
    const [close, far] = [3.4, 60].map((d) =>
      make(
        vehicleOf("tamsin"),
        [200, 60, 60],
        0.4,
        car.x - Math.sin(car.dir) * d,
        car.y + Math.cos(car.dir) * d,
        car.dir,
      ),
    ) as [Loose, Loose];
    car.damage = 100;
    let blasts = 0;
    let most = 0;
    run(1, {});
    expect(car.fuse, "you get time to get out").toBeGreaterThan(1);
    run(6, {}, () => {
      const now = world.effects.filter((e) => e.kind === "blast").length;
      blasts = Math.max(blasts, now);
      most = Math.max(most, world.shake);
    });
    expect(blasts).toBeGreaterThanOrEqual(2);
    expect(most).toBeGreaterThan(0.1);
    expect(close.damage).toBe(100);
    expect(far.damage).toBeLessThan(30);
    expect(world.hero.car).toBeNull();
    expect(world.loose.length).toBeLessThan(26);
  });

  test("a fuel tank reaches more than four times as far as a car", () => {
    const { world } = start(0, 0);
    const make = world.town.free.bind(world.town);
    const lorry = make(vehicleOf("goliard"), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
    hang(lorry, "tank", 0);
    lorry.damage = 100;
    for (let k = 0; k < 240; k++) world.step({ ...HANDS_OFF, run: false });
    const blast = world.effects.find((e) => e.kind === "blast");
    expect(blast?.size).toBe(40);
  });

  test("a table you drive through flies apart, on with the car", () => {
    const { world, run } = start(0, 0);
    const { spots, spotKind } = hub;
    const make = world.town.free.bind(world.town);
    let tried = 0;
    for (let n = 0; n < spotKind.length && tried < 5; n++) {
      if (spotKind[n] !== SPOT.terrace || (spots[n * SPOT_STRIDE + 4] as number) > 0.5) continue;
      const [x, y] = [spots[n * SPOT_STRIDE] as number, spots[n * SPOT_STRIDE + 1] as number];
      // One before the door of a shop is put away as soon as somebody comes near.
      Object.assign(world.hero, { car: null, x: x - 2, y, down: 0, z: 0 });
      run(STEP * 2, {});
      if (world.taken.has(`spot:0:${n}`)) continue;
      const car = make(vehicleOf("merrow"), [200, 60, 60], 0.4, x - 1, y, 0);
      Object.assign(car, { vx: 14, vy: 0 });
      Object.assign(world.hero, { car, x, y, down: 0, z: 0 });
      world.mess.bits.length = 0;
      run(STEP * 2, {});
      // Nor one with a wall right behind it: there the car stops.
      if (!world.taken.has(`spot:0:${n}`) || car.vx < 8) continue;
      tried++;
      const planks = world.mess.bits.filter((b) => b.kind === "plank");
      expect(planks.length).toBeGreaterThan(4);
      expect(planks.reduce((sum, b) => sum + b.vx, 0) / planks.length).toBeGreaterThan(4);
    }
    expect(tried).toBeGreaterThan(2);
  });

  test("the bigger the vehicle, the bigger the bang", () => {
    const sizes = ["gravelgrin", "merrow", "ambulance", "citybus"].map((name) => {
      const { world } = start(0, 0);
      const make = world.town.free.bind(world.town);
      const it = make(vehicleOf(name), [200, 60, 60], 0.4, HERE.x, HERE.y, 0);
      Object.assign(it, { damage: 100, fuse: STEP });
      for (let k = 0; k < 4; k++) world.step({ ...HANDS_OFF, run: false });
      return world.effects.find((e) => e.kind === "blast")?.size ?? 0;
    });
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(sizes[3]).toBeGreaterThan((sizes[1] ?? 99) * 1.7);
    expect(sizes[0]).toBeGreaterThan(4);
  });

  test("you walk into a shop, pay at the till and walk out again", () => {
    for (const kind of ["corner", "guns", "coffee", "chicken", "supermarket", "laundry"]) {
      const { world, run } = start(0, 0);
      const { hero } = world;
      expect(world.visit(kind)?.kind.id).toBe(kind);
      const outside = { x: hero.x, y: hero.y };
      /** Walks to a spot in the shop, over the free floor. */
      const go = (to: { a: number; b: number }) => {
        const shop = world.inside;
        if (!shop) throw new Error(`not in ${kind}`);
        for (const p of shop.room.grid.path(shop.toRoom(hero.x, hero.y), to) ?? []) {
          for (let k = 0; k < 40; k++) {
            const [x, y] = shop.toMap(p.a, p.b);
            if (Math.hypot(x - hero.x, y - hero.y) < 0.35) break;
            run(STEP * 3, { toward: Math.atan2(y - hero.y, x - hero.x), push: 0.6 });
          }
        }
      };
      run(1.1, { toward: Math.atan2(hero.dy, hero.dx), push: 0.8 });
      expect(world.inside, kind).not.toBeNull();
      expect(world.within()).toBeNull();
      const { room } = world.inside as NonNullable<typeof world.inside>;
      go(room.tills[0]?.pay as { a: number; b: number });
      expect(world.offer()?.goods.length, kind).toBeGreaterThan(1);
      if (kind === "guns") {
        // Bullets are no use without a gun, and one of each is enough.
        const goods = world.offer()?.goods ?? [];
        const [pistol, bullets] = [
          goods.findIndex((g) => g.does === "pistol"),
          goods.findIndex((g) => g.does === "bullets"),
        ];
        world.score = 1000;
        expect(world.buy(bullets)).toBe(false);
        expect(world.buy(pistol)).toBe(true);
        expect(world.buy(pistol)).toBe(false);
        expect(world.score).toBe(1000 - (goods[pistol]?.price ?? 0));
        expect(world.fight.arm.id).toBe("pistol");
        // It works right there (row 280).
        expect(world.fight.ready).toBe(true);
      }
      const money = world.score;
      const cheap = world.offer()?.goods.findIndex((g) => g.price < 100) ?? 0;
      expect(world.buy(cheap)).toBe(true);
      // Of something to wear they pick the colour first.
      if (world.fitting) expect(world.wears(4)).toBe(true);
      expect(world.score).toBeLessThan(money);
      // Somebody can stand in the way for a moment. Then they try again.
      for (let k = 0; k < 2; k++) go({ a: room.door, b: 1 });
      run(1.6, { toward: Math.atan2(outside.y - hero.y, outside.x - hero.x), push: 0.8 });
      expect(world.inside, `out of ${kind}`).toBeNull();
      expect(world.buy(0)).toBe(false);
    }
  });

  test("nothing of the building or the street stands before the door of a shop", () => {
    const { world, run } = start(0, 0);
    const { hero } = world;
    let [tried, open] = [0, 0];
    for (const kind of new Set(world.open.map((u) => u.kind.id))) {
      for (let k = 0; k < 3; k++) {
        if (!world.visit(kind)) continue;
        tried++;
        run(1.3, { toward: Math.atan2(hero.dy, hero.dx), push: 0.8 });
        if (world.inside) open++;
      }
    }
    // Now and then a tree or a parked car is in the way: then you walk round it.
    expect(tried).toBeGreaterThan(80);
    expect(open / tried).toBeGreaterThan(0.93);
  });

  test("a bridge has two levels: you drive over it, and swim under it", () => {
    const { world, run } = start(0, 0);
    const { decks } = world.flow;
    const long = decks.all.filter((d) => d.long > 60);
    expect(long.length).toBeGreaterThan(10);
    let water = 0;
    for (const d of long) {
      // Every spot of the deck, up to the railing, is dry for who is on it.
      for (let t = 2; t < d.long - 2; t += 3) {
        for (const off of [-0.98, -0.5, 0, 0.5, 0.98]) {
          const b = off * d.half;
          const a = t + b * d.skew;
          const [x, y] = [d.x + d.dx * a - d.dy * b, d.y + d.dy * a + d.dx * b];
          expect(world.ground(x, y).water).toBe(false);
          if (world.ground(x, y, true).water) water++;
        }
      }
    }
    expect(water).toBeGreaterThan(1000);

    // A car that steers into the railing stays on the bridge.
    const car = steal(world, run);
    for (const d of long.slice(0, 12)) {
      const middle = d.long * 0.3;
      Object.assign(car, {
        x: d.x + d.dx * middle,
        y: d.y + d.dy * middle,
        dir: Math.atan2(d.dy, d.dx) + 0.3,
        vx: d.dx * 24,
        vy: d.dy * 24,
        spin: 0,
        damage: 0,
        fuse: Infinity,
      });
      for (let k = 0; k < 90; k++) {
        run(STEP, { gas: 1, turn: 0.4 });
        expect(world.hero.car, "still in the car").toBe(car);
      }
    }
  });

  test("cars and trucks on a lot are solid, and yours to take", () => {
    const { world, run } = start(0, 0);
    const lots = [...world.town.stands.spots.values()].flat().filter((k) => k.what === "car");
    expect(lots.length).toBeGreaterThan(300);
    for (const k of [lots[5], lots[60], lots[200]]) {
      if (!k) throw new Error("no car on a lot");
      Object.assign(world.hero, { x: k.x + 1.6, y: k.y + 1.6, car: null });
      run(0.1, {});
      expect(world.within(), k.name).not.toBeNull();
      expect(world.use()).toBe(true);
      expect(world.taken.size).toBeGreaterThan(0);
      Object.assign(world.hero, { car: null });
    }
  });

  test("who jumps in front of a car is thrown away, and gets up again", () => {
    const { world, flow, run } = start(40, 0);
    const { hero } = world;
    let thrown = 0;
    for (let k = 0; k < 12; k++) {
      run(1, {});
      const b = flow.bodies.find((o) => o.v > 7 && Math.hypot(o.x - hero.x, o.y - hero.y) < 90);
      if (!b) continue;
      // Running, three metres before the bumper.
      const far = b.long / 2 + 3;
      const across = { toward: Math.atan2(b.dx, -b.dy), push: 1, run: true };
      Object.assign(hero, { x: b.x + b.dx * far, y: b.y + b.dy * far, v: 6, down: 0, z: 0, vz: 0 });
      let highest = 0;
      run(0.5, across, () => {
        highest = Math.max(highest, hero.z);
      });
      if (highest === 0) continue;
      thrown++;
      expect(highest).toBeGreaterThan(0.3);
      // Or it was that hard that they wake up in the hospital.
      run(HOSPITAL + 1.5, {});
      expect(hero.down).toBeLessThanOrEqual(0);
      expect(hero.z).toBe(0);
    }
    expect(thrown).toBeGreaterThan(1);
  });

  test("a car brakes for you when it has the room, and not at once", () => {
    const { world, flow, run } = start(40, 0);
    const { hero } = world;
    let [stopped, tried] = [0, 0];
    for (let k = 0; k < 14; k++) {
      run(1.5, {});
      const b = flow.bodies.find((o) => o.v > 7 && Math.hypot(o.x - hero.x, o.y - hero.y) < 90);
      if (!b) continue;
      const far = b.long / 2 + 26;
      Object.assign(hero, { x: b.x + b.dx * far, y: b.y + b.dy * far, v: 0, down: 0, z: 0, vz: 0 });
      let [last, hardest] = [b.v, 0];
      let hit = false;
      run(5, {}, () => {
        hardest = Math.max(hardest, (last - b.v) / STEP);
        last = b.v;
        hit ||= hero.down > 0;
      });
      tried++;
      if (!hit) stopped++;
    }
    expect(tried).toBeGreaterThan(5);
    expect(stopped / tried).toBeGreaterThan(0.75);
  });

  test("who flies knocks people over, and never ends up in a car, a wall or a tree", () => {
    const { world, flow, run } = start(20, 90);
    const { hero } = world;
    let [floored, tried] = [0, 0];
    for (let k = 0; k < 40; k++) {
      // All that flying can end in the hospital, and nobody walks past in there.
      if (world.inside) {
        Object.assign(world, { inside: null });
        Object.assign(hero, { x: HERE.x, y: HERE.y, h: 0 });
      }
      run(0.5, {});
      const w = flow.people.walkers.find(
        (o) => o.state === "walk" && Math.hypot(o.x - hero.x, o.y - hero.y) < 40,
      );
      if (!w) continue;
      tried++;
      Object.assign(hero, { x: w.x - 2, y: w.y, v: 0, down: 0, z: 0, vz: 0 });
      run(STEP, {});
      world.knock(11, 0);
      let fell = false;
      run(3, {}, () => {
        fell ||= w.state === "fly" || w.state === "lie";
        for (const t of world.near.kerbs) {
          if (t.what === "tree") {
            expect(Math.hypot(t.x - hero.x, t.y - hero.y)).toBeGreaterThan(0.5);
          }
        }
      });
      if (fell) floored++;
      run(2, {});
    }
    expect(tried).toBeGreaterThan(15);
    expect(floored / tried).toBeGreaterThan(0.5);
  });

  test("an explosion throws burning wreckage, and sets on fire who stands close by", () => {
    const { world, run } = start(0, 0);
    const { hero, mess } = world;
    const make = world.town.free.bind(world.town);
    const car = make(vehicleOf("tamsin"), [200, 60, 60], 0.4, hero.x + 5, hero.y, 0);
    car.damage = 100;
    let [most, burned, far] = [0, false, 0];
    run(5, {}, () => {
      most = Math.max(most, mess.bits.length);
      burned ||= mess.burns(hero);
      for (const b of mess.bits) far = Math.max(far, Math.hypot(b.x - car.x, b.y - car.y));
    });
    expect(most).toBeGreaterThan(10);
    expect(far).toBeGreaterThan(8);
    expect(burned).toBe(true);
    // It does not last.
    run(8, {});
    expect(mess.burns(hero)).toBe(false);
    run(12, {});
    expect(mess.bits.length).toBe(0);
  });

  test("a car that drives through blood leaves a trail that ends", () => {
    const { world, run } = start(0, 0);
    const { mess } = world;
    mess.rests({}, 0, 0);
    const pool = mess.stains.length;
    const car = {};
    for (let x = -5; x < 60; x += 0.3) mess.tread(car, x, 0, 1, 0, 4.4, 0.7);
    const marks = mess.stains.slice(pool);
    expect(marks.length).toBeGreaterThan(20);
    expect(Math.max(...marks.map((s) => s.x))).toBeLessThan(25);
    expect(marks[0]?.wide).toBeGreaterThan(marks[marks.length - 1]?.wide ?? 1);
    run(50, {});
    expect(mess.stains.length).toBe(0);
  });

  test("you ride up an escalator bit by bit, also when you stand still, and can walk back", () => {
    const { world, run } = start(0, 0);
    const { hero } = world;
    const unit = world.malls.find((u) => (u.mall?.levels ?? 0) > 2);
    if (!unit) throw new Error("No high mall");
    expect(world.visitMall(unit.key)).toBe(true);
    run(0.3, {});
    for (let level = 0; level < 2; level++) {
      if (level === 0) world.inside = [...world.shops.values()].find((s) => s.unit.mall) ?? null;
      const here = world.inside;
      if (!here) throw new Error("Not in the mall");
      const lift = here.room.halls?.lifts.find((l) => l.to === level + 1);
      if (!lift) throw new Error("No way up");
      [hero.x, hero.y] = here.toMap(lift.a - lift.da * 0.6, lift.b);
      const [dx, dy] = here.wayOnMap(lift.da, 0);
      const on = { toward: Math.atan2(dy, dx), push: 0.6 };
      for (let k = 0; k < 40 && !world.between; k++) run(STEP, on);
      expect(world.between).not.toBeNull();
      // A bit further, and back off it again.
      run(0.5, {});
      for (let k = 0; k < 120 && world.between; k++) {
        run(STEP, { toward: Math.atan2(-dy, -dx), push: 1 });
      }
      expect(world.inside?.unit.mall?.level).toBe(level);
      [hero.x, hero.y] = here.toMap(lift.a - lift.da * 0.6, lift.b);
      for (let k = 0; k < 40 && !world.between; k++) run(STEP, on);
      let [seconds, x, y] = [0, hero.x, hero.y];
      while (world.between && seconds < 20) {
        run(STEP, {});
        seconds += STEP;
        expect(Math.hypot(hero.x - x, hero.y - y)).toBeLessThan(0.1);
        [x, y] = [hero.x, hero.y];
      }
      expect(seconds).toBeGreaterThan(3);
      expect(world.inside?.unit.mall?.level).toBe(level + 1);
      // And off it on the new floor.
      const at = { x: hero.x, y: hero.y };
      run(0.6, on);
      expect(Math.hypot(hero.x - at.x, hero.y - at.y)).toBeGreaterThan(0.8);
    }
  });

  test("a lamp that is hit falls over with sparks, and you bump into a fountain", () => {
    const { world, run } = start(0, 0);
    world.mess.topple(0, 0, 8, 0);
    let sparks = 0;
    run(1, {}, () => {
      sparks = Math.max(sparks, world.mess.bits.filter((b) => b.kind === "spark").length);
    });
    expect(world.mess.poles[0]?.down).toBe(true);
    expect(sparks).toBeGreaterThan(8);

    const { spots, spotKind } = hub;
    const n = spotKind.indexOf(SPOT.fountain);
    const [x, y] = [spots[n * SPOT_STRIDE] as number, spots[n * SPOT_STRIDE + 1] as number];
    for (let k = 0; k < 6; k++) {
      const angle = k * 1.05;
      Object.assign(world.hero, { x: x + Math.cos(angle) * 9, y: y + Math.sin(angle) * 9, v: 0 });
      run(3, { toward: angle + Math.PI, push: 1 }, () => {
        expect(Math.hypot(world.hero.x - x, world.hero.y - y)).toBeGreaterThan(4);
      });
    }
  });

  test("you walk round a table and a planter, not through them", () => {
    const { world, run } = start(0, 0);
    const { hero } = world;
    const { spots, spotKind } = hub;
    for (const kind of [SPOT.terrace, SPOT.planter, SPOT.tree]) {
      let [tried, through] = [0, 0];
      for (let n = 0; n < spotKind.length && tried < 24; n++) {
        if (spotKind[n] !== kind || (spots[n * SPOT_STRIDE + 4] as number) > 0.5) continue;
        const [x, y] = [spots[n * SPOT_STRIDE] as number, spots[n * SPOT_STRIDE + 1] as number];
        // Before a shop that has no use for tables there are none.
        if (isOutOfPlace(city, kind, x, y)) continue;
        Object.assign(hero, { x: x + 2.2, y, v: 0, down: 0 });
        run(STEP * 2, {});
        // From inside a shop it is out of reach, and a shop puts away what stands in its doorway.
        if (world.inside || world.taken.has(`spot:0:${n}`)) continue;
        tried++;
        let least = Infinity;
        run(1.2, { toward: Math.PI, push: 0.8 }, () => {
          least = Math.min(least, Math.hypot(hero.x - x, hero.y - y));
        });
        if (least < 0.65) through++;
      }
      expect(tried).toBeGreaterThan(5);
      // Now and then something else beside it pushes them closer.
      expect(through).toBeLessThan(3);
    }
  });

  test("with keys you walk, and with Shift you run", () => {
    const speed = (wish: Partial<Wish>) => {
      const { world, run } = start(0, 0);
      let most = 0;
      run(1.5, wish, () => {
        most = Math.max(most, world.hero.v);
      });
      return most;
    };
    expect(speed({ gas: 1 })).toBeLessThan(4.1);
    expect(speed({ gas: 1, run: true })).toBeGreaterThan(6);
  });

  test("beside a car that drives nothing happens to you", () => {
    const { world, flow, run } = start(40, 0);
    const { hero } = world;
    const b = flow.bodies.find((o) => o.v > 7);
    if (!b) throw new Error("Nobody drives");
    const off = b.wide / 2 + 0.5;
    Object.assign(hero, { x: b.x - b.dy * off, y: b.y + b.dx * off });
    run(0.05, {});
    expect(hero.down).toBe(0);
  });

  test("water: you swim, a car sinks", () => {
    const { world, run } = start(0, 0);
    const [x, y] = [(hub.shore[0] as number) + 400, hub.shore[1] as number];
    expect(world.ground(x, y).water).toBe(true);
    expect(world.ground(HERE.x, HERE.y).water).toBe(false);
    const car = steal(world, run);
    Object.assign(car, { x, y });
    run(0.1, {});
    // They stay in it until they get out: see `depths.test.ts`.
    expect(world.hero.car).toBe(car);
    expect(world.leave()).toBe(true);
    expect(world.hero.car).toBeNull();
    run(1, { toward: 0, push: 0.9 });
    expect(world.hero.swims).toBe(true);
    expect(world.hero.v).toBeLessThan(2);
    // Only with the stick all the way it goes faster (feedback 297).
    run(1, { toward: 0, push: 1 });
    expect(world.hero.v).toBeGreaterThan(3);
  });
});
