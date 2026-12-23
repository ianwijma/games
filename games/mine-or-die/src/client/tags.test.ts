import { describe, expect, it } from "vitest";
import { tagLifts } from "./tags";

const at = (seat: number, x: number, y: number, visible = true) => ({ seat, x, y, visible });
const box = (left: number, top: number, right: number, bottom: number) => ({
  left,
  top,
  right,
  bottom,
});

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

  it("gives the old results when there are no boxes", () => {
    const tags = [at(0, 100, 100), at(1, 110, 100), at(2, 95, 100), at(3, 400, 50)];
    expect(tagLifts(tags, [])).toEqual(tagLifts(tags));
  });

  it("lifts a tag over a label until it is just clear of it", () => {
    // The label spans y 80..100; the tag's bottom edge is at 110, so it must rise 30.
    const lifts = tagLifts([at(0, 100, 110)], [box(70, 80, 130, 100)]);
    expect(lifts.get(0)).toBe(30);
  });

  it("covers the label from its bottom edge too: a tag standing right at the top edge is lifted", () => {
    expect(tagLifts([at(0, 100, 90)], [box(70, 80, 130, 100)]).get(0)).toBe(10);
  });

  it("leaves a tag beside a label, above it, or below it", () => {
    const b = [box(70, 80, 130, 100)];
    expect(tagLifts([at(0, 300, 100)], b).size).toBe(0); // beside
    expect(tagLifts([at(0, 100, 80)], b).size).toBe(0); // its bottom touches the label's top
    expect(tagLifts([at(0, 100, 50)], b).size).toBe(0); // above
    expect(tagLifts([at(0, 100, 122)], b).size).toBe(0); // its top touches the label's bottom
  });

  it("uses the tag's width around its centre", () => {
    const b = [box(100, 80, 160, 100)];
    expect(tagLifts([at(0, 60, 100)], b).size).toBe(1); // reaches x 102
    expect(tagLifts([at(0, 57, 100)], b).size).toBe(0); // reaches x 99
  });

  it("keeps two players at one labelled building apart from the label and each other", () => {
    const lifts = tagLifts([at(0, 100, 100), at(1, 104, 100)], [box(70, 80, 130, 100)]);
    expect(lifts.get(0)).toBe(20);
    // Seat 1 first clears the label (20), which is where seat 0 stands, so it goes one tag higher.
    expect(lifts.get(1)).toBe(42);
  });

  it("clears a stack of two lines", () => {
    const two = box(60, 57, 140, 100);
    expect(tagLifts([at(0, 100, 100)], [two]).get(0)).toBe(43);
  });

  it("is finite, ignores boxes that are not, and does not change between calls", () => {
    const boxes = [box(Number.NaN, 0, 10, 10), box(70, 80, 130, 100), box(70, 20, 130, 60)];
    const tags = [at(0, 100, 100), at(1, 100, 100)];
    const a = tagLifts(tags, boxes);
    expect(tagLifts(tags, boxes)).toEqual(a);
    for (const v of a.values()) expect(Number.isFinite(v)).toBe(true);
  });
});
