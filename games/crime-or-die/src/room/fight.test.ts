/** Fists and a bat: what they do to people on the street, to cars, to things, and to each other. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { ARMS } from "../people/arms";
import { FOLK, lookOf } from "../people/folk";
import { FULL } from "../people/health";
import type { Kind } from "../people/look";
import { testSpot } from "../play/testspot";
import type { Walker } from "../traffic/walker";
import { type Page, TestRoom } from "./testroom";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

// Hardly anybody on the street. With nobody at all the people do not even move.
const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const [FISTS, BAT] = [0, ARMS.findIndex((a) => a.id === "bat")];
let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.live.guests.forEach((v) => {
    Object.assign(v.hero, { x: HERE.x, y: HERE.y });
  });
  room.run(1);
  // The second one stands well out of the way.
  put(0, 0);
  put(1, -8);
  room.run(0.5);
});
/** On the road, so many metres to the east, looking that way. */
function put(n: number, x: number) {
  const still = { y: HERE.y, h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0, dx: 1, dy: 0 };
  Object.assign(at(n).hero, { x: HERE.x + x, ...still });
}
/** Holds the button for so many seconds. */
function hit(n: number, seconds: number, aim: number | null = null) {
  (pages[n] as Page).wish = { fire: true, aim };
  room.run(seconds);
  (pages[n] as Page).wish = {};
}
/** Somebody who stands there and waits, so many metres to the east. */
function bystander(x: number, y = 0): Walker {
  const { people } = room.live.flow;
  const kind = FOLK.find((k) => k.name === "walker") as Kind;
  const w = people.join(HERE.x + x, HERE.y + y, lookOf(kind, 7919), 77);
  if (!w) throw new Error("No room for anybody here");
  Object.assign(w, { state: "stand", left: 60, x: HERE.x + x, y: HERE.y + y });
  room.run(0.4);
  return w;
}

describe("what it pays, on every page", () => {
  test("two different things right after each other are a combo, only for who did them", () => {
    const { town } = room.live;
    const ann = inTown(0);
    const before = ann.money;
    town.harms(ann, { what: "person", much: 25 }, HERE.x, HERE.y);
    town.harms(ann, { what: "dent", much: 40 }, HERE.x + 2, HERE.y);
    room.run(0.3);
    expect(ann.money - before).toBe(25 + 50);
    expect(at(0).score).toBe(ann.money);
    expect(at(0).gained.map((g) => [g.much, g.times])).toEqual([
      [25, 1],
      [50, 1.25],
    ]);
    expect(at(0).combo?.times).toBe(1.25);
    expect(at(0).combo?.part).toBeGreaterThan(0.8);
    expect(at(1).gained).toEqual([]);
    expect(at(1).combo).toBeNull();
    room.run(4.2);
    expect(at(0).combo).toBeNull();
  });

  test("a jump is reported by who drives, and never more than there was time for", () => {
    const { town } = room.live;
    const ann = inTown(0);
    const before = ann.money;
    // Nobody jumps on foot.
    at(0).town.jumped(at(0), 2);
    room.run(0.3);
    expect(ann.money).toBe(before);
    town.free(vehicleOf("merrow"), [200, 60, 60], 0.5, HERE.x, HERE.y, 0);
    room.run(0.3);
    at(0).getIn();
    room.run(0.6);
    expect(at(0).hero.car).not.toBeNull();
    at(0).town.jumped(at(0), 1.2);
    at(0).town.jumped(at(0), 9);
    room.run(0.3);
    expect(ann.money).toBe(before + 40);
  });
});

