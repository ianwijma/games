/** An explosion on the street, and the shops along it: the glass, who stands behind it, the fire and the money (feedback 273 to 275). */
import { beforeEach, describe, expect, test, vi } from "vitest";
import { vehicleOf } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { hashText } from "../../map/num";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { FOLK, lookOf } from "../../people/folk";
import { FULL } from "../../people/health";
import type { Kind } from "../../people/look";
import { bangOf } from "../../play/bang";
import { freeShops, outside } from "../../play/testshops";
import { testSpot } from "../../play/testspot";
import { type Page, TestRoom } from "../../room/testroom";
import type { TownEvent } from "../../room/wire";
import { shopId } from "../../shops/company";
import { roomOf } from "../../shops/floors";
import { Inside } from "../../shops/inside";
import { piecesOf } from "../../shops/pieces";
import type { Unit } from "../../shops/unit";
import { inUnit, onMapOf } from "../../shops/units";
import type { Walker } from "../../traffic/walker";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 90_000 });

const settings = {
  ...defaults(),
  ...{ traffic: 0, walkers: 1, "time-of-day": 14, "day-length": 0, weather: "clear" },
  railway: false,
};
const city: City = makeCity(settings);
const HERE = testSpot(city);
const sized = (name: string) => {
  const vehicle = vehicleOf(name);
  return bangOf({ vehicle, long: vehicle.long, trailer: null });
};
const [CAR, TANKER] = [sized("merrow"), sized("slosher")];

/** The panes of the front of a shop. */
const panesOf = (u: Unit) => piecesOf(u, roomOf(u)).filter((p) => p.pane && p.b0 < 0.05);
const far = (u: Unit) => Math.hypot(u.x - HERE.x, u.y - HERE.y);
/** The closest shop with glass in its front and room before it. */
const [SHOP] = freeShops(city, 160)
  .filter((u) => panesOf(u).length > 1)
  .sort((u, v) => far(u) - far(v)) as [Unit];
const ID = shopId(hashText(SHOP.key));

let room: TestRoom;
let pages: Page[];
const at = (n: number) => (pages[n] as Page).me;
const guest = (n: number) => {
  const v = room.live.guests.get(`p${n}`);
  if (!v) throw new Error(`p${n} is not here`);
  return v;
};
const STILL = { h: 0, z: 0, vz: 0, vx: 0, vy: 0, down: 0, v: 0 };
/** So many metres before the front of the shop, and so far along it. */
const street = (out: number, a?: number) => outside(SHOP, out, a);
const put = (n: number, { x, y }: { x: number; y: number }) =>
  Object.assign(at(n).hero, { x, y, ...STILL });
/** Something explodes there because of player `n`, and then so many seconds go by. */
function bang(n: number, out: number, size = CAR, seconds = 0.5) {
  const { x, y } = street(out);
  room.live.town.burst({ x, y, h: 0 }, size, guest(n), null);
  room.run(seconds);
}
const gone = (what: string) =>
  [...room.live.town.stands.taken].filter((k) => k.startsWith(`${what}:${SHOP.key}:`));
const earned = (n: number) => guest(n).stats.now.damage;
/** What everybody hears from now on of who is hit in the shop. */
function hears() {
  const told: Extract<TownEvent, { k: "inside" }>[] = [];
  const { events } = room.live.town;
  const push = events.push.bind(events);
  events.push = (...all) => {
    for (const e of all) if (e.k === "inside" && e.shop === ID) told.push(e);
    return push(...all);
  };
  return told;
}

beforeEach(() => {
  room = new TestRoom(city, settings, 2);
  pages = room.pages as Page[];
  room.run(1);
  // The one who does it is well out of reach, and a friend stands closer by.
  put(0, street(9 + TANKER.pushes));
  put(1, street(14));
  room.run(1.2);
  room.live.town.police.strength = "off";
});

