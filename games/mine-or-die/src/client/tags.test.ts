import { describe, expect, it } from "vitest";
import { tagLifts } from "./tags";

const at = (seat: number, x: number, y: number, visible = true) => ({ seat, x, y, visible });

describe("tagLifts", () => {
  it("leaves tags that are apart where they are", () => {
    expect(tagLifts([at(0, 100, 100), at(1, 300, 100), at(2, 100, 200)]).size).toBe(0);
  });

  it("lifts a tag that would cover another, one tag height per overlap", () => {
    const lifts = tagLifts([at(0, 100, 100), at(1, 110, 100), at(2, 95, 100)]);
    expect(lifts.has(0)).toBe(false);
    expect(lifts.get(1)).toBe(22);
    expect(lifts.get(2)).toBe(44);
  });

  it("ignores tags that are off screen", () => {
    expect(tagLifts([at(0, 100, 100, false), at(1, 100, 100)]).size).toBe(0);
  });
});
