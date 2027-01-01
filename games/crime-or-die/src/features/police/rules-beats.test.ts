/** More police when nobody is wanted: patrol cars, and officers on foot two by two (feedback 350, decision 567). */
import { describe, expect, test, vi } from "vitest";
import { trafficIn } from "../../drive/vehicles";
import { makeCity } from "../../map/generate";
import { defaults } from "../../map/settings";
import type { City } from "../../map/types";
import { policeTown } from "../../play/testpolice";
import { pairsIn } from "./rules-beats";

vi.setConfig({ testTimeout: 90_000, hookTimeout: 60_000 });
const city: City = makeCity({
  ...defaults(),
  ...{ traffic: 0, walkers: 1, weather: "clear", railway: false },
});

/** The spot of the tests lies downtown. People walk there now. */
function begin() {
  const own = policeTown(city);
  own.flow.walkers = 1;
  const { police, run } = own;
  const feet = () => police.units.filter((u) => u.foot);
  return { ...own, feet, wait: (seconds: number) => run(seconds) };
}

test("of every hundred cars about six are of the police downtown, and one or two elsewhere", () => {
  const part = (zone: "downtown" | "suburbs", name: string) => {
    let count = 0;
    const N = 70;
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N; j++) {
        const v = trafficIn(zone, 30, 14, [(i + 0.5) / N, (j + 0.5) / N]);
        if (v.name === name) count++;
      }
    }
    return (100 * count) / (N * N);
  };
  expect(part("downtown", "patrol")).toBeGreaterThan(4.5);
  expect(part("downtown", "patrol")).toBeLessThan(8);
  expect(part("suburbs", "patrol")).toBeGreaterThan(0.8);
  expect(part("suburbs", "patrol")).toBeLessThan(2.5);
  expect(part("downtown", "ambulance")).toBeLessThan(1.6);
});

test("most pairs walk downtown, fewer at night, and none in the fields", () => {
  expect(pairsIn("downtown", 14, "normal")).toBe(4);
  expect(pairsIn("downtown", 3, "normal")).toBe(2);
  expect(pairsIn("poor-side", 14, "normal")).toBe(1);
  expect(pairsIn("countryside", 14, "high")).toBe(0);
  expect(pairsIn("downtown", 14, "off")).toBe(0);
  expect(pairsIn(null, 14, "normal")).toBe(0);
});

describe("two officers on foot", () => {
  test("walk beside each other along the pavement, and nobody sees them appear", () => {
    const { feet, run, hero, flow } = begin();
    let closest = Number.POSITIVE_INFINITY;
    const known = new Set<unknown>();
    run(14, {}, () => {
      for (const u of feet()) {
        if (known.has(u)) continue;
        known.add(u);
        closest = Math.min(closest, Math.hypot(u.spot.x - hero.x, u.spot.y - hero.y));
      }
    });
    expect(feet().length).toBeGreaterThan(0);
    expect(closest).toBeGreaterThan(30);
    for (const u of feet()) {
      const [a, b] = u.onStreet;
      if (!a || !b) throw new Error("not two of them");
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(2.5);
      expect(a.duty && b.duty).toBe(true);
      expect(flow.people.walkers).toContain(a);
    }
    const [u] = feet();
    const from = { ...u?.spot } as { x: number; y: number };
    run(8);
    if (u && !u.gone) expect(Math.hypot(u.spot.x - from.x, u.spot.y - from.y)).toBeGreaterThan(3);
  });

  test("go after somebody who does something before their eyes, and on with their round afterwards", () => {
    const { feet, run, me, police, hero, until } = begin();
    expect(until(25, () => feet().length > 0)).toBeLessThan(25);
    const [u] = feet();
    if (!u) throw new Error("no pair");
    const [w] = u.onStreet;
    if (!w) throw new Error("nobody");
    // Right before them.
    Object.assign(hero, { x: w.x + w.dx * 6, y: w.y + w.dy * 6 });
    run(0.2);
    police.crime(me, "blow", hero.x, hero.y);
    run(0.4);
    expect(me.heat).toBe(1);
    expect(u.file?.who).toBe(me);
    expect(until(20, () => me.arrested || me.heat === 0)).toBeLessThan(20);
    run(3);
    expect(u.gone || u.idle).toBe(true);
    if (!u.gone) expect(u.onStreet.every((o) => o.state !== "work")).toBe(true);
  });

  test("go home when the police are off", () => {
    const { feet, police, until, run } = begin();
    until(25, () => feet().length > 0);
    police.strength = "off";
    run(0.5);
    expect(feet()).toHaveLength(0);
  });
});
