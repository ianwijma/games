import { describe, expect, it } from "vitest";
import { CARD_H, CARD_W, cardPose, hitCard, lootRotation, REVEALED_SCALE } from "./hit";

const S = 40; // pixels per world unit: the card is 40 x 56 px

describe("hitCard", () => {
  it("hits inside and misses just outside each side", () => {
    const w = (CARD_W * S) / 2;
    const h = (CARD_H * S) / 2;
    expect(hitCard(100, 100, 100, 100, S, 0)).toBe(true);
    expect(hitCard(100 + w - 0.5, 100, 100, 100, S, 0)).toBe(true);
    expect(hitCard(100 + w + 0.5, 100, 100, 100, S, 0)).toBe(false);
    expect(hitCard(100 - w - 0.5, 100, 100, 100, S, 0)).toBe(false);
    expect(hitCard(100, 100 + h - 0.5, 100, 100, S, 0)).toBe(true);
    expect(hitCard(100, 100 + h + 0.5, 100, 100, S, 0)).toBe(false);
    expect(hitCard(100, 100 - h - 0.5, 100, 100, S, 0)).toBe(false);
  });

  it("hits the corners but not past them", () => {
    const w = (CARD_W * S) / 2;
    const h = (CARD_H * S) / 2;
    for (const [sx, sy] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      expect(hitCard(100 + sx * (w - 0.5), 100 + sy * (h - 0.5), 100, 100, S, 0)).toBe(true);
      expect(hitCard(100 + sx * (w + 0.5), 100 + sy * (h + 0.5), 100, 100, S, 0)).toBe(false);
    }
  });

  it("follows the turn of the card", () => {
    const rot = Math.PI / 2; // long side now runs left to right
    const h = (CARD_H * S) / 2;
    expect(hitCard(100 + h - 0.5, 100, 100, 100, S, rot)).toBe(true);
    expect(hitCard(100 + h + 0.5, 100, 100, 100, S, rot)).toBe(false);
    expect(hitCard(100, 100 + (CARD_W * S) / 2 + 0.5, 100, 100, S, rot)).toBe(false);
    // A small drawn turn moves a corner out of the axis-aligned box.
    const r = 0.25;
    const cx = (CARD_W * S) / 2;
    const cy = (CARD_H * S) / 2;
    // The drawn top-right corner, rotated by r into screen space.
    const px = cx * Math.cos(r) - -cy * Math.sin(r);
    const py = cx * Math.sin(r) + -cy * Math.cos(r);
    expect(hitCard(100 + px * 0.98, 100 + py * 0.98, 100, 100, S, r)).toBe(true);
    expect(hitCard(100 + px * 1.05, 100 + py * 1.05, 100, 100, S, r)).toBe(false);
  });

  it("pad grows the card", () => {
    expect(hitCard(100 + (CARD_W * S) / 2 + 3, 100, 100, 100, S, 0, 4)).toBe(true);
  });

  it("a revealed card is hit upright and 1.15 times larger; others lie turned at full size", () => {
    const id = 5; // a card with a non-zero turn
    expect(lootRotation(id)).not.toBe(0);
    expect(cardPose(id, false, S)).toEqual({ scale: S, rot: lootRotation(id) });
    expect(cardPose(id, true, S)).toEqual({ scale: S * REVEALED_SCALE, rot: 0 });
    const w = (CARD_W * S) / 2;
    const up = cardPose(id, true, S);
    const flat = cardPose(id, false, S);
    // Just outside the plain card's side but inside the larger revealed one.
    const px = 100 + w * 1.1;
    expect(hitCard(px, 100, 100, 100, up.scale, up.rot)).toBe(true);
    expect(hitCard(px, 100, 100, 100, flat.scale, 0)).toBe(false);
  });

  it("lootRotation stays within a quarter radian", () => {
    for (let id = 0; id < 100; id++) expect(Math.abs(lootRotation(id))).toBeLessThanOrEqual(0.25);
  });
});
