/// <reference types="node" />
/** The coin pusher: what the owner's device believes of a page, and the real coins on that page. */
import { readFileSync } from "node:fs";
import { type Engine, loadEngine, type Table } from "@games/chip-pusher";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { APART, type Kept, startPush, whatOf } from "../designer/pusher/push";
import { Rng } from "../map/num";
import { prizeOf, prizesIn } from "./prizes";
import {
  BLUE,
  CARDS,
  chipAt,
  DROP,
  EACH,
  LIT,
  LOST,
  METER,
  outOf,
  Pusher,
  TABLE,
  VALUES,
  WAITS,
  WINDOW,
  WON,
  WORTH,
  worthOf,
} from "./pusher";
import type { Machine, PusherView } from "./pusherview";

vi.setConfig({ testTimeout: 60_000 });
const RICH = 1_000_000;
const machineOf = (machine: Machine, seed = 1, price = WORTH) =>
  new Pusher({ machine, price, big: "darkfull", house: null }, new Rng(seed, 5, 6));
const viewOf = (p: Pusher): PusherView => ({ ...p.view(0), sum: 0, mates: [] });
/** So many coins, as fast as it takes them. */
function drops(p: Pusher, count: number) {
  for (let n = 0; n < count; n++) {
    p.step(WAITS);
    expect(p.ask(0, DROP, p.view(0).price, RICH)).toBe(p.view(0).price);
  }
}
/** What they get for so many that fell over the front. */
function falls(p: Pusher, count: number, value = 0): number {
  let much = 0;
  for (let left = count; left > 0; left -= 40) {
    expect(p.ask(0, outOf(value, Math.min(40, left)), 0, RICH)).toBe(0);
    for (const paid of p.step(0)) much += paid.much;
  }
  return much;
}

