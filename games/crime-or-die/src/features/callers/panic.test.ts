/** Between the street and the shops in a room (feedback 342): who walks in, who runs out, and who calls the police. */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { Finder } from "../../map/finder";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { ARMS, NONE, numberOfArm } from "../../people/arms";
import { freeShops, outside } from "../../play/testshops";
import { PLAIN } from "../../play/testspot";
import { type Page, TestRoom } from "../../room/testroom";
import type { TownEvent } from "../../room/wire";
import { roomOf } from "../../shops/floors";
import type { Inside } from "../../shops/inside";
import type { Unit } from "../../shops/unit";
import { onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 90_000 });
const settings = {
  ...{ ...defaults(), ...PLAIN, traffic: 0 },
  ...{ "time-of-day": 14, "day-length": 0, weather: "clear" },
};
const city: City = makeCity(settings);
const finder = new Finder(city);
/** With a room behind it, enough customers, and the road right before it. */
const SHOP = freeShops(city, 200).find((u) => {
  const { split, deep } = roomOf(u);
  const { x, y } = outside(u, 10);
  return split < deep - 2 && u.kind.guests[0] >= 3 && !finder.blockAt(x, y);
}) as Unit;
const ROOM = roomOf(SHOP);
const [DOOR_X, DOOR_Y] = onMapOf(SHOP, ROOM.door, 0);

let room: TestRoom;
const events: TownEvent[] = [];
const at = (n: number) => (room.pages[n] as Page).me;
const inTown = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const still = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** Somebody on the street, so many metres before the front of the shop, looking at it. */
function puts(n: number, out: number) {
  const { x, y, dir } = outside(SHOP, out);
  const spot = { x, y, dx: Math.cos(dir), dy: Math.sin(dir), ...still };
  Object.assign(inTown(n).hero, spot);
  Object.assign(at(n).hero, spot);
  at(n).inside = null;
  room.run(0.8);
}
const shopOn = (n: number): Inside => {
  const own = [...at(n).shops.values()].find((s) => s.unit.key === SHOP.key);
  if (!own) throw new Error("The shop is not ready");
  return own;
};
/** Somebody in the shop itself, at a spot in it. */
function goesIn(n: number, a: number, b: number): Inside {
  puts(n, 3);
  const s = shopOn(n);
  const [x, y] = s.toMap(a, b);
  Object.assign(at(n).hero, { x, y, ...still });
  at(n).inside = s;
  room.run(0.5);
  return s;
}
function arm(n: number) {
  at(n).fight.wear(ARMS.map((a) => (a.id === "pistol" && a.gun ? a.gun.box : a.gun ? NONE : 0)));
  at(n).fight.take(numberOfArm("pistol"));
  room.run(0.3);
}
function shoots(n: number, aim: number, seconds = 0.05) {
  (room.pages[n] as Page).wish = { fire: true, aim };
  room.run(seconds);
  (room.pages[n] as Page).wish = {};
}
/** Along the back wall, so nobody is hit. */
const ALONG = Math.atan2(-SHOP.uy, -SHOP.ux);
const INWARDS = Math.atan2(SHOP.ux, -SHOP.uy);
const near = (w: Walker, far: number) => Math.hypot(w.x - DOOR_X, w.y - DOOR_Y) < far;
const guests = (s: Inside) => s.people.filter((p) => p.place && !p.gone);

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  room.live.police = "normal";
  events.length = 0;
  for (const p of room.pages) {
    const was = p.mirror.happened.bind(p.mirror);
    p.mirror.happened = (e, me) => {
      if (p === room.pages[1]) events.push(e);
      was(e, me);
    };
  }
  room.run(1);
});

