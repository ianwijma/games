/**
 * `whole` of an installed chunk: new for every full install, carried on by diffs. Sound reads a
 * chunk's changes only inside one `whole` (4-sound, "Live chunk changes").
 */
import { describe, expect, it } from "vitest";
import {
  applyArea,
  chunkContent,
  chunkWhole,
  createAreaCache,
  evictChunk,
  resetArea,
} from "./guest";
import type { ChunkPart } from "./wire";

const BL = "0".repeat(64);

const full = (key: string, ver: number, p: ChunkPart = { bl: BL }) => ({
  k: "ch",
  key,
  ver,
  i: 0,
  n: 1,
  p,
});
const diff = (key: string, ver: number, from: number, p: ChunkPart) => ({
  k: "ch",
  key,
  ver,
  from,
  i: 0,
  n: 1,
  p,
});

describe("chunkWhole", () => {
  it("is undefined for a chunk that is not installed", () => {
    expect(chunkWhole(createAreaCache(), "0,0")).toBeUndefined();
  });

  it("a full install gets a number, each chunk its own", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    applyArea(cache, full("1,0", 1));
    const a = chunkWhole(cache, "0,0");
    const b = chunkWhole(cache, "1,0");
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    expect(a).not.toBe(b);
  });

  it("chunkContent is the installed content, a new object for each version", () => {
    const cache = createAreaCache();
    expect(chunkContent(cache, "0,0")).toBeUndefined();
    applyArea(cache, full("0,0", 1));
    const first = chunkContent(cache, "0,0");
    expect(first?.tr).toEqual({});
    applyArea(cache, diff("0,0", 2, 1, { set: { tr: { "7": 0 } } }));
    const second = chunkContent(cache, "0,0");
    expect(second).not.toBe(first);
    expect(second?.tr).toEqual({ "7": 0 });
    expect(first?.tr).toEqual({});
  });

  it("a diff carries it on", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    const first = chunkWhole(cache, "0,0");
    applyArea(cache, diff("0,0", 2, 1, { set: { tr: { "7": 0 } } }));
    applyArea(cache, diff("0,0", 3, 2, { del: { tr: ["7"] } }));
    expect(chunkWhole(cache, "0,0")).toBe(first);
  });

  it("a diff that was ignored changes nothing", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    const first = chunkWhole(cache, "0,0");
    // Built on a version the page does not hold.
    applyArea(cache, diff("0,0", 5, 4, { set: { tr: { "7": 0 } } }));
    expect(chunkWhole(cache, "0,0")).toBe(first);
  });

  it("a full chunk again, even of the same version, is a new whole", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    const first = chunkWhole(cache, "0,0");
    applyArea(cache, full("0,0", 1));
    expect(chunkWhole(cache, "0,0")).not.toBe(first);
    const second = chunkWhole(cache, "0,0");
    // A renumbered version after a reload of the owner's world.
    applyArea(cache, full("0,0", 1, { set: { tr: { "3": 0 } }, bl: BL }));
    expect(chunkWhole(cache, "0,0")).not.toBe(second);
  });

  it("a chunk let go and sent again is a new whole", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    const first = chunkWhole(cache, "0,0");
    evictChunk(cache, "0,0");
    expect(chunkWhole(cache, "0,0")).toBeUndefined();
    applyArea(cache, full("0,0", 2));
    expect(chunkWhole(cache, "0,0")).not.toBe(first);
  });

  it("a new stream keeps what was seen; the next full chunk is a new whole", () => {
    const cache = createAreaCache();
    applyArea(cache, full("0,0", 1));
    const first = chunkWhole(cache, "0,0");
    resetArea(cache);
    expect(chunkWhole(cache, "0,0")).toBe(first);
    applyArea(cache, full("0,0", 1));
    expect(chunkWhole(cache, "0,0")).not.toBe(first);
  });
});
