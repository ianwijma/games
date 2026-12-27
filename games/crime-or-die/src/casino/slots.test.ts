/** What a casino has in its safe, the slot machine, and the stools before it. */
import { describe, expect, test, vi } from "vitest";
import { type City, defaults, Finder, makeCity, Rng } from "../map/index";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { sortOf } from "../shops/sorts";
import { unitsOf } from "../shops/units";
import { FIRST_DAY, FREE, House, type Level, levelOf } from "./house";
import { besideStool, placesOf } from "./seats";
import { PULL, pull, SIGNS, Slots, TURNS } from "./slots";

vi.setConfig({ testTimeout: 60_000 });
const LEVELS: readonly Level[] = [0, 1, 2, 3];

describe("a house", () => {
  test("a bigger one has more in its safe, and all of it grows with the quota", () => {
    const today = LEVELS.map((l) => new House(l, FREE));
    expect(today.map((h) => h.safe)).toEqual([500, 1000, 2500, 5000]);
    const later = LEVELS.map(
      (l) => new House(l, { all: FIRST_DAY * 5, each: FIRST_DAY * 2.2, free: false }),
    );
    for (const l of LEVELS) {
      expect(later[l]?.safe).toBe((today[l]?.safe ?? 0) * 5);
      expect(later[l]?.chips).toEqual(today[l]?.chips.map((c) => c * 2));
      expect(later[l]?.pulls).toEqual(today[l]?.pulls.map((c) => c * 2));
    }
  });
  test("there is no end to what it can lose", () => {
    const h = new House(0, FREE);
    for (let k = 0; k < 100; k++) expect(h.gives(h.safe)).toBe(500);
    h.gets(1000);
    expect(h.won).toBe(1000 - 100 * 500);
  });
});

describe("the slot machine", () => {
  test("a million pulls give back 92 of every 100 dollars, and one in four and a half wins", () => {
    const rng = new Rng(77, 1);
    let [back, wins] = [0, 0];
    const [bet, safe, many] = [25, 2500, 1_000_000];
    for (let k = 0; k < many; k++) {
      const { reels, worth } = pull(rng, bet, safe);
      const same = reels[0] === reels[1] && reels[1] === reels[2];
      if (same !== worth > 0) throw new Error(`${reels} is worth ${worth}`);
      if (worth > 0 && worth < bet * 2) throw new Error("a win that is hardly one");
      back += worth;
      if (same) wins++;
    }
    expect(back / (bet * many)).toBeGreaterThan(0.91);
    expect(back / (bet * many)).toBeLessThan(0.93);
    expect(many / wins).toBeGreaterThan(4.3);
    expect(many / wins).toBeLessThan(4.6);
  });

  test("the bet goes at once, the money comes when the reels stand still, and never two pulls at a time", () => {
    const house = new House(2, FREE);
    const machine = new Slots(house, new Rng(5, 5));
    let [cash, won] = [1000, 0];
    const all = cash + house.won;
    for (let k = 0; k < 400; k++) {
      const costs = machine.ask(0, PULL, 5, cash);
      expect(costs).toBe(5);
      cash -= costs;
      expect(machine.ask(0, PULL, 5, cash)).toBe(0);
      expect(machine.step(TURNS / 2)).toEqual([]);
      const owed = machine.owed(0);
      // Wherever it is, no dollar comes or goes.
      expect(cash + house.won + owed).toBe(all);
      const [paid] = machine.step(TURNS / 2 + 0.01);
      expect(paid?.much ?? 0).toBe(owed);
      cash += owed;
      won += owed;
      expect(machine.owed(0)).toBe(0);
    }
    expect(won).toBeGreaterThan(0);
  });

  test("only bets that it has, and only with the cash for it", () => {
    const machine = new Slots(new House(0, FREE), new Rng(5, 5));
    expect(machine.ask(0, PULL, 7, 100)).toBe(0);
    expect(machine.ask(0, PULL, 10, 9)).toBe(0);
    expect(machine.ask(0, 3, 10, 100)).toBe(0);
    expect(machine.ask(0, PULL, 10, 10)).toBe(10);
  });

  test("whoever cracks the safe gets all that is in it, and can go on", () => {
    const house = new House(0, FREE);
    const machine = new Slots(house, new Rng(5, 5));
    let [most, pulls] = [0, 0];
    for (; most < house.safe && pulls < 60_000; pulls++) {
      expect(machine.ask(0, PULL, 10, 100)).toBe(10);
      most = Math.max(most, machine.owed(0));
      machine.step(TURNS + 0.1);
    }
    expect(most).toBe(500);
    expect(machine.ask(0, PULL, 10, 100)).toBe(10);
  });
  test("every sign has a name and a picture of its own", () => {
    expect(new Set(SIGNS.map((s) => s.id)).size).toBe(SIGNS.length);
  });
});

test("every city has a grand casino on its main island, also where the dice give none", () => {
  const grandIn = (settings: Record<string, string | boolean>) => {
    const city = makeCity({ ...defaults(), ...settings });
    return [...new Finder(city).everyHouse()]
      .flatMap((h) => unitsOf(city, h))
      .filter((u) => levelOf(u) === 3 && u.house.island === 0);
  };
  for (const seed of ["dusk-4821", "rail-1", "rail-11", "rail-19", "rail-25"]) {
    const found = grandIn({ seed });
    expect(found.length, seed).toBeGreaterThan(0);
    for (const u of found) {
      const shop = new Inside(u, roomOf(u));
      expect(placesOf(shop.room).length, seed).toBeGreaterThan(20);
    }
  }
  expect(grandIn({ seed: "dusk-4821", "grand-casino": false })).toEqual([]);
});

test("you can sit down before every machine in the city, and get up again", () => {
  // A map with casinos of every size.
  const city: City = makeCity({ ...defaults(), railway: false });
  const casinos = [...new Finder(city).everyHouse()]
    .flatMap((h) => unitsOf(city, h))
    .filter((u) => levelOf(u) !== null);
  expect(new Set(casinos.map((u) => levelOf(u))).size).toBe(LEVELS.length);
  let stools = 0;
  for (const u of casinos) {
    const shop = new Inside(u, roomOf(u));
    const places = placesOf(shop.room);
    expect(places.length, `${sortOf(u)} ${u.title.name}`).toBeGreaterThan(0);
    for (const { thing: t, stools: all } of places) {
      for (const s of all) {
        stools++;
        // On its own side of the machine, and they look at it.
        const [a, b] = [(t.a0 + t.a1) / 2, (t.b0 + t.b1) / 2];
        expect((a - s.a) * s.da + (b - s.b) * s.db).toBeGreaterThan(0.3);
        const up = shop.push(besideStool(s), 0.3);
        expect(Math.hypot(up.a - s.a, up.b - s.b)).toBeLessThan(1.6);
        // Not in the next machine: nothing pushes them any further.
        const stays = shop.push(up, 0.29);
        expect(Math.hypot(up.a - stays.a, up.b - stays.b), `${u.key} ${t.thing}`).toBeLessThan(0.3);
      }
    }
  }
  expect(stools).toBeGreaterThan(200);
});