describe("a shot in a shop", () => {
  test("sends the customers out to the street, for everybody, and one of them calls the police", () => {
    puts(1, 9);
    const s = goesIn(0, 1.5, ROOM.split - 0.8);
    const all = guests(s);
    expect(all.length).toBeGreaterThan(1);
    const { people } = room.live.flow;
    const old = new Set(people.walkers);
    const reported = vi.spyOn(room.live.town.police, "reported");
    arm(0);
    shoots(0, ALONG);
    const looks = new Map(all.map((p) => [p, p.look.top.join()]));
    const ran = new Set<Walker>();
    let phoned = false;
    room.run(9, () => {
      for (const w of people.walkers) if (!old.has(w) && near(w, 5)) ran.add(w);
      phoned ||= [...ran].some((w) => w.state === "call");
    });
    const out = all.filter((p) => p.gone);
    expect(out.length).toBeGreaterThan(all.length / 2);
    // Each of them came out, in their own clothes.
    const tops = [...ran].map((w) => w.look.top.join());
    for (const p of out) expect(tops).toContain(looks.get(p));
    // The other page sees them too, and knows that it is empty in there.
    expect(events.some((e) => e.k === "fled" && e.shop === s.id)).toBe(true);
    shopOn(1).step(0.02, null, at(1).time, 14);
    expect(guests(shopOn(1)).length).toBe(0);
    room.run(8, () => {
      phoned ||= [...ran].some((w) => w.state === "call");
    });
    expect(phoned).toBe(true);
    expect(reported).toHaveBeenCalledTimes(1);
    const [place] = reported.mock.calls[0] ?? [];
    expect(Math.hypot((place?.x ?? 0) - DOOR_X, (place?.y ?? 0) - DOOR_Y)).toBeLessThan(6);
  });

  test("and nobody calls when that one is stopped", () => {
    goesIn(0, 1.5, ROOM.split - 0.8);
    const reported = vi.spyOn(room.live.town.police, "reported");
    arm(0);
    shoots(0, ALONG);
    const { people } = room.live.flow;
    const caller = () => people.walkers.find((w) => w.state === "call" && near(w, 60));
    for (let k = 0; k < 200 && !caller(); k++) room.run(0.1);
    const w = caller();
    if (!w) throw new Error("Nobody calls");
    Object.assign(w, { state: "lie", hurt: true, left: 99 });
    room.run(5);
    expect(reported).not.toHaveBeenCalled();
  });
});

describe("a shot from the street", () => {
  test("into the shop makes some people run out or hide, and others keep still or look", () => {
    puts(0, 6);
    arm(0);
    const s = shopOn(0);
    shoots(0, INWARDS, 0.4);
    const all = [...guests(s), ...s.people.filter((p) => p.staff)].filter((p) => p.down <= 0);
    expect(all.length).toBeGreaterThan(2);
    room.run(1);
    const runs = (p: (typeof all)[number]) =>
      p.gone === true || p.exit !== undefined || p.hides !== undefined || p.rush > 0;
    // Nobody goes on as if nothing happened, but not everybody runs (decision 560).
    expect(all.filter((p) => p.down <= 0 && !runs(p) && !p.nerve)).toEqual([]);
    const ran = all.filter(runs).length;
    expect(ran).toBeGreaterThan(0);
    expect(ran).toBeLessThan(all.length);
  });

  test("far away from it does nothing", () => {
    puts(0, 6);
    arm(0);
    const { x, y } = outside(SHOP, 16);
    Object.assign(at(0).hero, { x, y });
    room.run(0.5);
    shoots(0, INWARDS + Math.PI, 0.4);
    room.run(1);
    expect(shopOn(0).people.every((p) => p.rush === 0 && p.hides === undefined)).toBe(true);
  });
});

describe("on an ordinary day", () => {
  test("people of the street walk in, and are in there with the same clothes", () => {
    puts(0, 5);
    puts(1, 7);
    const s = shopOn(0);
    room.run(200);
    const came = events.filter((e) => e.k === "caller");
    expect(came.length).toBeGreaterThan(4);
    expect(came.filter((e) => e.shop === s.id).length).toBeGreaterThan(1);
    // Whoever goes in now finds them there, dressed as they were on the street.
    const [x, y] = s.toMap(s.room.door, 2);
    Object.assign(at(0).hero, { x, y, ...still });
    at(0).inside = s;
    room.run(0.3);
    let same = 0;
    for (const [slot, caller] of s.comings.callers) {
      const p = s.people.find((q) => q.place?.slot === slot);
      if (!p || p.gone || p.place?.trip !== caller.trip) continue;
      same++;
      expect(p.look.top.join()).toBe(caller.look.top.join());
    }
    expect(same).toBeGreaterThan(0);
  });

  test("who comes in from the street comes in by the door for who is in there", () => {
    const s = goesIn(0, 1.5, ROOM.split - 0.8);
    let seen = 0;
    room.run(150, () => {
      for (const e of events.splice(0)) {
        if (e.k !== "caller" || e.shop !== s.id) continue;
        const p = s.people.find((q) => q.place?.slot === e.slot);
        if (p && !p.gone && p.b < 1.5) seen++;
      }
    });
    expect(seen).toBeGreaterThan(1);
  });

  test("the street does not fill up, and nobody is stuck before a door", () => {
    puts(0, 5);
    const { people } = room.live.flow;
    const was = people.walkers.length;
    room.run(120);
    expect(people.walkers.length).toBeLessThan(was * 1.4 + 15);
    const going = new Map(people.walkers.filter((w) => w.errand).map((w) => [w, w.steps]));
    room.run(12);
    for (const [w, steps] of going) {
      if (people.walkers.includes(w) && w.errand) expect(w.steps - steps).toBeGreaterThan(5);
    }
  });
});
