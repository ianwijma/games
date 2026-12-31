/** Customers come and go, and everybody gets away from a gun or a fire (feedback 342). */
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { bankOf } from "./bank";
import { doorsOf } from "./comings";
import { levelsOf, roomOf } from "./floors";
import { Inside } from "./inside";
import { mallOf } from "./mall";
import type { Person } from "./person";
import type { Unit } from "./unit";
import { unitsOf } from "./units";
import { busyAt, lookAt, nextAt, visitAt } from "./visits";

vi.setConfig({ testTimeout: 120_000 });
const city: City = makeCity(defaults());
// Those of the city itself. The casino of the rich island is so big and full that it would count for a third of everybody.
const houses = [...new Finder(city).everyHouse()].filter((h) => !city.islands[h.island]?.far);
const units = houses.flatMap((h) => unitsOf(city, h));
const STEP = 1 / 20;

/** Shops with a room behind them and enough customers, each of another kind. */
const shops = [...new Map(units.map((u) => [u.kind.id, u])).values()].filter((u) => {
  const { split, deep } = roomOf(u);
  return split < deep - 2 && u.kind.guests[0] >= 3;
});
const open = (u: Unit) => new Inside(u, roomOf(u));
const inHere = (s: Inside) => s.people.filter((p) => !p.gone);
const customers = (s: Inside) => inHere(s).filter((p) => p.place);
const staff = (s: Inside) => inHere(s).filter((p) => p.post);
/** Lets it run from a moment on the clock. Gives back when it is then. */
function run(s: Inside, seconds: number, from: number, hour = 14): number {
  let t = from;
  for (; t < from + seconds; t += STEP) s.step(STEP, null, t, hour);
  return t;
}
const behind = (s: Inside) => (p: Person) => p.b > s.room.split;

describe("by the clock", () => {
  test("it is busy by day and nearly empty at night, and a bar the other way round", () => {
    const [shop, bar] = ["hardware", "bar"].map((id) => units.find((u) => u.kind.id === id)?.kind);
    if (!shop || !bar) throw new Error("No such shop");
    expect(busyAt(shop, 14)).toBeGreaterThan(0.7);
    expect(busyAt(shop, 3)).toBeLessThan(0.15);
    expect(busyAt(bar, 23)).toBeGreaterThan(busyAt(bar, 9) * 2);
    // The day goes round without a jump.
    for (const kind of [shop, bar]) {
      for (let h = 0; h < 24; h += 0.1) {
        expect(Math.abs(busyAt(kind, h) - busyAt(kind, h + 0.1))).toBeLessThan(0.08);
      }
    }
  });

  test("everybody stays for a while, and somebody else comes after them", () => {
    let [here, all] = [0, 0];
    for (let slot = 0; slot < 40; slot++) {
      const first = visitAt(7, slot, 500, 0.8);
      const next = nextAt(7, slot, 500, 0.8);
      expect(next.trip).toBe(first.trip + 1);
      expect(next.since).toBeGreaterThan(first.until);
      expect(first.until - first.since).toBeGreaterThan(55);
      for (let t = 0; t < 2000; t += 20) {
        all++;
        if (visitAt(7, slot, t, 0.8).here) here++;
      }
    }
    expect(here / all).toBeGreaterThan(0.72);
    expect(here / all).toBeLessThan(0.88);
    const faces = Array.from({ length: 20 }, (_, trip) => lookAt(7, 1, trip).top.join());
    expect(new Set(faces).size).toBeGreaterThan(5);
  });

  test("two pages see the same people in there, also when one of them looks in later", () => {
    let [other, all] = [0, 0];
    for (const u of shops.slice(0, 12)) {
      const [one, two] = [open(u), open(u)];
      run(one, 90, 1000);
      run(two, 1, 1089);
      const seen = (s: Inside) =>
        s.people.map((p) => (p.place && !p.gone ? `${p.place.trip} ${p.look.top}` : "-"));
      const [a, b] = [seen(one), seen(two)];
      // Who comes in or leaves right now can be in there for the one, and outside for the other.
      other += a.filter((w, n) => w !== b[n]).length;
      all += one.people.filter((p) => p.place).length;
    }
    expect(all).toBeGreaterThan(60);
    expect(other / all).toBeLessThan(0.25);
  });

  test("they walk in by the door and out again, and nobody runs", () => {
    let [came, left] = [0, 0];
    for (const u of shops.slice(0, 6)) {
      const s = open(u);
      const [door] = doorsOf(s.room);
      if (!door) throw new Error("No door");
      let t = run(s, 1, 0);
      let was = s.people.map((p) => p.gone === true);
      for (; t < 400; t += STEP) {
        s.step(STEP, null, t, 14);
        s.people.forEach((p, n) => {
          if (was[n] && !p.gone) {
            came++;
            expect(Math.hypot(p.a - door.a, p.b - door.b), u.kind.id).toBeLessThan(2.5);
          }
        });
        was = s.people.map((p) => p.gone === true);
        for (const l of s.leavers()) {
          left++;
          expect(l.haste).toBe("walks");
          expect(l.who).toBeGreaterThanOrEqual(0);
        }
        expect(s.people.every((p) => p.rush === 0)).toBe(true);
      }
      // Who works there never leaves.
      expect(staff(s).length).toBe(s.people.filter((p) => p.staff).length);
    }
    expect(came).toBeGreaterThan(15);
    expect(left).toBeGreaterThan(15);
  });

  test("there are fewer at night", () => {
    const count = (hour: number) => {
      let sum = 0;
      for (const u of shops.filter((o) => busyAt(o.kind, 3) < 0.2)) {
        const s = open(u);
        run(s, 0.1, 777, hour);
        sum += customers(s).length;
      }
      return sum;
    };
    expect(count(3)).toBeLessThan(count(14) / 3);
  });
});