describe("an explosion on the street before a shop", () => {
  test("breaks the windows for everybody, and whoever caused it gets the money", () => {
    bang(0, 4);
    expect(gone("glass").length).toBeGreaterThan(0);
    for (const n of [0, 1]) {
      for (const key of gone("glass")) expect(at(n).town.stands.taken.has(key)).toBe(true);
    }
    room.run(3);
    expect(earned(0)).toBeGreaterThan(0);
    expect(earned(1)).toBe(0);
  });

  test("also when nobody stands close to it", () => {
    for (const n of [0, 1]) put(n, street(75));
    room.run(1);
    bang(0, 4, TANKER);
    expect(gone("glass").length).toBeGreaterThan(0);
  });

  test("blows the glass into the shop, and further when it is bigger", () => {
    const deepest = (size: typeof CAR) => {
      const into: number[] = [];
      const { town } = room.live;
      const show = town.show.bind(town);
      town.show = (s, car, of) => {
        if (s.kind === "shatter" && s.made === "glass") {
          const [from, to] = [inUnit(SHOP, s.x, s.y), inUnit(SHOP, s.x + s.vx, s.y + s.vy)];
          if (Math.abs(from.b) < 0.4 && from.a > 0 && from.a < SHOP.wide) into.push(to.b - from.b);
        }
        show(s, car, of);
      };
      town.burst({ ...street(4), h: 0 }, size, guest(0), null);
      town.show = show;
      return Math.max(...into);
    };
    const small = deepest(CAR);
    expect(small).toBeGreaterThan(2);
    // As good as new, for the bigger one.
    for (const key of gone("glass")) room.live.town.stands.taken.delete(key);
    expect(deepest(TANKER)).toBeGreaterThan(small * 1.6);
  });

  test("cuts who stands behind the glass, for everybody, and pays for them", () => {
    const { people } = new Inside(SHOP, roomOf(SHOP));
    const told = hears();
    // What it sets off belongs to it, so the money for all of that comes at the end.
    bang(0, 3, TANKER, 12);
    const dead = told.filter((e) => e.down).map((e) => e.n);
    expect(dead.length).toBeGreaterThan(0);
    for (const n of dead) {
      // Nobody all the way in the back of the shop.
      expect(people[n]?.b).toBeLessThan(SHOP.deep - 0.5);
      expect(at(1).shops.get(SHOP.key)?.people[n]?.hurt).toBe(true);
    }
    expect(guest(0).stats.now.people).toBeGreaterThanOrEqual(dead.length);
    expect(guest(1).stats.now.people).toBe(0);
  });

  test("leaves who stands far behind the glass alone when it is a small one", () => {
    const told = hears();
    bang(0, 4);
    const { people } = new Inside(SHOP, roomOf(SHOP));
    for (const { n } of told) expect(people[n]?.b).toBeLessThan(5);
  });

  test("who comes in later still finds the glass on the floor, and who lies there", () => {
    for (const n of [0, 1]) put(n, street(90));
    room.run(1);
    for (const n of [0, 1]) at(n).shops.delete(SHOP.key);
    const told = hears();
    bang(0, 3, TANKER, 1);
    const dead = told.filter((e) => e.down);
    expect(dead.length).toBeGreaterThan(0);
    expect(at(1).shops.has(SHOP.key)).toBe(false);
    put(1, street(6));
    room.run(1.5);
    const shop = at(1).shops.get(SHOP.key);
    expect(shop?.strewn).toBeGreaterThan(4);
    for (const { n } of dead) expect(shop?.people[n]?.hurt).toBe(true);
  });

  test.each([true, false])("a friend behind the window, with friendly fire: %s", (friendly) => {
    const { me } = pages[1] as Page;
    const [pane] = panesOf(SHOP);
    const shop = me.shops.get(SHOP.key);
    if (!pane || !shop) throw new Error("No shop with a window");
    const [x, y] = onMapOf(SHOP, (pane.a0 + pane.a1) / 2, 1.2);
    put(1, { x, y });
    me.inside = shop;
    room.run(0.5);
    expect(guest(1).shop).toBe(ID);
    room.live.town.friendlyFire = friendly;
    bang(0, 4, TANKER, 0.4);
    if (friendly) expect(me.vitals.health).toBeLessThan(FULL - 10);
    else expect(me.vitals.health).toBe(FULL);
    // They can not see it coming, so it is never the end of them.
    expect(me.vitals.health).toBeGreaterThan(0);
  });
});

describe("the money for an explosion", () => {
  const passer = (out: number, a: number): Walker => {
    const { people } = room.live.flow;
    const kind = FOLK.find((k) => k.name === "walker") as Kind;
    const { x, y } = street(out, a);
    const w = people.join(x, y, lookOf(kind, 7919), 77);
    if (!w) throw new Error("No room for anybody here");
    Object.assign(w, { state: "stand", left: 60, x, y, paid: 0 });
    return w;
  };
  const crowd = () => {
    room.live.flow.people.walkers.length = 0;
    return Array.from({ length: 8 }, (_, k) => passer(5, 1 + k * 0.6));
  };
  test("counts everybody on the street that it kills, all of them at once", () => {
    const all = crowd();
    bang(0, 4, CAR, 4);
    expect(all.every((w) => w.hurt)).toBe(true);
    // Eight people one by one would be boring soon, and pay less every time.
    expect(earned(0)).toBeGreaterThanOrEqual(8 * 25);
    expect(guest(0).stats.now.people).toBeGreaterThanOrEqual(8);
    expect(earned(1)).toBe(0);
  });
  test("comes at the end, when one sets off the next", () => {
    crowd();
    // A car that explodes with it is paid at once. The people are not, as long as it goes on.
    const people = () => guest(0).stats.now.people;
    bang(0, 4, CAR, 1);
    bang(0, 4, CAR, 1);
    expect(people()).toBe(0);
    room.run(6);
    expect(people()).toBeGreaterThanOrEqual(8);
    expect(earned(0)).toBeGreaterThanOrEqual(8 * 25);
  });
});

describe("the fire", () => {
  const burns = () => room.live.town.systems.fire.spread.all.some((f) => f.in.key === SHOP.key);
  /** How many of so many explosions light the shop. Every one of them against a whole city. */
  const lit = (out: number, size: typeof CAR) => {
    let count = 0;
    for (let k = 0; k < 16; k++) {
      bang(0, out, size, 0.1);
      if (burns()) count++;
      const { systems, stands } = room.live.town;
      systems.fire.spread.quench(() => true);
      for (const key of [...stands.taken]) {
        if (key.includes(SHOP.key)) stands.bringBack(key, SHOP.x, SHOP.y);
      }
    }
    return count;
  };
  test("an explosion close to a shop can set it on fire, and one further away never does", () => {
    const close = lit(2.6, CAR);
    expect(close).toBeGreaterThan(3);
    expect(close).toBeLessThan(16);
    expect(lit(CAR.wrecks + 1.2, CAR)).toBe(0);
  });
  test("a tanker does that from further away than a car", () => {
    expect(lit(9, TANKER)).toBeGreaterThan(3);
  });
  test("a wreck that burns before a broken window can do it too, and before a whole one never", () => {
    const { stands, systems } = room.live.town;
    const fire = [{ ...street(1.5, 2), h: 0, by: guest(0) }];
    const waits = (seconds: number) => {
      for (let k = 0; k < seconds * 2 && !burns(); k++) systems.glass.litBy(0.5, fire);
      return burns();
    };
    expect(waits(900)).toBe(false);
    for (const { key } of panesOf(SHOP)) stands.take(key, SHOP.x, SHOP.y);
    expect(waits(900)).toBe(true);
  });
});
