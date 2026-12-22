/**
 * `unpaired` matches the seat's predicted items to the real ones: order and kind first, distance a
 * limit and a tie-break. A take is the item that is really gone, even when the item behind it sits
 * within `MATCH` of where the gone one was (items on a full belt are 4 ticks apart, `MATCH` is 6).
 */
import { describe, expect, it } from "vitest";
import { packItem } from "./beltnet";
import { unpaired } from "./beltsend";

const ORE = 0;
const COAL = 2;

/** Items front first from `[kind, place]` pairs. */
const items = (...list: [number, number][]) =>
  list.map(([k, c]) => ({ k, c, p: c, packed: packItem(c, k) }));
const real = (...list: [number, number][]) => list.map(([k, c]) => ({ k, c }));

describe("unpaired", () => {
  it("is nothing when every item has its partner", () => {
    expect(unpaired(items([ORE, 12], [ORE, 8]), real([ORE, 13], [ORE, 9]))).toEqual({
      takes: [],
      adds: [],
    });
  });

  it("takes the middle one of three equal items, not the last", () => {
    const out = unpaired(items([ORE, 12], [ORE, 8], [ORE, 4]), real([ORE, 12], [ORE, 4]));
    expect(out).toEqual({ takes: [1], adds: [] });
  });

  it("takes the front one of three equal items, not the last", () => {
    const out = unpaired(items([ORE, 12], [ORE, 8], [ORE, 4]), real([ORE, 8], [ORE, 4]));
    expect(out).toEqual({ takes: [0], adds: [] });
  });

  it("takes the front one while the rest are a little ahead already (closing up)", () => {
    const out = unpaired(items([ORE, 12], [ORE, 8], [ORE, 4]), real([ORE, 10], [ORE, 6]));
    expect(out).toEqual({ takes: [0], adds: [] });
  });

  it("tells an add and a take in the same save tick", () => {
    const out = unpaired(
      items([ORE, 40], [ORE, 36], [ORE, 32]),
      real([ORE, 36], [ORE, 32], [ORE, 10]),
    );
    // The front is gone and one came on at the back: 36 and 32 are partners, not shifted by one.
    expect(out).toEqual({ takes: [0], adds: [2] });
  });

  it("takes the item of the right kind in a mixed row", () => {
    const out = unpaired(
      items([COAL, 12], [ORE, 8], [ORE, 4], [COAL, 0]),
      real([ORE, 11], [ORE, 7], [COAL, 3]),
    );
    expect(out).toEqual({ takes: [0], adds: [] });
  });

  it("does not pair items of other kinds or farther than MATCH", () => {
    const out = unpaired(items([ORE, 12]), real([COAL, 12], [ORE, 40]));
    expect(out).toEqual({ takes: [0], adds: [0, 1] });
  });
});
