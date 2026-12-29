import { describe, expect, it } from "vitest";
import { createSharpness } from "./sharpness";
import { addNotice } from "./Touch";

describe("how sharp the picture is", () => {
  const pictures = (s: ReturnType<typeof createSharpness>, took: number) => {
    let changed = 0;
    for (let i = 0; i < 90; i++) changed += s.saw(took) ? 1 : 0;
    return changed;
  };

  it("stays when it is smooth", () => {
    const s = createSharpness(2);
    for (let i = 0; i < 5; i++) expect(pictures(s, 16.7)).toBe(0);
    expect(s.dots).toBe(2);
  });

  it("goes down as long as that helps", () => {
    const s = createSharpness(2);
    expect(pictures(s, 40)).toBe(1);
    expect(s.dots).toBe(1.5);
    expect(pictures(s, 28)).toBe(1);
    expect(s.dots).toBe(1);
    pictures(s, 20);
    expect(s.dots).toBe(1);
  });

  it("goes back when it does not help: a phone that saves its battery", () => {
    const s = createSharpness(2);
    pictures(s, 33);
    expect(s.dots).toBe(1.5);
    pictures(s, 33);
    expect(s.dots).toBe(2);
    expect(pictures(s, 33)).toBe(0);
  });

  it("does not count the time the page was away", () => {
    const s = createSharpness(2);
    for (let i = 0; i < 300; i++) expect(s.saw(5000)).toBe(false);
  });
});

describe("the numbers over the tray", () => {
  const won = (value: number, x: number) => ({ news: { what: "won" as const, value }, x, y: 5 });

  it("makes one number of chips that fall together", () => {
    const first = addNotice([], won(5, 100), 1, 1000);
    expect(first?.fresh).toBe(true);
    const second = addNotice(first?.all ?? [], won(25, 130), 2, 1200);
    expect(second).toMatchObject({ fresh: false, all: [{ key: 1, value: 30 }] });
  });

  it("keeps them apart when they are not together", () => {
    const first = addNotice([], won(5, 100), 1, 1000)?.all ?? [];
    expect(addNotice(first, won(5, 300), 2, 1100)?.all).toHaveLength(2);
    expect(addNotice(first, won(5, 100), 2, 1600)?.all).toHaveLength(2);
  });

  it("shows a jackpot on its own, and nothing for what is lost", () => {
    const first = addNotice([], won(5, 100), 1, 1000)?.all ?? [];
    const jackpot = { news: { what: "jackpot" as const, value: 900 }, x: 100, y: 5 };
    expect(addNotice(first, jackpot, 2, 1000)?.all).toHaveLength(2);
    expect(addNotice(first, { news: { what: "lost", value: 5 }, x: 1, y: 1 }, 3, 1)).toBeNull();
  });
});