describe("what the owner's device believes", () => {
  test("a coin is five dollars, and they do not come faster than the table can take", () => {
    const p = machineOf("coins");
    p.sit(0);
    expect(p.ask(0, DROP, WORTH, WORTH - 1)).toBe(0);
    expect(p.ask(0, DROP, 1, RICH)).toBe(0);
    let paid = 0;
    // Ten seconds of somebody who asks every step.
    for (let k = 0; k < 600; k++) {
      p.step(1 / 60);
      paid += p.ask(0, DROP, WORTH, RICH);
    }
    expect(paid / WORTH).toBe(p.view(0).round);
    expect(paid / WORTH).toBeGreaterThan(10 / WAITS - 2);
    expect(paid / WORTH).toBeLessThan((10 / WAITS) * 1.3);
  });
  test("not more comes out than can lie there", () => {
    const p = machineOf("coins");
    p.sit(0);
    const free = falls(p, 5000);
    expect(free / WORTH).toBeGreaterThan(50);
    expect(free / WORTH).toBeLessThan(200);
    expect(falls(p, 40)).toBe(0);
    drops(p, 30);
    expect(falls(p, 5000)).toBe(30 * WORTH);
  });
  test("a chip is only paid when one of that kind lies there", () => {
    const p = machineOf("chips", 3, 10);
    p.sit(0);
    const { seed } = p.view(0);
    const gold = Array.from({ length: TABLE }, (_, n) => chipAt("chips", seed, 0, n)).filter(
      (v) => v === 4,
    ).length;
    expect(falls(p, 200, 4)).toBe(gold * worthOf("chips", 10, 4));
  });
  test("a blue lamp brings something small, and all of them something big", () => {
    const p = machineOf("coins");
    p.sit(0);
    const had = p.view(0).lies.length;
    expect(had).toBeGreaterThan(0);
    const small = prizesIn("coins");
    const big = prizesIn("darkfull");
    expect(viewOf(p).big).toEqual(big);
    drops(p, METER * EACH);
    for (const [n, lamps] of BLUE.entries()) {
      falls(p, lamps * EACH - p.view(0).lit);
      expect(p.view(0).lies.length).toBe(had + n + 1);
    }
    for (const [, what, , all] of p.view(0).lies) {
      expect(small).toContain(what);
      expect(all).toBe(0);
    }
    falls(p, METER * EACH - p.view(0).lit);
    const { lies, full, lit } = p.view(0);
    expect([full, lit]).toEqual([1, 0]);
    expect(lies.filter((l) => l[3] === 1).length).toBe(1);
    expect(big).toContain(lies.at(-1)?.[1]);
  });
  test("one coin goes through one lit window", () => {
    const p = machineOf("coins");
    p.sit(0);
    p.ask(0, WINDOW, 0, RICH);
    expect(p.view(0).lit).toBe(0);
    drops(p, 2);
    for (let k = 0; k < 5; k++) p.ask(0, WINDOW, 0, RICH);
    expect(p.view(0).lit).toBe(2 * LIT);
  });
  test("a thing is theirs once, and what falls at the side is gone", () => {
    const p = machineOf("coins");
    p.sit(0);
    const [first, second] = p.view(0).lies;
    if (!first || !second) throw new Error("Nothing lies there");
    p.ask(0, WON + first[0], 0, RICH);
    p.ask(0, WON + first[0], 0, RICH);
    expect(p.step(0)).toEqual([{ seat: 0, much: 0, bet: WORTH, prize: first[1] }]);
    expect(p.view(0)).toMatchObject({ things: 1, got: first[1] });
    p.ask(0, LOST + second[0], 0, RICH);
    expect(p.step(0)).toEqual([]);
    expect(p.view(0).lies).toEqual([]);
  });
  test("a card in the truck is the jackpot, and that starts over", () => {
    const p = machineOf("chips", 2, 10);
    p.sit(0);
    const least = p.view(0).pot;
    expect(least).toBe(100);
    drops(p, 100);
    const { pot, lies } = p.view(0);
    // Four cents of every dollar.
    expect(pot).toBe(least + 40);
    const [card] = lies;
    if (!card) throw new Error("No card");
    expect(card[1]).toBeLessThan(CARDS);
    p.ask(0, WON + card[0], 0, RICH);
    expect(p.step(0)).toEqual([{ seat: 0, much: pot, bet: 10 }]);
    expect(p.view(0)).toMatchObject({ pot: least, paid: pot, things: 1 });
  });
  test("a chip is worth what it costs, over many of them", () => {
    const all = Array.from({ length: 60_000 }, (_, n) => chipAt("chips", 77, 1, n));
    const mean = all.reduce((sum, v) => sum + worthOf("chips", 10, v), 0) / all.length;
    expect(mean).toBeGreaterThan(9.5);
    expect(mean).toBeLessThan(10.5);
    expect(new Set(all).size).toBe(VALUES.length);
  });
  test("it stays as they left it, and a friend has a table of their own", () => {
    const p = machineOf("coins");
    p.sit(0, "ann");
    drops(p, 5);
    const { seed, lies } = p.view(0);
    p.sit(0, "bob");
    expect(p.view(0).seed).not.toBe(seed);
    expect(p.view(0).round).toBe(0);
    p.sit(0, "ann");
    expect(p.view(0)).toMatchObject({ seed, lies, round: 5, won: 0 });
  });
});

