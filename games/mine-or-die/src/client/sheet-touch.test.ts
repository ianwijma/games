// @vitest-environment jsdom
/** The sheet's touch veto (d175): when a finger move must not reach the page. */
import { describe, expect, it } from "vitest";
import { blocksTouchMove, canScrollFor, createTouchTracker, TOUCH_SLOP } from "./sheet-touch";

const at = (identifier: number, x: number, y: number) => ({ identifier, clientX: x, clientY: y });

describe("createTouchTracker", () => {
  it("judges nothing until the finger has moved past the slop", () => {
    const t = createTouchTracker();
    t.change([at(1, 50, 100)]);
    expect(t.move([at(1, 52, 101)])).toBeNull();
    expect(t.move([at(1, 50, 100 - (TOUCH_SLOP - 1))])).toBeNull();
  });

  it("the first judged move is the whole way from the start, then each step", () => {
    const t = createTouchTracker();
    t.change([at(1, 50, 100)]);
    t.move([at(1, 52, 101)]);
    expect(t.move([at(1, 52, 80)])).toEqual({ dx: 2, dy: -20 });
    expect(t.move([at(1, 52, 70)])).toEqual({ dx: 0, dy: -10 });
    expect(t.move([at(1, 52, 70)])).toBeNull();
  });

  it("tracks nothing with no finger or two, and starts afresh when one lifts", () => {
    const t = createTouchTracker();
    expect(t.move([at(1, 0, 0)])).toBeNull();
    t.change([at(1, 50, 100)]);
    t.change([at(1, 50, 100), at(2, 90, 100)]);
    expect(t.move([at(1, 50, 20), at(2, 90, 20)])).toBeNull();
    // Finger 1 lifts: finger 2 is tracked from where it is now, not from where it landed.
    t.change([at(2, 90, 20)]);
    expect(t.move([at(2, 90, 18)])).toBeNull();
    expect(t.move([at(2, 90, 5)])).toEqual({ dx: 0, dy: -15 });
    // A move of some other finger is not the tracked one's.
    expect(t.move([at(3, 90, 0)])).toBeNull();
    t.change([]);
    expect(t.move([at(2, 90, 0)])).toBeNull();
  });
});

/** A scroll area with the numbers layout would give it. */
function area(axis: "x" | "y", pos: number, size: number, total: number): HTMLElement {
  const el = document.createElement("div");
  el.setAttribute("data-scroll", axis);
  const [at, box, all] =
    axis === "y"
      ? (["scrollTop", "clientHeight", "scrollHeight"] as const)
      : (["scrollLeft", "clientWidth", "scrollWidth"] as const);
  Object.defineProperty(el, at, { value: pos });
  Object.defineProperty(el, box, { value: size });
  Object.defineProperty(el, all, { value: total });
  return el;
}

describe("canScrollFor", () => {
  it("a list in the middle scrolls both ways", () => {
    const list = area("y", 50, 100, 300);
    expect(canScrollFor(list, 0, 10)).toBe(true);
    expect(canScrollFor(list, 0, -10)).toBe(true);
  });

  it("a list at its top does not take a pull down; at its bottom not a push up", () => {
    expect(canScrollFor(area("y", 0, 100, 300), 0, 10)).toBe(false);
    expect(canScrollFor(area("y", 0, 100, 300), 0, -10)).toBe(true);
    expect(canScrollFor(area("y", 200, 100, 300), 0, -10)).toBe(false);
  });

  it("a list that fits scrolls nowhere, and a sideways move is not a vertical scroll", () => {
    const short = area("y", 0, 100, 100);
    expect(canScrollFor(short, 0, 10)).toBe(false);
    expect(canScrollFor(short, 0, -10)).toBe(false);
    expect(canScrollFor(area("y", 50, 100, 300), 30, 5)).toBe(false);
  });

  it("the queue row scrolls sideways only", () => {
    const row = area("x", 40, 200, 500);
    expect(canScrollFor(row, 10, 0)).toBe(true);
    expect(canScrollFor(row, -10, 0)).toBe(true);
    expect(canScrollFor(row, 2, 20)).toBe(false);
  });

  it("an element that is not a scroll area scrolls nothing", () => {
    expect(canScrollFor(document.createElement("div"), 0, 10)).toBe(false);
  });
});

describe("blocksTouchMove", () => {
  const root = document.createElement("section");
  const list = area("y", 50, 100, 300);
  const row = document.createElement("button");
  list.append(row);
  root.append(list);
  const fixed = document.createElement("button");
  root.append(fixed);

  it("lets a scrollable list take the move", () => {
    expect(blocksTouchMove(row, root, 0, -8)).toBe(false);
  });

  it("cancels the move when the list cannot go that way, or the touch is outside a list", () => {
    const edge = area("y", 0, 100, 300);
    const inner = document.createElement("span");
    edge.append(inner);
    const sheet = document.createElement("section");
    sheet.append(edge);
    expect(blocksTouchMove(inner, sheet, 0, 8)).toBe(true);
    expect(blocksTouchMove(fixed, root, 0, -8)).toBe(true);
    expect(blocksTouchMove(null, root, 0, -8)).toBe(true);
  });

  it("stops looking at the sheet's root", () => {
    const outer = area("y", 50, 100, 300);
    const sheet = document.createElement("section");
    const inside = document.createElement("button");
    sheet.append(inside);
    outer.append(sheet);
    expect(blocksTouchMove(inside, sheet, 0, -8)).toBe(true);
  });
});
