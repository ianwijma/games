/** A job of the whole group in a room: what the page of each of them sees and does, and whose money it is (feedback 210). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { actionsOf, wanted } from "../../play/actions";
import type { Loose } from "../../play/loose";
import { type Page, TestRoom } from "../../room/testroom";
import { roomOf } from "../../shops/floors";
import type { Depot } from "../../shops/roomparts";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import { warehousesOf } from "../../shops/warehouse";
import type { JobId } from "./types";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const settings = {
  ...{ ...defaults(), traffic: 0, walkers: 0, railway: false },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);

let room: TestRoom;
let a: Page;
let b: Page;
let c: Page;
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
const visitor = (p: Page) => {
  const v = room.live.guests.get(p.id);
  if (!v) throw new Error(`${p.id} is not here`);
  return v;
};
const jobs = () => room.live.town.systems.jobs;
const vanOf = () => room.live.town.loose.find((o) => jobs().has(o)) as Loose;
/** Two behind the van, side by side, and nobody hurts them. */
function behind(van: Loose, far = 0.8) {
  [a, b].forEach((p, k) => {
    const back = van.long / 2 + far;
    const [cos, sin] = [Math.cos(van.dir), Math.sin(van.dir)];
    const side = (k - 0.5) * 0.9;
    const [x, y] = [van.x - cos * back - sin * side, van.y - sin * back + cos * side];
    Object.assign(p.me.hero, { x, y, ...still });
    p.me.vitals.health = 100;
  });
}

const begin = (id: JobId) => {
  room = new TestRoom(city, settings, 3, 0.06);
  [a, b, c] = room.pages as [Page, Page, Page];
  room.live.town.police.strength = "off";
  room.run(1);
  for (const p of [a, b]) expect(jobs().join(visitor(p), id)).toBe(true);
  expect(jobs().go(visitor(a))).toBe(true);
  room.run(0.5);
};

/** The van stands, its guards are gone, and both hold on to the door until it is open. */
function opens(): Loose {
  const van = vanOf();
  van.damage = 50;
  // Without an engine it brakes, and its guards get out once it stands.
  room.run(1.8, () => behind(van));
  expect(jobs().now?.step).toBe("open");
  room.run(0.5, () => behind(van));
  for (const w of room.live.flow.people.walkers) if (w.hired) w.hurt = true;
  for (const p of [a, b]) {
    expect(p.me.job?.can).toBe("work");
    p.wish = { help: true };
  }
  room.run(2, () => behind(van));
  expect(a.me.works).toBe(true);
  expect(a.me.job?.part).toBeGreaterThan(0.2);
  room.run(3.5, () => behind(van));
  for (const p of [a, b]) p.wish = {};
  room.run(0.4, () => behind(van));
  return van;
}

describe("a drug warehouse in a room", () => {
  test("two open its big door from inside, and carry the first sack out of a pile", () => {
    begin("snow-day");
    const [, x, y] = a.me.job?.marks.find(([what]) => what === "place") ?? ["", 0, 0];
    const far = (u: Unit) => Math.hypot(u.x - x, u.y - y);
    const [hall] = [...warehousesOf(city)].sort((p, q) => far(p) - far(q)) as [Unit];
    const depot = roomOf(hall).halls?.depot as Depot;
    /** On foot in there, as their own page has it. */
    const stands = (p: Page, at: number, deep: number) => {
      const [px, py] = onMapOf(hall, at, deep);
      Object.assign(p.me.hero, { x: px, y: py, ...still });
      p.me.inside = p.me.shops.get(hall.key) ?? null;
      p.me.vitals.health = 100;
    };
    const { chain } = depot;
    const there = () => {
      stands(a, chain.a - 0.4, chain.b);
      stands(b, chain.a + 0.4, chain.b);
    };
    room.run(1.2, there);
    for (const w of room.live.flow.people.walkers) if (w.hired) w.hurt = true;
    expect(a.me.inside?.unit.key).toBe(hall.key);
    expect(a.me.job).toMatchObject({ can: "work", work: "open the big door" });
    // The usual way to open it is not there now.
    expect(a.me.gateHere()).toBeNull();
    for (const p of [a, b]) p.wish = { help: true };
    room.run(5, there);
    for (const p of [a, b]) p.wish = {};
    room.run(0.4, there);
    expect(jobs().now?.step).toBe("load");
    for (const p of [a, b, c]) {
      const { stands: own } = p.me.town;
      const shut = own.roomIn(hall).pieces.filter((o) => o.gate && !own.taken.has(o.key));
      expect(shut, p.id).toHaveLength(0);
    }
    // Only who is in the crew hears where the sacks are.
    expect(c.me.job).toBeNull();
    const [px, py] = a.me.job?.piles[0] ?? [0, 0];
    const at = inUnit(hall, px, py);
    const count = () => (a.me.job?.piles ?? []).reduce((n, [, , many]) => n + many, 0);
    const before = count();
    room.run(0.5, () => stands(b, at.a, at.b - 0.8));
    expect(wanted(actionsOf(b.me))?.label).toBe("Take a sack");
    wanted(actionsOf(b.me))?.act();
    expect(b.me.hauls).toBe(true);
    room.run(0.6, () => stands(b, at.a, at.b - 0.8));
    expect(count()).toBe(before - 1);
    expect(a.others[1]?.state).toBe("hauls");
  });
});

