import { describe, expect, it } from "vitest";
import { SOUND } from "../../tuning";
import type { EffectName } from "./effects";
import { createMixer, panAt, placeWish, plainWish, volumeAt, type Wish } from "./mixer";

const wish = (name: EffectName, own: boolean, distance: number): Wish => ({
  name,
  own,
  distance,
  volume: volumeAt(distance),
  pan: 0,
});

const names = (ws: readonly Wish[]): string[] =>
  ws.map((w) => `${w.name}${w.own ? "!" : ""}@${w.distance}`);

describe("distance and pan", () => {
  it("is full at your feet, falls, and is silent at the edge of hearing", () => {
    const h = SOUND.hearingTiles;
    expect(volumeAt(0)).toBe(1);
    expect(volumeAt(h / 2)).toBeCloseTo(0.5 ** 1.5, 6);
    expect(volumeAt(h)).toBe(0);
    expect(volumeAt(h + 5)).toBe(0);
    expect(volumeAt(3)).toBeGreaterThan(volumeAt(6));
  });

  it("pans to the side of the sound, 0.7 at the edge, never more", () => {
    const h = SOUND.hearingTiles;
    expect(panAt(0)).toBe(0);
    expect(panAt(h)).toBeCloseTo(0.7, 6);
    expect(panAt(-h)).toBeCloseTo(-0.7, 6);
    expect(panAt(h * 3)).toBeCloseTo(0.7, 6);
    expect(panAt(h / 2)).toBeCloseTo(0.35, 6);
  });

  it("places a wish from a listener and a place", () => {
    const w = placeWish(wish("step", false, 0), "mineHit", false, 10, 10, 13, 14);
    expect(w.name).toBe("mineHit");
    expect(w.distance).toBe(5);
    expect(w.volume).toBeCloseTo(volumeAt(5), 6);
    expect(w.pan).toBeGreaterThan(0);
    const plain = plainWish(w, "newDay");
    expect(plain).toMatchObject({ name: "newDay", own: true, volume: 1, pan: 0, distance: 0 });
  });
});

describe("the mixer", () => {
  it("plays your own first, then the nearest", () => {
    const m = createMixer();
    const out = m.mix(
      [
        wish("mineHit", false, 9),
        wish("chopHit", false, 2),
        wish("select", true, 0),
        wish("treeFall", false, 5),
      ],
      1000,
    );
    expect(names(out)).toEqual(["select!@0", "chopHit@2", "treeFall@5", "mineHit@9"]);
  });

  it("keeps the nearest of one effect in a frame (the gap)", () => {
    const m = createMixer();
    const out = m.mix(
      [wish("mineHit", false, 9), wish("mineHit", false, 3), wish("mineHit", false, 6)],
      1000,
    );
    expect(names(out)).toEqual(["mineHit@3"]);
  });

  it("leaves a gap of 60 ms, 80 for place, remove and turn, 90 for step", () => {
    const m = createMixer();
    const at = (name: EffectName, now: number): number => m.mix([wish(name, false, 1)], now).length;
    expect([at("select", 0), at("select", 59), at("select", 60)]).toEqual([1, 0, 1]);
    for (const name of ["place", "remove", "turn"] as const) {
      expect([at(name, 1000), at(name, 1079), at(name, 1080)]).toEqual([1, 0, 1]);
    }
    expect([at("step", 2000), at("step", 2089), at("step", 2090)]).toEqual([1, 0, 1]);
  });

  it("counts your own and the others' apart", () => {
    const m = createMixer();
    expect(m.mix([wish("place", true, 0), wish("place", false, 4)], 500)).toHaveLength(2);
    // Both gaps run on: neither plays again at once.
    expect(m.mix([wish("place", true, 0), wish("place", false, 4)], 520)).toHaveLength(0);
    expect(m.mix([wish("place", true, 0)], 600)).toHaveLength(1);
    expect(m.mix([wish("place", false, 4)], 540)).toHaveLength(0);
  });

  it("counts effects apart", () => {
    const m = createMixer();
    expect(m.mix([wish("select", false, 1), wish("open", false, 1)], 100)).toHaveLength(2);
  });

  it("drops what is out of hearing, and it takes no gap", () => {
    const m = createMixer();
    const far = wish("mineHit", false, SOUND.hearingTiles + 1);
    expect(m.mix([far], 100)).toHaveLength(0);
    expect(m.mix([wish("mineHit", false, 2)], 101)).toHaveLength(1);
  });

  it("a dropped far one does not shut out a near one of the same frame", () => {
    const m = createMixer();
    const out = m.mix([wish("mineHit", false, 20), wish("mineHit", false, 12)], 100);
    expect(names(out)).toEqual(["mineHit@12"]);
  });

  it("a clock that went back plays, and an empty frame plays nothing", () => {
    const m = createMixer();
    expect(m.mix([], 100)).toHaveLength(0);
    m.mix([wish("select", true, 0)], 5000);
    expect(m.mix([wish("select", true, 0)], 10)).toHaveLength(1);
  });

  it("a new mixer knows no gaps", () => {
    const m = createMixer();
    m.mix([wish("select", true, 0)], 100);
    expect(m.mix([wish("select", true, 0)], 110)).toHaveLength(0);
    expect(createMixer().mix([wish("select", true, 0)], 120)).toHaveLength(1);
  });

  it("keeps the order of equals (stable)", () => {
    const m = createMixer();
    const a = wish("open", true, 0);
    const b = wish("close", true, 0);
    const c = wish("select", true, 0);
    expect(m.mix([a, b, c], 0)).toEqual([a, b, c]);
  });
});
