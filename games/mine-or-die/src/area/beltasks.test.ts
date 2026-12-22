/**
 * What a page may ask of the owner about belts, and how a page follows the owner's belt stream (2C,
 * "Belts on guests"): a hostile guest's acknowledgements cannot grow the owner's record of the seat,
 * the chunks a page asks for are all asked for (fifty at a time, none dropped), and a new stream
 * (another world) makes the page start its belts over.
 */
import { describe, expect, it } from "vitest";
import { createRig } from "../testing";
import { ANCHOR, chunkKeyOf, FORGET, packItem, runId } from "./beltnet";
import { advanceStore, applyBeltPiece, newBeltStore, takeAsks } from "./beltstore";
import { areaAck } from "./host";
import { link } from "./link";

describe("a guest's acknowledgements about belts", () => {
  it("name only chunks the seat holds belt news of, and a bounded list at a time", () => {
    const rig = createRig(1);
    for (let x = 58; x <= 68; x++) rig.put("belt", x, 70, 0);
    rig.fill(60, 70, [["coal", 2]], 12);
    rig.place(0, 63, 72);
    const l = link(rig, 0);
    l.step();
    rig.run(7);
    l.step();
    const seat = rig.world.area.seats.get(l.id);
    const belts = seat?.belts;
    if (!belts) throw new Error("the seat has no belt record");
    const held = [...belts.byChunk.keys()];
    expect(held.length).toBeGreaterThan(0);

    // 500 acknowledgements of 400 well formed keys each, none of a chunk the seat holds.
    for (let a = 0; a < 500; a++) {
      const bl = Array.from({ length: 400 }, (_, i) => `${1000 + a},${2000 + i}`);
      areaAck(rig.world, l.id, { bl });
    }
    expect(belts.resync.size).toBe(0);

    // A held chunk is taken, but only within the first 50 names of one message.
    areaAck(rig.world, l.id, { bl: [held[0]] });
    expect(belts.resync.has(held[0] as string)).toBe(true);
    belts.resync.clear();
    const filler = Array.from({ length: 50 }, (_, i) => `${3000 + i},1`);
    areaAck(rig.world, l.id, { bl: [...filler, held[0]] });
    expect(belts.resync.size).toBe(0);
  });
});

describe("the chunks a page asks to be told again", () => {
  it("are all asked for, fifty to a message, none dropped", () => {
    const store = newBeltStore();
    const all = Array.from({ length: 120 }, (_, i) => `${i},0`);
    for (const k of all) store.stale.add(k);
    const first = takeAsks(store);
    const second = takeAsks(store);
    const third = takeAsks(store);
    expect(first).toHaveLength(50);
    expect(second).toHaveLength(50);
    expect(third).toHaveLength(20);
    expect(takeAsks(store)).toBeUndefined();
    expect([...(first ?? []), ...(second ?? []), ...(third ?? [])]).toEqual(all);
  });
});

describe("a page that was hidden for over a minute", () => {
  const piece = (t: number, key: string, news: number[]): Record<string, unknown> => ({
    k: "bl",
    t,
    c: [[key, news]],
  });
  const line = [ANCHOR, 5, 4, -1, 0, packItem(10, 0)];

  it("asks again for a chunk with no belts that got a line meanwhile", () => {
    const store = newBeltStore();
    advanceStore(store, 100);
    // The news of the new line waits in the inbox (its tick is not reached) when the page wakes.
    expect(applyBeltPiece(store, piece(5000, "3,4", line))).toBe(true);
    advanceStore(store, 100 + 2000);
    expect(store.inbox).toHaveLength(0);
    expect(takeAsks(store)).toContain("3,4");
  });

  it("shows the new line once the owner answers, and drops a line removed meanwhile", () => {
    const store = newBeltStore();
    advanceStore(store, 100);
    store.net.runs.set(runId(7, 7, 0), {
      id: runId(7, 7, 0),
      length: 1,
      total: 16,
      items: [],
      blocked: false,
      to: -1,
    });
    expect(applyBeltPiece(store, piece(5000, "3,4", line))).toBe(true);
    advanceStore(store, 100 + 2000);
    const asks = takeAsks(store) ?? [];
    expect(asks).toContain("3,4");
    expect(asks).toContain("7,7");
    // The owner's answer: the new chunk's line, and nothing for the chunk whose line is gone.
    expect(applyBeltPiece(store, piece(2100, "3,4", [FORGET]))).toBe(true);
    expect(applyBeltPiece(store, piece(2100, "3,4", line))).toBe(true);
    expect(applyBeltPiece(store, piece(2100, "7,7", [FORGET]))).toBe(true);
    advanceStore(store, 2100);
    const ids = [...store.net.runs.keys()].map(chunkKeyOf);
    expect(ids).toContain("3,4");
    expect(ids).not.toContain("7,7");
  });
});

describe("a new belt stream", () => {
  const run = (s: number | undefined, t: number): Record<string, unknown> => ({
    k: "bl",
    t,
    ...(s !== undefined && { s }),
    c: [["3,4", [ANCHOR, 5, 4, -1, 0, packItem(10, 0)]]],
  });

  it("drops what the page knew, its clock and its asks; the same stream keeps them", () => {
    const store = newBeltStore();
    expect(applyBeltPiece(store, run(7, 5000))).toBe(true);
    expect(store.stream).toBe(7);
    expect(store.latest).toBe(5000);
    store.stale.add("3,4");
    store.net.runs.set(1, { id: 1, length: 1, total: 16, items: [], blocked: false, to: -1 });
    store.net.tick = 4990;
    expect(applyBeltPiece(store, run(7, 5010))).toBe(true);
    expect(store.latest).toBe(5010);
    expect(store.net.runs.size).toBe(1);
    expect(store.stale.has("3,4")).toBe(true);

    // Another world: its ticks start again, nothing of the old one is left.
    const gen = store.net.gen;
    expect(applyBeltPiece(store, run(8, 12))).toBe(true);
    expect(store.stream).toBe(8);
    expect(store.latest).toBe(12);
    expect(store.net.runs.size).toBe(0);
    expect(store.net.tick).toBe(-1);
    expect(store.net.gen).toBeGreaterThan(gen);
    expect(store.stale.size).toBe(0);
    expect(store.inbox).toHaveLength(1);
  });

  it("is told by an owner that tells none (0), and refuses a stream that is not one", () => {
    const store = newBeltStore();
    expect(applyBeltPiece(store, run(undefined, 30))).toBe(true);
    expect(store.stream).toBe(0);
    expect(applyBeltPiece(store, run(-1, 40))).toBe(false);
    expect(applyBeltPiece(store, run(1.5, 40))).toBe(false);
    expect(applyBeltPiece(store, run(2 ** 31, 40))).toBe(false);
    expect(store.latest).toBe(30);
  });
});