describe("the coins on the page", () => {
  let engine: Engine;
  beforeAll(async () => {
    const file = new URL("../../../../packages/chip-pusher/src/engine.wasm", import.meta.url);
    engine = await loadEngine(new Uint8Array(readFileSync(file)));
  });
  /** Somebody who holds the button, until so many went in. */
  function plays(p: Pusher, coins: number, kept?: Kept) {
    const dice = new Rng(3, 3, 3);
    let [paid, back, things] = [0, 0, 0];
    const say = (what: number, much: number) => {
      const cost = p.ask(0, what, much, RICH);
      paid += cost;
      return much === 0 || cost > 0;
    };
    const push = startPush(engine, viewOf(p), say, () => dice.next(), kept);
    const until = p.view(0).round + coins;
    // Slower than this it would never be ready.
    for (let s = 0; s < coins * APART * 1.5 && p.view(0).round < until; s++) {
      push.drop();
      push.step();
      for (const { much, prize } of p.step(1 / 60)) {
        back += much;
        if (prize !== undefined) things += prizeOf(prize).pays;
      }
      push.hears(viewOf(p));
    }
    expect(p.view(0).round).toBe(until);
    return { push, paid, back, things };
  }
  test("go in and come out, and the money is right", () => {
    for (const machine of ["coins", "chips"] as const) {
      const p = machineOf(machine, 4);
      p.sit(0);
      const { push, paid, back } = plays(p, 60);
      expect(paid).toBe(60 * WORTH);
      expect(back).toBe(p.view(0).won);
      expect(back).toBeGreaterThan(paid * 0.15);
      expect(back).toBeLessThan(paid * 2.5);
      // A full table, and it stays full.
      expect(push.table.onTable).toBeGreaterThan(500);
      expect(push.table.onTable).toBeLessThan(800);
    }
  });
  test("a new table gives nothing for nothing, and has a tag of its own for every coin", () => {
    for (const machine of ["coins", "chips"] as const) {
      const p = machineOf(machine, 9);
      p.sit(0);
      const said: number[] = [];
      const push = startPush(
        engine,
        viewOf(p),
        (what) => said.push(what) > 0,
        () => 0.5,
      );
      expect(push.table.onTable).toBeLessThan(TABLE);
      // One swing of the shelf and a bit.
      for (let s = 0; s < 300; s++) push.step();
      expect(said).toEqual([]);
    }
  });
  test("what comes for a lamp really falls on the table", () => {
    const p = machineOf("coins", 2);
    p.sit(0);
    const { push } = plays(p, 4);
    // Just before the last blue lamp, and then before the moon is full.
    const own = (p as unknown as { at: (seat: number) => { lit: number; blue: number } }).at(0);
    Object.assign(own, { lit: METER * EACH - 1, blue: BLUE.length });
    plays(p, 1);
    const kept = push.keep();
    const later = plays(p, 12, kept);
    const { lies, full } = p.view(0);
    expect(full).toBe(1);
    const big = lies.find((l) => l[3] === 1);
    if (!big) throw new Error("Nothing big came");
    // Long enough for the lamps to go out again.
    for (let s = 0; s < 200; s++) later.push.step();
    const poses = later.push.table.poses();
    const flat: number[] = [];
    for (let i = 0; i < poses.length; i += 8) {
      if ((poses[i + 7] as number) > 0) flat.push(whatOf(poses[i + 6] as number));
    }
    expect(flat).toContain(big[1]);
  });
  test("somebody who comes back finds every coin where it was", () => {
    const p = machineOf("coins", 6);
    p.sit(0, "ann");
    const { push } = plays(p, 10);
    const kept = push.keep();
    const lie = push.table.onTable;
    const again = startPush(
      engine,
      viewOf(p),
      () => true,
      () => 0.5,
      kept,
    );
    expect(again.table.onTable).toBe(lie);
    /** What lies there and where, by a tenth of a millimetre. */
    const places = (table: Table) => {
      const [all, poses] = [[] as string[], table.poses()];
      for (let i = 0; i < poses.length; i += 8) {
        if ((poses[i + 7] as number) < 0) continue;
        const [x, y, z, , , , tag, kind] = poses.subarray(i, i + 8);
        all.push([x, y, z].map((v) => (v as number).toFixed(1)).join(" ") + ` ${tag} ${kind}`);
      }
      return all.sort();
    };
    const [was, is] = [places(push.table), places(again.table)];
    // One on the edge of a rounding can be one tenth off.
    expect(is.filter((p) => !was.includes(p)).length).toBeLessThan(was.length * 0.05);
    // Nothing that lies there already comes once more.
    for (let s = 0; s < 60; s++) again.step();
    expect(again.table.onTable).toBeLessThanOrEqual(lie);
  });
});
