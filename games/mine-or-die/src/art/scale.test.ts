/** The bitmap scale of the sprite cache: sharp at the closest zoom, within a memory cap. */
import { describe, expect, it } from "vitest";
import { ZOOM_MAX } from "../client/geometry";
import { iconScale, ROCK_SCALE_MAX, SPRITE_SCALE_MAX, spriteScale } from "./sprites";

describe("spriteScale", () => {
  it("covers devicePixelRatio x the closest zoom, rounded up", () => {
    expect(spriteScale(1)).toBe(2);
    expect(spriteScale(1.25)).toBe(3);
    expect(spriteScale(1.5)).toBe(3);
    expect(spriteScale(2)).toBe(4);
  });

  it("is capped, and never below 1", () => {
    expect(spriteScale(3)).toBe(SPRITE_SCALE_MAX);
    expect(spriteScale(10)).toBe(SPRITE_SCALE_MAX);
    expect(spriteScale(0)).toBe(1);
    expect(spriteScale(Number.NaN)).toBe(2);
  });

  it("is never upscaled at the closest zoom where the cap allows", () => {
    for (const dpr of [1, 1.25, 1.5, 1.75, 2]) {
      expect(spriteScale(dpr)).toBeGreaterThanOrEqual(dpr * ZOOM_MAX - 1e-9);
    }
  });

  it("matches the camera's closest zoom", () => {
    expect(spriteScale(1)).toBe(Math.ceil(ZOOM_MAX));
  });

  it("keeps the big mountain sprites under their own cap", () => {
    expect(ROCK_SCALE_MAX).toBeLessThan(SPRITE_SCALE_MAX);
  });
});

describe("iconScale", () => {
  it("is at least 2 and follows the pixel ratio up to the cap", () => {
    expect(iconScale(1)).toBe(2);
    expect(iconScale(2)).toBe(2);
    expect(iconScale(3)).toBe(3);
    expect(iconScale(9)).toBe(SPRITE_SCALE_MAX);
  });
});