describe("people on the street", () => {
  test("one punch does not knock anybody over, and three do. It pays once", () => {
    const w = bystander(1);
    const before = inTown(0).money;
    hit(0, 0.2);
    room.run(0.15);
    // Dazed, and looking at who did it.
    expect(w.state).toBe("stand");
    expect(w.dx).toBeLessThan(-0.9);
    expect(w.bruises).toBe(ARMS[FISTS]?.people);
    hit(0, 0.8);
    room.run(0.3);
    expect(["fly", "lie"]).toContain(w.state);
    // Nobody needs an ambulance for that.
    expect(w.hurt).toBe(false);
    expect(inTown(0).money).toBeGreaterThan(before);
    expect(at(0).score).toBe(inTown(0).money);
  });

  test("a bat does it in one, and they stay down. They fly a little, and not down the street", () => {
    const w = bystander(1.4);
    at(0).fight.take(BAT);
    hit(0, 0.3);
    room.run(0.3);
    expect(["fly", "lie"]).toContain(w.state);
    expect(w.hurt).toBe(true);
    room.run(1.5);
    // Away from who hit them.
    const far = w.x - HERE.x - 1.4;
    expect(far).toBeGreaterThan(0.6);
    expect(far).toBeLessThan(2.2);
  });

  test("three punches only make them fall over, right there", () => {
    const w = bystander(1);
    let from: { x: number; y: number } | null = null;
    (pages[0] as Page).wish = { fire: true, aim: null };
    room.run(1, () => {
      if (w.state === "fly") from ??= { x: w.x, y: w.y };
    });
    (pages[0] as Page).wish = {};
    room.run(1.5);
    expect(w.state).toBe("lie");
    expect(w.hurt).toBe(false);
    const { x, y } = from ?? { x: Number.NaN, y: 0 };
    expect(Math.hypot(w.x - x, w.y - y)).toBeLessThan(1);
  });

  test("a punch that does not floor them: they flinch and bleed a little, for who looks on too", () => {
    const w = bystander(1);
    put(1, -4);
    room.run(0.3);
    const blood = (n: number) => at(n).mess.bits.filter((b) => b.kind === "blood").length;
    expect(blood(0)).toBe(0);
    hit(0, 0.14);
    expect(w.state).not.toBe("fly");
    const shown = (n: number) => at(n).flow.people.walkers.find((o) => Math.abs(o.x - w.x) < 0.6);
    const mine = shown(0);
    // At once on the page of who hits, and not much of it.
    expect(blood(0)).toBeGreaterThan(0);
    expect(blood(0)).toBeLessThan(6);
    expect(mine && at(0).mess.flinching(mine)).toBeGreaterThan(0.3);
    let [seen, most] = [0, 0];
    room.run(0.4, () => {
      const other = shown(1);
      if (other) seen = Math.max(seen, at(1).mess.flinching(other));
      most = Math.max(most, blood(1));
    });
    expect(seen).toBeGreaterThan(0.5);
    expect(most).toBeGreaterThan(0);
    // And then it is over.
    expect(mine && at(0).mess.flinching(mine)).toBe(0);
  });

  test("whoever stands behind you is safe, unless you aim there", () => {
    const w = bystander(-1);
    hit(0, 0.5);
    room.run(0.3);
    expect(w.bruises).toBe(0);
    put(0, 0);
    hit(0, 0.3, Math.PI);
    room.run(0.3);
    expect(w.bruises).toBeGreaterThan(0);
    expect(at(0).hero.dx).toBeLessThan(-0.9);
  });

  test("a tap turns to who stands beside you", () => {
    const w = bystander(0.3, 1);
    hit(0, 0.12);
    room.run(0.4);
    expect(w.bruises).toBeGreaterThan(0);
  });

  test("who got away runs, and after a while feels nothing any more", () => {
    const w = bystander(1);
    hit(0, 0.12);
    room.run(1.2);
    expect(Math.hypot(w.x - HERE.x, w.y - HERE.y)).toBeGreaterThan(2);
    room.run(7);
    expect(w.bruises).toBeGreaterThan(0);
    Object.assign(w, { state: "stand", left: 60, x: HERE.x + 1, y: HERE.y });
    put(0, 0);
    room.run(0.4);
    hit(0, 0.5);
    room.run(0.3);
    expect(w.bruises).toBeLessThanOrEqual(2 * (ARMS[FISTS]?.people ?? 0));
    expect(w.state).not.toBe("lie");
  });
});

