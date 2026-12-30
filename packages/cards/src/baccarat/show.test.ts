import { describe, expect, test } from "vitest";
import { HIDDEN } from "../cards";
import { CARD } from "../motion/card";
import { CHIP } from "../motion/chip";
import { type CardLies, createTableShow, HIGHER, type PileLies, type Scene } from "./show";

const card = (id: string, face: number, k = 0): CardLies => ({
  ...{ id, card: face },
  at: { x: k * 3.1, z: 0, y: k * HIGHER },
});
const pile = (id: string, much: number): PileLies => ({
  ...{ id, much, at: { x: 8, z: 8 }, from: { x: 0, z: 26 } },
});
const scene = (cards: CardLies[], piles: PileLies[] = []): Scene => ({ cards, piles });
const kinds = (show: ReturnType<typeof createTableShow>, now: number, kind: string) =>
  show.at(now).filter((p) => p.kind === kind);

describe("cards", () => {
  test("they come out of the shoe one by one, face down, and turn over when they may be known", () => {
    const show = createTableShow();
    const there = show.next(scene([card("a", HIDDEN), card("b", HIDDEN, 1)]), 1);
    expect(show.thereAt("b") ?? 0).toBeGreaterThan(show.thereAt("a") ?? 9);
    for (const { face, pose } of kinds(show, there + 1, "card")) {
      expect(face).toBe(HIDDEN);
      expect(Math.cos(pose.roll)).toBeCloseTo(-1);
    }
    const open = show.next(scene([card("a", 6), card("b", HIDDEN, 1)]), there + 1);
    const [a, b] = kinds(show, open + 1, "card");
    expect(a?.face).toBe(6);
    expect(Math.cos(a?.pose.roll ?? 9)).toBeCloseTo(1);
    // And it lies straight, not upside down.
    expect(Math.cos(a?.pose.turn ?? 9)).toBeCloseTo(1);
    expect(b?.face).toBe(HIDDEN);
  });
  test("two that lie over each other are never at the same height: the picture would flicker", () => {
    expect(HIGHER).toBeGreaterThan(CARD.thick);
    const show = createTableShow();
    const there = show.next(scene([card("a", 1), card("b", 2, 1), card("c", 3, 2)]), 1);
    const heights = kinds(show, there + 1, "card").map((p) => p.pose.y);
    for (const [k, y] of heights.entries()) {
      if (k > 0) expect(y - (heights[k - 1] ?? 0)).toBeGreaterThan(CARD.thick);
    }
  });
  test("how long it takes to turn says nothing about the card", () => {
    const takes = (face: number) => {
      const show = createTableShow();
      show.rest(scene([card("a", HIDDEN)]), 1);
      return show.next(scene([{ ...card("a", face), tense: 0.5 }]), 2);
    };
    expect(new Set([0, 5, 8, 12, 30].map(takes)).size).toBe(1);
  });
  test("one that somebody has in their hand is not on the table, until it is back", () => {
    const show = createTableShow();
    show.rest(scene([card("a", HIDDEN), card("b", 4, 1)]), 1);
    show.lift("a");
    expect(kinds(show, 2, "card")).toHaveLength(1);
    show.next(scene([card("a", 9), card("b", 4, 1)]), 2);
    expect(kinds(show, 3, "card")).toHaveLength(1);
    show.lay("a", 3);
    const back = kinds(show, 3.5, "card").find((p) => p.face === 9);
    expect(Math.cos(back?.pose.roll ?? 9)).toBeCloseTo(1);
  });
  test("the same scene twice changes nothing, and what is gone is taken away", () => {
    const show = createTableShow();
    const all = scene([card("a", 1), card("b", 2, 1)], [pile("p", 60)]);
    const there = show.next(all, 1);
    const before = JSON.stringify(show.at(there + 2));
    show.next(all, there + 2);
    expect(JSON.stringify(show.at(there + 2))).toBe(before);
    show.next(scene([]), there + 3);
    expect(show.at(there + 5)).toEqual([]);
  });
});

describe("chips", () => {
  const values = (show: ReturnType<typeof createTableShow>, now: number) =>
    kinds(show, now, "chip").reduce((sum, p) => sum + p.face, 0);
  test("a pile is worth what it says, also when it grows and shrinks", () => {
    const show = createTableShow();
    let now = 1;
    for (const much of [10, 20, 30, 150, 1240, 640, 5]) {
      now = show.next(scene([], [pile("p", much)]), now) + 1;
      expect(values(show, now)).toBe(much);
    }
  });
  test("no chip lies in another", () => {
    const show = createTableShow();
    let now = 1;
    for (const much of [10, 20, 45, 70]) now = show.next(scene([], [pile("p", much)]), now) + 1;
    const heights = kinds(show, now, "chip")
      .map((p) => p.pose.y)
      .sort((a, b) => a - b);
    for (const [k, y] of heights.entries()) {
      if (k > 0) expect(y - (heights[k - 1] ?? 0)).toBeGreaterThan(CHIP.thick - 1e-9);
    }
  });
  test("a pile that is gone goes to who won it", () => {
    const show = createTableShow();
    show.rest(scene([], [pile("p", 100)]), 1);
    show.next({ ...scene([]), goes: { p: { x: 0, z: 30 } } }, 2);
    expect(kinds(show, 2.4, "chip")[0]?.pose.z).toBeGreaterThan(20);
    expect(show.at(3)).toEqual([]);
  });
});
