/** Several players in one city when a connection breaks, and when the owner's page loads again. See `room.test.ts`. */
import { describe, expect, test, vi } from "vitest";
import { hang } from "../drive/car";
import type { Loose } from "../play/world";
import type { SavedCar } from "./saved";
import type { Page } from "./testroom";
import { packSeats, parseControls } from "./wire";
import { put, there, steal, at, onOneRoad } from "./testtogether";


vi.setConfig({ testTimeout: 60_000 });

const { HERE, open } = onOneRoad();

describe("when a connection breaks", () => {
  test("what you did just before it still counts, once", () => {
    const room = open(2, 0.05, true);
    const [, b] = room.pages as [Page, Page];
    room.lose(b, 1, () => b.mirror.pay(40));
    room.run(1);
    expect(room.live.guests.get("p1")?.money).toBe(210);
    expect(b.me.score).toBe(210);
  });

  test("you still sit in the same car, and it is there only once", () => {
    const room = open(2, 0.05, true);
    const [, b] = room.pages as [Page, Page];
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    const mine = steal(room, b, car);
    room.run(0.5);
    room.lose(b, 1);
    room.run(1);
    expect(b.me.hero.car).toBe(mine);
    expect(room.live.guests.get("p1")?.hero.car).toBe(car);
    const same = b.me.loose.filter((c) => at(c, mine) < 4);
    expect(same.length).toBe(1);
    // And they can still get out of it.
    expect(b.me.use()).toBe(true);
    room.run(0.8);
    expect(room.live.guests.get("p1")?.hero.car).toBeNull();
    expect(b.me.hero.car).toBeNull();
  });

  test("the owner's page reloads: the save is true for everybody", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    const [before, after] = b.me.near.kerbs.filter((k) => k.what === "loose");
    if (!before || !after) throw new Error("Nothing on the pavement here");
    room.live.town.stands.take(before.key, before.x, before.y);
    room.run(0.6);
    const saved = room.save();
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    steal(room, b, car);
    room.live.town.stands.take(after.key, after.x, after.y);
    room.run(2);
    for (const p of room.pages) expect(p.me.taken.has(after.key)).toBe(true);

    room.reload(saved);
    // The first car of the new city has the number that theirs had.
    const other = put(room, "tamsin", HERE.x + 14, HERE.y - 1);
    expect(other.id).toBe(car.id);
    room.run(1.5);
    for (const p of room.pages) {
      expect(p.me.taken.has(before.key)).toBe(true);
      expect(p.me.taken.has(after.key)).toBe(false);
      expect(p.me.near.kerbs.some((k) => k.key === after.key)).toBe(true);
    }
    // Their car was not in the save, so they stand on the street, and can take another one.
    expect(b.me.hero.car).toBeNull();
    expect(there(b, other).vehicle.name).toBe("tamsin");
    // The clock went back, and still everybody can move.
    const { x } = b.me.hero;
    b.wish = { toward: 0, push: 0.6 };
    room.run(1);
    b.wish = {};
    expect(b.me.hero.x - x).toBeGreaterThan(2);
    steal(room, b, other);
    room.run(0.5);
    expect(room.live.guests.get("p1")?.hero.car).toBe(other);
  });

  test("the owner's page reloads: everybody who drove a car still drives it", () => {
    const room = open(3, 0.05, true);
    const [first, b] = room.pages as [Page, Page];
    // The numbers of the reports go up before the save, so they do not fit the new city.
    for (let k = 0; k < 5; k++) b.mirror.pay(1);
    const cars = [first, b].map((p, i) => {
      const car = put(room, "merrow", HERE.x + 3 + i * 9, HERE.y - 1);
      room.run(0.6);
      steal(room, p, car);
      return car;
    });
    room.run(0.5);
    const saved = room.save();
    const mine = b.me.hero.car as Loose;
    b.wish = { gas: 1 };
    room.run(1.5);
    b.wish = {};
    const { x } = mine;
    room.reload(saved);
    room.run(1);
    // What rolls is a bit further on their own page. Standing still there is no difference.
    Object.assign(mine, { vx: 0, vy: 0 });
    room.run(0.5);
    const a = room.pages[0] as Page;
    expect(a).not.toBe(first);
    [a, b].forEach((p, i) => {
      const own = room.live.guests.get(p.id)?.hero.car;
      expect(own?.id, `${p.id} drives`).toBe(cars[i]?.id);
      expect(p.me.hero.car, `${p.id} sits in it`).not.toBeNull();
      expect(at(p.me.hero.car as Loose, own as Loose)).toBeLessThan(0.5);
    });
    // The guest never stopped: the town took over where they are now.
    expect(b.me.hero.car).toBe(mine);
    expect(mine.x).toBeGreaterThan(x - 0.5);
    // Nothing is there twice. A bus can have run into one of them.
    const same = (c: Loose) => c.vehicle.name === "merrow";
    for (const list of [room.live.town.loose, a.me.loose, b.me.loose]) {
      expect(list.filter(same).length).toBe(2);
    }
    // And they can still drive off and get out.
    a.wish = { gas: 1 };
    room.run(1);
    a.wish = { brake: 1 };
    room.run(1);
    a.wish = {};
    Object.assign(a.me.hero.car as Loose, { vx: 0, vy: 0 });
    expect(a.me.use()).toBe(true);
    room.run(0.8);
    expect(room.live.guests.get("p0")?.hero.car).toBeNull();
    expect(a.me.hero.car).toBeNull();
  });

  test("the owner's page reloads: who changed cars after the save stands on the street", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    const old = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    steal(room, b, old);
    room.run(0.5);
    const saved = room.save();
    expect(b.me.use()).toBe(true);
    room.run(0.5);
    const next = put(room, "tamsin", HERE.x + 14, HERE.y - 1);
    room.run(0.6);
    steal(room, b, next);
    room.run(0.5);
    room.reload(saved);
    room.run(1.5);
    // The town thought they still sat in the old one. Their own page knows better.
    expect(b.me.hero.car).toBeNull();
    expect(room.live.guests.get("p1")?.hero.car).toBeNull();
    const again = room.live.town.loose.find((c) => c.id === old.id) as Loose;
    expect(at(there(b, again), again)).toBeLessThan(0.5);
    steal(room, b, again);
    room.run(0.5);
    expect(room.live.guests.get("p1")?.hero.car).toBe(again);
  });

  test("the owner's page reloads: old news that comes in late does not swallow what is new", () => {
    const room = open(2, 0.05, true);
    const b = room.pages[1] as Page;
    for (let k = 0; k < 30; k++) b.mirror.pay(1);
    room.run(0.6);
    const car = put(room, "merrow", HERE.x + 3, HERE.y - 1);
    room.run(0.6);
    const saved = room.save();
    // On its way when the owner's page goes.
    b.mirror.pay(1);
    const late = parseControls(JSON.parse(JSON.stringify(b.controls())));
    room.reload(saved);
    // The new town says that it knows of nothing yet, and only then the old news comes in.
    const first = room.live.message("p1") as string;
    room.live.step([{ id: "p1", controls: late }]);
    b.hears(room.live.time, room.local, first, packSeats([]), []);
    const { money } = room.live.guests.get("p1") as { money: number };
    b.mirror.pay(50);
    room.run(0.6);
    expect(room.live.guests.get("p1")?.money).toBe(money - 50);
    const again = room.live.town.loose.find((c) => c.id === car.id) as Loose;
    steal(room, b, again);
    room.run(0.6);
    expect(room.live.guests.get("p1")?.hero.car).toBe(again);
    expect(b.me.hero.car).not.toBeNull();
  });

  test("the owner's page reloads: a stolen bus does not drive in the timetable as well", () => {
    const room = open(1, 0, true);
    const { flow, town } = room.live;
    const bus = flow.bodies.find((o) => o.service && o.vehicle);
    if (!bus?.service) throw new Error("No bus here");
    const [service, number] = [bus.service.id, bus.number];
    town.outOfTraffic(bus);
    room.run(0.5);
    expect(flow.missing(service, number)).toBe(true);
    room.reload(room.save());
    room.run(1);
    expect(room.live.flow.missing(service, number)).toBe(true);
    const twins = room.live.flow.bodies.filter(
      (o) => o.service?.id === service && o.number === number,
    );
    expect(twins).toEqual([]);
  });

  test("loose cars, wrecks and trailers come back from a save as they were", () => {
    const room = open(1, 0, true);
    const { town } = room.live;
    const parked = room.live.guests.get("p0")?.near.kerbs.find((k) => k.what === "car");
    const taken = parked && town.unpark(parked);
    const dented = put(room, "tamsin", HERE.x + 14, HERE.y - 7, 0.4);
    Object.assign(dented, { damage: 42, mends: 3 });
    const wreck = put(room, "merrow", HERE.x + 22, HERE.y - 7);
    Object.assign(wreck, { damage: 100, fuse: -2 });
    const lorry = put(room, "goliard", HERE.x + 40, HERE.y);
    hang(lorry, "tank", 0.2);
    const other = put(room, "goliard", HERE.x + 70, HERE.y);
    hang(other, "box", 0);
    expect(town.uncouple(other)).toBe(true);
    const saved = room.save();
    room.reload(saved);
    const { loose, trailers, systems, stands } = room.live.town;
    const like = ({ id, vehicle, colour, dice, damage, mends }: Loose) => ({
      ...{ id, colour, dice, damage, mends },
      name: vehicle.name,
    });
    for (const car of [taken, dented, wreck, lorry, other]) {
      if (!car) continue;
      const again = loose.find((c) => c.id === car.id) as Loose;
      expect(like(again)).toEqual(like(car));
      expect(at(again, car)).toBeLessThan(0.02);
      expect(again.dir).toBeCloseTo(car.dir, 1);
      expect(again.trailer?.kind).toBe(car.trailer?.kind);
    }
    if (taken) expect(stands.taken.has(taken.from)).toBe(true);
    expect(trailers.map((t) => t.kind)).toEqual(["box"]);
    // It still burns.
    expect(systems.fire.all.some((f) => f.car?.id === wreck.id)).toBe(true);
    // A new one never gets the number of one that is known somewhere.
    const ids = [...loose, ...trailers].map((c) => c.id);
    expect(ids).not.toContain(put(room, "merrow", HERE.x, HERE.y + 9).id);
    // Another version can have other cars. Those stay away, the rest comes.
    const [one, ...rest] = saved.cars;
    room.reload({ ...saved, cars: [{ ...(one as SavedCar), name: "hovercraft" }, ...rest] });
    expect(room.live.town.loose.length).toBe(rest.length);
  });
});