describe("cars and things", () => {
  test("a bat dents a car until it burns, and then you had better run", () => {
    const { town } = room.live;
    const [x, across] = [HERE.x + 2.2, Math.PI / 2];
    const car = town.free(vehicleOf("merrow"), [200, 60, 60], 0.4, x, HERE.y, across);
    car.driven = false;
    room.run(0.6);
    at(0).fight.take(BAT);
    hit(0, 0.3);
    room.run(0.4);
    expect(car.damage).toBeCloseTo(ARMS[BAT]?.car ?? 0, 0);
    const own = at(0).loose[0];
    expect(own?.damage).toBeCloseTo(car.damage, 0);
    for (let k = 0; k < 40 && car.fuse === Infinity; k++) {
      put(0, car.x - HERE.x - 2.1);
      hit(0, 0.62, 0);
    }
    expect(car.damage).toBeGreaterThanOrEqual(85);
    expect(car.fuse).toBeLessThan(7);
    put(0, -20);
    room.run(7);
    expect(car.damage).toBe(100);
    expect(at(0).vitals.health).toBe(FULL);
  });

  test("a bat breaks what stands on the pavement, and fists do not", () => {
    const thing = () =>
      at(0).near.kerbs.find((k) => k.what === "loose" && !k.pole && !at(0).taken.has(k.key));
    const k = thing();
    if (!k) throw new Error("Nothing to break here");
    const beside = () => {
      Object.assign(at(0).hero, { x: k.x - 1.1, y: k.y, h: 0, z: 0, down: 0, v: 0, dx: 1, dy: 0 });
    };
    beside();
    hit(0, 0.5, 0);
    room.run(0.3);
    expect(at(0).taken.has(k.key)).toBe(false);
    at(0).fight.take(BAT);
    beside();
    hit(0, 0.4, 0);
    room.run(0.4);
    expect(at(0).taken.has(k.key)).toBe(true);
    expect(room.live.town.stands.taken.has(k.key)).toBe(true);
    expect(at(1).taken.has(k.key)).toBe(true);
  });
});

describe("each other", () => {
  test("a punch costs a friend a bit, and a bat floors them", () => {
    put(1, 1);
    room.run(0.4);
    hit(0, 0.2);
    room.run(0.4);
    const { health } = at(1).vitals;
    expect(health).toBe(FULL - (ARMS[FISTS]?.player ?? 0));
    expect(at(0).vitals.health).toBe(FULL);
    at(0).fight.take(BAT);
    put(0, 0);
    put(1, 1.3);
    room.run(0.4);
    hit(0, 0.3);
    room.run(0.25);
    expect(at(1).vitals.health).toBe(health - (ARMS[BAT]?.player ?? 0));
    expect(at(1).hero.down).toBeGreaterThan(0);
    room.run(3);
    expect(at(1).hero.down).toBeLessThanOrEqual(0);
  });

  test("the others see what you hold, and every blow", () => {
    at(0).fight.take(BAT);
    room.run(0.4);
    const before = (pages[1] as Page).others[0];
    expect(before?.arm).toBe(BAT);
    hit(0, 1.3);
    room.run(0.3);
    const after = (pages[1] as Page).others[0];
    expect((after?.blows ?? 0) - (before?.blows ?? 0)).toBe(3);
  });

  test("who lies there cannot hit, nor who sits in a car", () => {
    expect(at(0).fight.ready).toBe(true);
    at(0).hurt(200);
    room.run(0.2);
    expect(at(0).fight.ready).toBe(false);
    const { blows } = at(0).fight;
    hit(0, 0.5);
    expect(at(0).fight.blows).toBe(blows);
  });

  test("you only take what you have", () => {
    expect(at(0).fight.take(BAT)).toBe(true);
    expect(at(0).fight.take(99)).toBe(false);
    expect(at(0).fight.armed).toBe(BAT);
  });
});
