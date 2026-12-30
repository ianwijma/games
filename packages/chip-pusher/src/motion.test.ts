import { describe, expect, it } from "vitest";
import type { Table } from "./engine";
import { createMotion, PLACE } from "./motion";

type Piece = { serial: number; pose: number[] };
/** A table that is only a list of pieces: x y z, the turn as x y z, tag, kind. */
const table = (pieces: Piece[], shelfZ = 0, flapsOut = 0) =>
  ({
    places: pieces.length,
    poses: () => new Float32Array(pieces.flatMap((p) => p.pose)),
    serials: () => new Uint32Array(pieces.map((p) => p.serial)),
    shelfZ,
    flapsOut,
  }) as unknown as Table;
const chip = (serial: number, x: number, turn = [0, 0, 0], tag = 7): Piece => ({
  serial,
  pose: [x, 0, 0, ...turn, tag, 0],
});
const at = (data: Float32Array, i: number) => [...data.subarray(i * PLACE, (i + 1) * PLACE)];

describe("motion", () => {
  it("shows a place between the last two steps", () => {
    const motion = createMotion();
    motion.keep(table([chip(1, 0)], 4, 0));
    motion.keep(table([chip(1, 10)], 6, 1));
    const { chips, shelfZ, flaps } = motion.between(0.25);
    expect(chips.count).toBe(1);
    expect(at(chips.data, 0)).toEqual([2.5, 0, 0, 0, 0, 0, 1, 7]);
    expect(shelfZ).toBeCloseTo(4.5);
    expect(flaps).toBeCloseTo(0.25);
  });

  it("keeps chips of other sizes apart, and does not take them for prizes", () => {
    const motion = createMotion();
    const big = { serial: 2, pose: [3, 0, 0, 0, 0, 0, 4, 18] };
    motion.keep(table([chip(1, 0), big]));
    const { chips, sized, prizes } = motion.between(1);
    expect(chips.count).toBe(1);
    // Of size 1 there is none, and one of size 2.
    expect(sized.map(({ count }) => count)).toEqual([0, 1]);
    expect(at((sized[1] as { data: Float32Array }).data, 0)).toEqual([3, 0, 0, 0, 0, 0, 1, 4]);
    expect(prizes.every(({ count }) => count === 0)).toBe(true);
  });

  it("does not let a new piece come from where the old one was", () => {
    const motion = createMotion();
    motion.keep(table([chip(1, -100)]));
    motion.keep(table([chip(2, 10), chip(3, 5)]));
    const { chips } = motion.between(0);
    expect(at(chips.data, 0)[0]).toBe(10);
    expect(at(chips.data, 1)[0]).toBe(5);
  });

  it("turns the short way", () => {
    const motion = createMotion();
    // Just under and just over half a turn: their fourth number is positive in both.
    const [a, b] = [Math.sin(1.5), -Math.sin(1.5)];
    motion.keep(table([chip(1, 0, [0, a, 0])]));
    motion.keep(table([chip(1, 0, [0, b, 0])]));
    const turn = at(motion.between(0.5).chips.data, 0).slice(3, 7);
    expect(Math.abs(turn[1] as number)).toBeCloseTo(1);
    expect(turn[3]).toBeCloseTo(0);
  });

  it("keeps cards apart and leaves out empty places", () => {
    const motion = createMotion();
    const none = { serial: 4, pose: [0, 0, 0, 0, 0, 0, 0, -1] };
    const card = { serial: 5, pose: [1, 2, 3, 0, 0, 0, 51, 1] };
    const prize = { serial: 7, pose: [4, 5, 6, 0, 0, 0, 8, 3] };
    motion.keep(table([none, card, chip(6, 9), prize]));
    const { chips, cards, prizes } = motion.between(1);
    expect([chips.count, cards.count]).toEqual([1, 1]);
    expect(at(cards.data, 0)).toEqual([1, 2, 3, 0, 0, 0, 1, 51]);
    // The second kind of prize. The first was never there.
    expect(prizes.map(({ count }) => count)).toEqual([0, 1]);
    expect(at((prizes[1] as { data: Float32Array }).data, 0)[0]).toBe(4);
  });

  it("grows with the table", () => {
    const motion = createMotion();
    const many = Array.from({ length: 3000 }, (_, i) => chip(i + 1, i));
    motion.keep(table(many.slice(0, 5)));
    motion.keep(table(many));
    const { chips } = motion.between(1);
    expect(chips.count).toBe(3000);
    expect(at(chips.data, 2999)[0]).toBe(2999);
  });
});