describe("a shot", () => {
  /** Everybody spread over the shop, and somebody shoots there. What became of them after so many seconds. */
  function shoot(u: Unit, at: (s: Inside) => { a: number; b: number }, seconds = 15, fire = false) {
    const s = open(u);
    const t = run(s, 2, 300);
    const [guests, crew] = [customers(s), staff(s)];
    s.panic(at(s), fire ? "fire" : "shot");
    run(s, seconds, t);
    return { s, guests, crew, left: s.leavers(), t: t + seconds };
  }

  test("at the back sends some customers out of the door, and who works there hides", () => {
    let [out, all, hid, crews, ran] = [0, 0, 0, 0, 0];
    for (const u of shops) {
      const { guests, crew, left } = shoot(u, ({ room }) => ({ a: 1, b: room.split - 0.5 }), 9);
      all += guests.length;
      out += left.filter((l) => l.haste === "calls").length;
      crews += crew.length;
      // Not in the back room when its door is right beside the one with the gun.
      hid += crew.filter((p) => p.hides !== undefined).length;
      ran += guests.filter((p) => p.gone).length;
      expect(crew.some((p) => p.gone)).toBe(false);
    }
    expect(all).toBeGreaterThan(30);
    // Not everybody (decision 560): the others do not dare to move, or only look.
    expect(out / all).toBeGreaterThan(0.25);
    expect(out / all).toBeLessThan(0.75);
    expect(ran).toBeLessThan(all * 0.8);
    expect(hid / crews).toBeGreaterThan(0.25);
    expect(hid / crews).toBeLessThan(0.85);
  });

  test("in the door sends who runs to the back room, and nobody past the gun", () => {
    let [out, all, hid] = [0, 0, 0];
    for (const u of shops) {
      const { s, guests, left } = shoot(u, ({ room }) => ({ a: room.door, b: 0.6 }), 9);
      all += guests.length;
      out += left.filter((l) => l.haste !== "walks").length;
      hid += guests.filter((p) => !p.gone && behind(s)(p)).length;
    }
    expect(out).toBe(0);
    expect(hid / all).toBeGreaterThan(0.25);
  });

  test("from across the street makes some of them run out, and others hide or only look", () => {
    let [out, all, hid] = [0, 0, 0];
    for (const u of shops) {
      const { guests, left } = shoot(u, ({ room }) => ({ a: room.door + 1, b: -7 }), 9);
      all += guests.length;
      out += left.filter((l) => l.haste !== "walks").length;
      hid += guests.filter((p) => p.hides !== undefined).length;
    }
    expect(out + hid).toBeGreaterThan(all * 0.15);
    expect(out + hid).toBeLessThan(all * 0.7);
  });

  test("leaves it quiet for a while, and then it goes on as before", () => {
    const [u] = shops;
    if (!u) throw new Error("No shop");
    const { s, guests, crew, t } = shoot(u, ({ room }) => ({ a: 1, b: room.split - 0.5 }));
    let now = run(s, 45, t);
    // Who works there is back, and nobody came in yet.
    for (const p of crew) {
      const at = p.post as NonNullable<typeof p.post>;
      expect(Math.hypot(p.a - at.a, p.b - at.b)).toBeLessThan(0.6);
    }
    // Who is still there did not run in the first place.
    expect(customers(s).every((p) => guests.includes(p))).toBe(true);
    now = run(s, 260, now);
    expect(customers(s).length).toBeGreaterThan(1);
  });

  test("on the ground floor of a mall and in a bank they run out of the closest door", () => {
    const halls = [mallOf, bankOf].flatMap((of) =>
      houses
        .flatMap((h) => of(city, h) ?? [])
        .slice(0, 3)
        .flatMap((m) => levelsOf(m).slice(0, 1)),
    );
    expect(halls.length).toBeGreaterThan(3);
    let [out, near, far] = [0, 0, 0];
    for (const u of halls) {
      // Right beside one of the customers. Who is far away in another part of the building goes on.
      const at = (s: Inside) => {
        const [p] = customers(s);
        return p ? { a: p.a + 1, b: p.b } : { a: s.room.wide / 2, b: s.room.deep / 2 };
      };
      const { guests, crew, left } = shoot(u, at, 20);
      const ran = left.filter((l) => l.haste === "calls").length;
      out += ran;
      near += guests.length;
      far += guests.filter((p) => !p.gone).length;
      expect(crew.some((p) => p.gone)).toBe(false);
      for (const l of left) expect(doorsOf(roomOf(u))[l.door]).toBeDefined();
    }
    expect(out / near).toBeGreaterThan(0.12);
    expect(far / near).toBeGreaterThan(0.25);
  });

  test("nobody comes out of a hold-up twice, and whoever was floored gets out too", () => {
    const u = shops.find((o) => customers(openAt(o)).length > 2);
    if (!u) throw new Error("No shop");
    const s = open(u);
    const t = run(s, 2, 300);
    const [p] = customers(s);
    if (!p) throw new Error("Nobody");
    s.floor(s.people.indexOf(p), 0, 0.2, false, false);
    s.panic({ a: 1, b: s.room.split - 0.5 });
    const left = [];
    for (let k = 0; k < 40; k++) {
      run(s, 0.5, t + k * 0.5);
      left.push(...s.leavers());
    }
    expect(p.gone).toBe(true);
    const who = left.map((l) => `${l.who}:${l.trip}`);
    expect(new Set(who).size).toBe(who.length);
    expect(who).toContain(`${p.place?.slot}:${p.place?.trip}`);
  });
  const openAt = (u: Unit) => {
    const s = open(u);
    run(s, 2, 300);
    return s;
  };

  test("a fire sends everybody outside, also who works there", () => {
    let [out, all] = [0, 0];
    for (const u of shops) {
      const spot = ({ room }: Inside) => ({ a: 1, b: room.split - 0.5 });
      const { guests, crew } = shoot(u, spot, 12, true);
      all += guests.length + crew.length;
      out += [...guests, ...crew].filter((p) => p.gone).length;
    }
    expect(out / all).toBeGreaterThan(0.8);
  });
});
