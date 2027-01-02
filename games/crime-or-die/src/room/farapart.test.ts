/**
 * Players who are far from each other, in the city and in the jungle: the owner's device keeps up with eight of them, and who is in the city
 * does nothing for who is not. It counts plans and squares of trunks and never milliseconds, so it is the same on every machine. What it costs in
 * time: "Friends far apart" in docs/crime-or-die/lands.md.
 */
import { beforeAll, expect, test, vi } from "vitest";
import { vehicleOf } from "../drive/vehicles";
import { makeCity } from "../map/generate";
import { jungleBy, jungleMaker } from "../map/jungle/jungle";
import type { JunglePlan } from "../map/jungle/plan";
import type { Square } from "../map/land";
import { type KnownLand, landsOf } from "../map/lands";
import { withQuays } from "../map/quays";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { CLOSE } from "../play/nearby/close";
import { PLAIN, testSpot } from "../play/testspot";
import { LiveCity } from "./city";
import { TICK } from "./clock";
import { Page, TestRoom } from "./testroom";
import { pose } from "./testsea";
import { NEUTRAL } from "./wire";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 120_000 });

const small = { ...PLAIN, "island-count": 1, "hub-size": 2.5, traffic: 0, walkers: 0 };
const settings = { ...defaults(), ...small };
const PLAYERS = 8;
let raw: City;
let home: { x: number; y: number };
beforeAll(() => {
  raw = makeCity(settings);
  home = testSpot(raw);
});

/**
 * The city and its jungle as a device of its own has them, with what that device had to make of the jungle. A plan is kept by the name of its
 * land for all cities of a process, so here each device has another name for it.
 */
function device(name: string) {
  const city = withQuays(structuredClone(raw));
  const made = { plans: 0, squares: [] as string[] };
  const own = jungleBy(city);
  const land = landsOf(city).join(
    { ...own, key: `${own.key} ${name}` },
    {
      ...jungleMaker,
      plan(at) {
        made.plans++;
        return jungleMaker.plan(at);
      },
      trunks(at, plan, square: Square) {
        made.squares.push(`${square.i} ${square.j}`);
        return jungleMaker.trunks?.(at, plan as JunglePlan, square) ?? new Float64Array(0);
      },
    },
  );
  return { city, land, made };
}
/** A town for so many players, on the device of the owner. */
function townOn(city: City, ids: readonly string[]): LiveCity {
  const live = new LiveCity(city, settings, 100);
  live.seats = ids;
  for (const id of ids) live.join(id);
  return live;
}
/** Somewhere on the widest river. */
function onRiver({ land, plan }: KnownLand) {
  const { points } = (plan as JunglePlan).rivers;
  const at = (n: number) => points[60 * 3 + n] as number;
  return { x: land.middle.x + at(0), y: land.middle.y + at(1) };
}

