import { describe, expect, it, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { defaults } from "../map/settings";
import type { Machine } from "./atwork";
import { Hollows } from "./hollows";
import { CYCLE, digging } from "./hooks";
import { Works } from "./works";

vi.setConfig({ testTimeout: 60_000 });
const city = makeCity({ ...defaults(), "downtown-place": "centre", "more-centres": "none" });
const finder = new Finder(city);
const make = (of = city) => new Works(of, finder, new Hollows(of));
const works = make();
const FAR = 1e5;
const all = (now: number, of = works) => of.haulers(now, -FAR, -FAR, FAR, FAR);
/** Where the hook of a crane is on the map. */
const under = (m: Machine, now: number) => {
  const { out } = works.hookOf(m, now);
  return [m.x + m.dx * out, m.y + m.dy * out] as const;
};

describe("the work in the harbour and on building sites", () => {
  it("is the same for everybody, whoever looks first", () => {
    // As on another device: those of one city share what was worked out, and a copy of it begins from nothing.
    const other = make({ ...city });
    other.near(-900, 1500, -300, 2100);
    works.near(-1500, 1200, -100, 2400);
    const at = [-800, 1600, -400, 2000] as const;
    const names = (w: Works) =>
      w
        .near(...at)
        .crew.map((c) => c.id)
        .sort();
    expect(names(other)).toEqual(names(works));
    expect(all(77, other).filter((h) => h.trailer)).toEqual(all(77).filter((h) => h.trailer));
  });

  it("keeps what happens in one town out of another town of the same city", () => {
    const [one, two] = [make(), make()];
    const [tractor] = all(77, one);
    const crane = one.machines.find((m) => m.what === "crane");
    if (!tractor || !crane) throw new Error("Nobody at work");
    one.taken.set(tractor.id, 77);
    one.mine.set(crane.key, { hook: { turn: 1, out: 20, high: 9, load: null }, left: null });
    expect(all(78, one).some((h) => h.id === tractor.id)).toBe(false);
    expect(all(78, two).some((h) => h.id === tractor.id)).toBe(true);
    expect(one.hookOf(crane, 78).out).toBe(20);
    expect(two.hookOf(crane, 78)).toEqual(works.hookOf(crane, 78));
  });

  it("has tractors that never drive through each other or through a container", () => {
    const start = all(0).filter((h) => h.trailer);
    expect(start.length).toBeGreaterThan(30);
    for (let now = 0; now < 2 * CYCLE; now += 0.7) {
      const tractors = all(now).filter((h) => h.trailer);
      expect(tractors.length).toBe(start.length);
      tractors.forEach((a, i) => {
        expect(works.isClear(a.x, a.y, 1.4), a.id).toBe(true);
        for (const b of tractors.slice(i + 1)) {
          if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) > 60) continue;
          expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.id} at ${now}`).toBeGreaterThan(5.5);
          const t = b.trailer as { x: number; y: number };
          expect(Math.hypot(a.x - t.x, a.y - t.y), `${a.id} at ${now}`).toBeGreaterThan(5);
        }
      });
    }
  });

  it("puts a box down where the trailer stands, and takes the next one off it", () => {
    const cranes = works.machines.filter((m) => m.job !== "alone");
    expect(cranes.length).toBeGreaterThan(60);
    let [down, up] = [0, 0];
    for (const m of cranes) {
      let was = works.hookOf(m, 1000).load;
      for (let now = 1000; now < 1000 + 2 * CYCLE; now += 0.1) {
        const { load, high } = works.hookOf(m, now);
        if (load === was) continue;
        const before = was;
        was = load;
        // On the ship and on the stack it is another matter.
        const [x, y] = under(m, now);
        const beside = all(now + 0.2).find(
          ({ trailer: t }) => t && Math.hypot(t.x - x, t.y - y) < 1.6,
        );
        if (high > 6) continue;
        expect(beside, `${m.key} ${m.what}`).toBeDefined();
        if (load === null) {
          expect(beside?.trailer?.load).toBe(before);
          down++;
        } else {
          expect(all(now - 0.4).some((h) => h.trailer?.load === load)).toBe(true);
          up++;
        }
      }
    }
    expect(down).toBeGreaterThan(50);
    expect(up).toBeGreaterThan(50);
  });

  it("moves its hooks without a jump, day and night", () => {
    const some = works.machines.filter(
      (m, i) => ["crane", "gantry", "strider"].includes(m.what) && i % 7 === 0,
    );
    for (const m of some) {
      for (const rest of [0, 0.5, 1]) {
        let was = works.hookOf(m, 500, rest);
        for (let now = 500; now < 700; now += 0.1) {
          const h = works.hookOf(m, now, rest);
          expect(Math.abs(h.high - was.high), m.what).toBeLessThan(0.6);
          expect(Math.abs(h.out - was.out), m.what).toBeLessThan(0.6);
          const turned = Math.abs(h.turn - was.turn) % (Math.PI * 2);
          expect(Math.min(turned, Math.PI * 2 - turned), m.what).toBeLessThan(0.04);
          was = h;
        }
      }
    }
  });

  it("has dumpers that follow the ramps down into the quarry and up again", () => {
    const wheel = works.machines.find((m) => m.what === "bucketwheel") as Machine;
    const at = [wheel.x - 420, wheel.y - 420, wheel.x + 420, wheel.y + 420] as const;
    works.near(...at);
    const dumpers = (now: number) =>
      works.haulers(now, ...at).filter((h) => h.id.startsWith("pit:"));
    expect(dumpers(0).length).toBe(4);
    const was = new Map(dumpers(0).map((h) => [h.id, h]));
    let [least, most] = [0, -99];
    for (let now = 0.1; now < 400; now += 0.1) {
      const all = dumpers(now);
      all.forEach((h, i) => {
        const o = was.get(h.id) as typeof h;
        // Along the ground: no fall of a whole floor from one moment to the next.
        expect(Math.abs(h.h - o.h)).toBeLessThan(0.7);
        expect(Math.hypot(h.x - o.x, h.y - o.y)).toBeLessThan(1);
        for (const b of all.slice(i + 1)) {
          expect(Math.hypot(h.x - b.x, h.y - b.y), `${h.id} at ${now}`).toBeGreaterThan(4);
        }
        [least, most] = [Math.min(least, h.h), Math.max(most, h.h)];
        was.set(h.id, h);
      });
    }
    expect(most).toBeGreaterThan(-0.5);
    expect(least).toBeLessThan(-9);
  });

  it("has diggers that swing to their heap and back", () => {
    const m = works.machines.find((o) => o.what === "digger") as Machine;
    const turns = Array.from({ length: 180 }, (_, k) => digging(m, k / 10).turn);
    expect(Math.max(...turns.map(Math.abs))).toBeGreaterThan(1.5);
    turns.forEach((t, k) => {
      if (k) expect(Math.abs(t - (turns[k - 1] as number))).toBeLessThan(0.12);
    });
  });

  it("has people at work who stand free, and each only once", () => {
    const { crew } = works.near(-1500, 1200, 600, 3300);
    expect(crew.length).toBeGreaterThan(40);
    expect(new Set(crew.map((c) => c.id)).size).toBe(crew.length);
    for (const c of crew) expect(works.isClear(c.x, c.y, 0.45), c.who).toBe(true);
  });
});