describe("a cash van in a room", () => {
  beforeEach(() => begin("slow-money"));

  test("only the crew sees where it is, and nobody gets in", () => {
    const van = vanOf();
    for (const p of [a, b]) {
      const [what, x, y] = p.me.job?.marks[0] ?? ["none", 0, 0];
      expect(what).toBe("goal");
      expect(Math.hypot(x - van.x, y - van.y)).toBeLessThan(8);
    }
    expect(c.me.job).toBeNull();
    van.damage = 50;
    room.run(1, () => behind(van, 4));
    const own = a.me.loose.find((o) => o.vehicle.name === "vaultline") as Loose;
    expect(own).toBeDefined();
    expect(a.me.town.hasSeat(own)).toBe(false);
  });

  test("they open it, carry a sack to a car, and both are paid at the chop shop", () => {
    const van = opens();
    expect(a.me.job?.can).toBe("take");
    expect(wanted(actionsOf(a.me))?.label).toBe("Take a sack");
    wanted(actionsOf(a.me))?.act();
    // At once in their own hands, and a moment later for the others.
    expect(a.me.hauls).toBe(true);
    room.run(0.6, () => behind(van));
    expect(a.me.job?.carries).toBe(true);
    expect(b.others[0]?.state).toBe("hauls");
    expect(c.others[0]?.state).toBe("hauls");
    // It is on their back, so they can run and hit with it (row 404).
    a.wish = { push: 1, toward: 0, run: true };
    room.run(0.8);
    expect(a.me.hero.v).toBeGreaterThan(5);
    a.wish = { fire: true, tap: true };
    room.run(0.1);
    expect(a.me.fight.blow).not.toBeNull();
    a.wish = {};
    expect(a.me.job?.carries).toBe(true);

    const { town } = room.live;
    const [, px, py] = a.me.job?.marks.find(([what]) => what === "drop") ?? ["", 0, 0];
    const car = town.free(vehicleOf("merrow"), [0, 0, 200], 0.5, van.x + 30, van.y + 30, 0);
    car.driven = false;
    const beside = { x: car.x, y: car.y + car.wide / 2 + 0.6, ...still };
    room.run(1, () => Object.assign(a.me.hero, beside));
    expect(a.me.job?.can).toBe("load");
    expect(wanted(actionsOf(a.me))?.label).toBe(`Put it in the ${vehicleOf("merrow").label}`);
    wanted(actionsOf(a.me))?.act();
    room.run(0.5, () => Object.assign(a.me.hero, beside));
    expect(a.me.job).toMatchObject({ carries: false, loaded: 1 });
    const before = [a, b, c].map((p) => p.me.score);
    a.me.use();
    room.run(0.6);
    expect(a.me.hero.car).not.toBeNull();
    room.run(3, () => {
      const own = a.me.hero.car;
      if (own) Object.assign(own, { x: px, y: py, vx: 0, vy: 0, spin: 0 });
    });
    const { brought, each } = jobs().now ?? { brought: 0, each: 0 };
    expect(brought).toBe(1);
    expect(each).toBeGreaterThan(0);
    const now = [a, b, c].map((p, k) => p.me.score - (before[k] ?? 0));
    expect(now).toEqual([each, each, 0]);
  });

  test("whoever leaves the city drops what they carry, and the other goes on", () => {
    const van = opens();
    b.me.handles();
    room.run(0.5, () => behind(van));
    expect(b.me.job?.carries).toBe(true);
    room.live.leave("p1");
    room.run(0.5, () => behind(van));
    expect(jobs().now?.crew).toEqual(["p0"]);
    expect(a.me.job?.lies).toHaveLength(1);
  });
});
