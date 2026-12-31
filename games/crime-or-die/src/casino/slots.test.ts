/** What a casino has in its safe, the slot machine, and the stools before it. */
import { isOver, problemsOf, ready } from "@games/wheels/slots";
import { describe, expect, test, vi } from "vitest";
import { Finder } from "../map/finder";
import { makeCity } from "../map/generate";
import { Rng } from "../map/num";
import { defaults } from "../map/settings";
import type { City } from "../map/types";
import { roomOf } from "../shops/floors";
import { Inside } from "../shops/inside";
import { sortOf } from "../shops/sorts";
import { unitsOf } from "../shops/units";
import { FIRST_DAY, FREE, House, type Level, levelOf } from "./house";
import { besideStool, placesOf } from "./seats";
import {
  type Bought,
  BUY,
  MACHINES,
  nudgeOf,
  PARTS,
  PULL,
  pullOf,
  SKIP,
  Slots,
  SPINS,
  TICK,
} from "./slots";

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
      expect(later[l]?.cards).toEqual(today[l]?.cards.map((c) => c * 2));
      expect(later[l]?.spill).toBe((today[l]?.spill ?? 0) * 2);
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
  const NONE = [false, false, false, false, false];
  /** A machine of which the next pulls can be chosen: which sign every drum shows. */
  function rigged(level: Level) {
    const house = new House(level, FREE);
    const [rng, rules] = [new Rng(5, level), MACHINES[level]];
    const machine = new Slots(house, rng, level);
    machine.sit(0, "me");
    const real = rng.next.bind(rng);
    const shows = (...signs: number[]) => {
      const at = signs.map((s, i) => (rules.strips[i] as readonly number[]).indexOf(s));
      let n = 0;
      rng.next = () => {
        const strip = rules.strips[n] as readonly number[];
        const place = ((at[n] as number) + 0.5) / strip.length;
        if (++n === at.length) rng.next = real;
        return place;
      };
    };
    const card = () => machine.view(0).bought as Bought;
    /** So many seconds, and what came out in them. */
    const waits = (seconds: number) => {
      let much = 0;
      for (let t = 0; t < seconds; t += 1 / 60) {
        for (const paid of machine.step(1 / 60)) much += paid.much;
      }
      return much;
    };
    /** The next pull is the jackpot. */
    const lucky = () => shows(...(rules.jackpot?.shows ?? []).map((sign) => sign ?? 0));
    return { house, machine, rules, lucky, card, waits };
  }

  test("every kind of house has a machine of its own, and each is as it says", () => {
    expect(new Set(MACHINES.map((m) => m.signs.map((s) => s.id).join())).size).toBe(4);
    for (const m of MACHINES) expect(problemsOf(m)).toEqual([]);
  });
  test("whatever a card costs, everything it pays is in whole dollars", () => {
    for (const l of LEVELS) {
      for (const price of new House(l, FREE).cards) {
        const { pays, line, full } = MACHINES[l];
        for (const parts of [...Object.values(pays), line, full]) {
          expect(Number.isInteger((parts * price) / PARTS)).toBe(true);
        }
      }
    }
  });

  test("a card costs its price once, and every dollar of it is somewhere", () => {
    for (const l of LEVELS) {
      const { house, machine, rules, card, waits } = rigged(l);
      let cash = 5000;
      const price = house.cards[0] as number;
      for (let cards = 0; cards < 12; cards++) {
        expect(machine.ask(0, BUY, price, cash)).toBe(price);
        cash -= price;
        // They have one, so there is no other to buy.
        expect(machine.ask(0, BUY, price, cash)).toBe(0);
        while (!isOver(card().card)) {
          expect(machine.ask(0, PULL, 0, cash)).toBe(0);
          const { round } = machine.view(0);
          // Not two at a time.
          machine.ask(0, PULL, 0, cash);
          expect(machine.view(0).round).toBe(round);
          cash += waits(SPINS + 7);
          const [square] = ready(rules, card().card);
          const [won, before] = [card().won, card().card.coins];
          machine.ask(0, square === undefined ? SKIP : TICK + square, 0, cash);
          cash += waits(1);
          expect(card().won - won).toBe(((card().card.coins - before) * price) / PARTS);
          expect(cash + house.won).toBe(5000);
        }
      }
    }
  });

  test("only for a price that it has, and only with the cash for it", () => {
    const { machine } = rigged(0);
    expect(machine.ask(0, PULL, 0, 100)).toBe(0);
    expect(machine.ask(0, BUY, 70, 100)).toBe(0);
    expect(machine.ask(0, BUY, 100, 99)).toBe(0);
    expect(machine.view(0).bought).toBeNull();
    expect(machine.ask(0, BUY, 100, 100)).toBe(100);
  });

  test("what they hold stays, and only that", () => {
    const { machine, card, waits } = rigged(1);
    machine.ask(0, BUY, 50, 50);
    // Before the first pull there is nothing to hold.
    machine.ask(0, pullOf([true, true, true, true, true]), 0, 0);
    expect(machine.view(0).round).toBe(1);
    expect(card().card.held).toEqual(NONE);
    waits(SPINS + 0.1);
    const { at } = card().card;
    machine.ask(0, pullOf([true, false, false, true, false]), 0, 0);
    waits(SPINS + 0.1);
    const after = card().card;
    expect([after.at[0], after.at[3]]).toEqual([at[0], at[3]]);
    expect(after.at).not.toEqual(at);
    // One place on, and three on a card.
    machine.ask(0, nudgeOf(2, 1), 0, 0);
    expect(card().card.at[2]).toBe(((after.at[2] as number) + 1) % 18);
    expect(card().card.nudges).toBe(2);
  });

  test("the jackpot is theirs when the drums stand still, once, and it belongs to the whole house", () => {
    for (const l of LEVELS) {
      const { house, machine, lucky, card, waits } = rigged(l);
      const other = new Slots(house, new Rng(9, 9), l);
      const [price, dear] = house.cards as [number, number];
      machine.ask(0, BUY, price, 9999);
      const [first, second] = machine.view(0).pots as [number, number];
      // Every price has a jackpot of its own, as much bigger as a card costs.
      expect(second / first).toBeCloseTo(dear / price, 1);
      lucky();
      machine.ask(0, PULL, 0, 0);
      expect(waits(SPINS - 0.1)).toBe(0);
      // Nothing in what a page hears says it, but the signs themselves.
      expect(card().won).toBe(0);
      const much = waits(2);
      expect(much).toBeGreaterThanOrEqual(first);
      expect(much).toBeLessThan(first + price / 20);
      expect(card()).toMatchObject({ won: much, card: { jackpot: much, turn: 1 } });
      // A new one begins, at every machine in the house.
      expect(other.view(0).pots).toEqual(machine.view(0).pots);
      expect(machine.view(0).pots[0]).toBe(first);
      expect(machine.view(0).pots[1]).toBe(second);
      waits(7);
      // Four of the five are held, and the fifth comes again: that is no second one.
      lucky();
      machine.ask(0, pullOf([true, true, true, true, false]), 0, 0);
      expect(waits(SPINS + 8)).toBe(0);
    }
  });

  test("whoever stands up finds their card as they left it, and nobody else gets it", () => {
    const { machine, lucky, card, waits } = rigged(3);
    machine.ask(0, BUY, 250, 250);
    machine.ask(0, PULL, 0, 0);
    waits(SPINS + 0.1);
    const before = card();
    expect(machine.leave(0)).toBe(0);
    machine.sit(0, "somebody else");
    expect(machine.view(0).bought).toBeNull();
    machine.leave(0);
    machine.sit(0, "me");
    expect(card()).toEqual(before);
    // With the jackpot on its way they get it at once.
    lucky();
    machine.ask(0, PULL, 0, 0);
    const [pot] = machine.view(0).pots as [number];
    expect(machine.leave(0)).toBe(pot);
    machine.sit(0, "me");
    expect(waits(10)).toBe(0);
  });

  test("a save gives back what the turns that are left did cost", () => {
    const { machine, waits } = rigged(2);
    expect(machine.owed(0)).toBe(0);
    machine.ask(0, BUY, 100, 100);
    expect(machine.owed(0)).toBe(100);
    for (let turn = 0; turn < 3; turn++) {
      machine.ask(0, PULL, 0, 0);
      waits(SPINS + 0.1);
      machine.ask(0, SKIP, 0, 0);
    }
    expect(machine.owed(0)).toBe(66);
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