test("everybody plays on where they are, and who is in the city does nothing for who is in the jungle", () => {
  // Two in the city and three in the jungle: every page more takes this test a second and a half.
  const room = new TestRoom(raw, settings, 5);
  const host = device("owner");
  const devices = room.pages.map(({ id }) => device(id));
  devices.forEach(({ city }, n) => {
    room.pages[n] = new Page(`p${n}`, city);
  });
  const { pages } = room;
  room.live = townOn(
    host.city,
    pages.map((p) => p.id),
  );
  const { middle } = host.land.land;
  const there = (x: number, y: number) => ({ x: middle.x + x, y: middle.y + y });
  const places: { at: { x: number; y: number }; drives?: string; jungle?: true }[] = [
    { at: home },
    { at: { x: home.x + 4, y: home.y } },
    { at: there(400, -4500), jungle: true },
    { at: there(4200, 900), drives: "merrow", jungle: true },
    { at: onRiver(device("river").land), drives: "splashback", jungle: true },
  ];
  room.run(0.5);
  places.forEach(({ at }, n) => {
    pages[n]?.me.send({ ...at, h: 0, z: 0 });
  });
  room.run(0.5);
  places.forEach(({ drives }, n) => {
    const { hero } = (pages[n] as Page).me;
    if (!drives) return;
    const car = room.live.town.free(vehicleOf(drives), [9, 9, 9], 0.4, hero.x + 1.6, hero.y, 0.6);
    car.driven = false;
  });
  room.run(0.5);
  places.forEach(({ drives }, n) => {
    if (drives) pages[n]?.me.use();
  });
  room.run(0.5);
  const from = pages.map(({ me }) => ({ x: me.hero.x, y: me.hero.y }));
  pages.forEach((p, n) => {
    p.wish = { toward: n * 0.7, push: 1 };
    p.bytes.length = 0;
  });
  room.run(3);
  // What sails would go on for a while, and the others see where it is later than who sails.
  for (const p of pages) {
    p.wish = {};
    if (p.me.hero.car) Object.assign(p.me.hero.car, { vx: 0, vy: 0, spin: 0 });
  }
  room.run(1);

  places.forEach(({ drives, jungle }, n) => {
    const { me, bytes, id } = pages[n] as Page;
    const { hero } = me;
    const guest = room.live.guests.get(id)?.hero;
    if (!guest) throw new Error(`${id} is gone`);
    const off = (o: { x: number; y: number } | null | undefined) =>
      Math.hypot((o?.x ?? Infinity) - hero.x, (o?.y ?? Infinity) - hero.y);
    expect(off(from[n]), id).toBeGreaterThan(5);
    expect([guest.swims, guest.car?.vehicle.name], id).toEqual([hero.swims, drives]);
    expect(off(guest), id).toBeLessThan(0.3);
    // The others have them there too, however far away they are themselves.
    for (const o of pages.filter((p) => p.id !== id)) {
      expect(off(o.others[n]), `${o.id} ${id}`).toBeLessThan(0.3);
    }
    // Nobody is near, so there is little to hear.
    if (jungle) expect(Math.max(...bytes), id).toBeLessThan(700);
    const { made } = devices[n] as ReturnType<typeof device>;
    expect([made.plans, made.squares.length > 0], id).toEqual(jungle ? [1, true] : [0, false]);
  });
  expect(host.made.plans).toBe(1);
});

test("the owner's device makes each square of trunks once, also for eight who race through the jungle", () => {
  const { city, land, made } = device("race");
  const other = device("compared");
  const ids = Array.from({ length: PLAYERS }, (_, n) => `p${n}`);
  const live = townOn(city, ids);
  const { middle } = land.land;
  /**
   * In circles of 120 m wide, faster than any car. So each comes by nine squares at most, again and again, and 72 together: fewer than the 96
   * that stay known. In a wider circle it makes some again, and that is fine.
   */
  const [ROUND, FAST] = [60, 60];
  const spot = (n: number, k: number) => {
    const turn = (n / PLAYERS) * Math.PI * 2;
    const on = (k * TICK * FAST) / ROUND;
    return {
      x: middle.x + Math.cos(turn) * 3500 + Math.cos(on) * ROUND,
      y: middle.y + Math.sin(turn) * 3500 + Math.sin(on) * ROUND,
    };
  };
  const around = (v: { near: { x: number; y: number; kerbs: readonly { key: string }[] } }) =>
    v.near.kerbs.map(({ key }) => key.slice(key.indexOf(":"))).sort();
  let trees = 0;
  const circle = Math.round((Math.PI * 2 * ROUND) / FAST / TICK);
  for (let k = 0; k < circle * 3; k++) {
    const before = made.squares.length;
    live.step(
      ids.map((id, n) => {
        const { x, y } = spot(n, k);
        return { id, controls: { ...NEUTRAL, p: pose({ x, y, state: "run", v: FAST }) } };
      }),
    );
    // Somebody looks 34 metres round them, so that is at most the four squares round one corner.
    expect(made.squares.length - before).toBeLessThanOrEqual(PLAYERS * 4);
    if (k % 25 !== 0) continue;
    for (const v of live.guests.values()) {
      const { x, y } = v.near;
      const own = other.land.trunksNear(x, y, CLOSE);
      expect(around(v)).toEqual(own.map(({ key }) => key.slice(key.indexOf(":"))).sort());
      trees += own.length;
    }
  }
  expect(trees).toBeGreaterThan(1000);
  expect(new Set(made.squares).size).toBe(made.squares.length);
  expect(made.plans).toBe(1);
});
