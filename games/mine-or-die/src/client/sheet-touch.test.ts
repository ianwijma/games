// @vitest-environment jsdom
/** The sheet's touch veto (d175): when a finger move must not reach the page. */
import { describe, expect, it } from "vitest";
import { blocksTouchMove, canScrollFor } from "./sheet-touch";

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
