/**
 * What the owner tells a seat of the items on belts (2C, "Belts on guests"): nothing while the belts
 * flow on their own (also across the edge between two chunks), a whole run when it is new to the
 * page, joined, split or turned, and every run again after a reconnect; every piece within the
 * limit. The page's side is in `client/belt*.test.ts`.
 */
import { AREA_PIECE_BYTES } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { createRig, type Rig } from "../testing";
import { ANCHOR, FORGET, GONE } from "./beltnet";
import { link } from "./link";
import { hostIdOf, type Json, pieceBytes } from "./wire";

type Piece = { k: string; t: number; c: [string, ...number[][]][] };

const belts = (pieces: Json[]): Piece[] =>
  pieces.filter((p) => (p as Piece).k === "bl") as unknown as Piece[];
const news = (pieces: Json[]): number[][] =>
  belts(pieces).flatMap((p) => p.c.flatMap(([, ...n]) => n));
const bytes = (pieces: Json[]): number =>
  belts(pieces).reduce((n, p) => n + JSON.stringify(p).length, 0);

/** A closed ring of belts over the edge between chunks (3, 4) and (4, 4), items on every belt. */
function ring(rig: Rig): [number, number][] {
  const tiles: [number, number][] = [];
  const put = (x: number, y: number, rot: 0 | 1 | 2 | 3): void => {
    rig.put("belt", x, y, rot);
    rig.fill(x, y, [["coal", 2]], 12);
    tiles.push([x, y]);
  };
  for (let x = 58; x <= 68; x++) put(x, 70, 0);
  for (let y = 70; y <= 74; y++) put(69, y, 1);
  for (let x = 69; x >= 59; x--) put(x, 75, 2);
  for (let y = 75; y >= 71; y--) put(58, y, 3);
  return tiles;
}

describe("the owner's belt news", () => {
  it("is nothing while the belts flow on their own, a ring over a chunk edge included", () => {
    const rig = createRig(1);
    ring(rig);
    rig.place(0, 63, 72);
    const l = link(rig, 0);
    // The first looks tell every run; then the belts go round for a long time.
    l.step();
    rig.run(7);
    l.step();
    let sent = 0;
    let told = 0;
    for (let i = 0; i < 60; i++) {
      rig.run(7);
      const pieces = l.step();
      sent += bytes(pieces);
      told += news(pieces).length;
    }
    // No news at all: only the clock now and then (a piece of about 45 bytes every 14 ticks).
    expect(told).toBe(0);
    expect(sent).toBeLessThan(100 * ((60 * 7) / 20));
  });

  it("tells a whole run when it is new, joined, split or turned, and says nothing of the others", () => {
    const rig = createRig(1);
    for (let x = 50; x <= 58; x++) rig.put("belt", x, 70, 0);
    for (let x = 60; x <= 62; x++) rig.put("belt", x, 70, 0);
    rig.fill(51, 70, [["coal", 1]], 8);
    rig.place(0, 56, 72);
    const l = link(rig, 0);
    const first = news(l.step());
    // New: each run, whole. (Two runs: 50-58 and 60-62.)
    expect(first.filter((n) => n[0] === ANCHOR)).toHaveLength(2);
    rig.run(7);
    expect(news(l.step()).filter((n) => n[0] === ANCHOR)).toHaveLength(0);
    // Joined: the belt between makes one run; the two before are told again as the one.
    rig.put("belt", 59, 70, 0);
    rig.run(7);
    const joined = news(l.step());
    expect(joined.filter((n) => n[0] === ANCHOR).map((n) => n[2])).toEqual([13]);
    expect(joined.filter((n) => n[0] === GONE)).toHaveLength(1);
    // Split: taking a belt out makes two.
    delete rig.world.chunks["3,4"]?.b?.[(70 % 16) * 16 + (55 % 16)];
    delete rig.world.chunks["3,4"]?.belt?.[(70 % 16) * 16 + (55 % 16)];
    rig.run(7);
    expect(news(l.step()).filter((n) => n[0] === ANCHOR)).toHaveLength(2);
    // Turned: a belt that faces another way makes a different run.
    rig.put("belt", 52, 70, 1);
    rig.run(7);
    expect(news(l.step()).filter((n) => n[0] === ANCHOR).length).toBeGreaterThanOrEqual(1);
  });

  it("tells every run again, whole, after a reconnect", () => {
    const rig = createRig(1);
    ring(rig);
    rig.place(0, 63, 72);
    const l = link(rig, 0);
    l.step();
    rig.run(7);
    l.step();
    l.reconnect();
    rig.run(7);
    const again = news(l.step());
    const anchors = again.filter((n) => n[0] === ANCHOR);
    expect(anchors.length).toBeGreaterThanOrEqual(2);
    // Each carries its run's items (the ring has 2 on every belt).
    const items = anchors.reduce((n, a) => n + (a.length - 5), 0);
    expect(items).toBe(2 * (11 + 5 + 11 + 5));
    expect(again.filter((n) => n[0] === FORGET)).toHaveLength(0);
  });

  it("keeps every piece within the limit, in a chunk of full belts", () => {
    const rig = createRig(1);
    for (let y = 64; y < 80; y++) {
      for (let x = 48; x < 64; x++) {
        rig.put("belt", x, y, ((x >> 1) + (y >> 1)) % 4 === 0 ? 1 : 0);
        rig.fill(x, y, [
          ["iron-ore", 2],
          ["copper-ore", 2],
        ]);
      }
    }
    rig.place(0, 56, 72);
    const l = link(rig, 0);
    const sent = l.step();
    const host = hostIdOf(rig.head.seats);
    expect(belts(sent).length).toBeGreaterThan(0);
    for (const p of belts(sent)) {
      expect(pieceBytes(host, p as unknown as Json)).toBeLessThanOrEqual(AREA_PIECE_BYTES);
    }
  });
});
