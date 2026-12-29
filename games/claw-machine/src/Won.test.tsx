// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Win } from "./game";
import { TOYS } from "./toys";
import { Won } from "./Won";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("the cards with what you won", () => {
  let root: Root;
  let place: HTMLElement;
  let tell: (win: Win) => void;
  const cards = () => [...place.querySelectorAll<HTMLElement>(".claw-won")];
  const names = () => cards().map((card) => card.querySelector("b")?.textContent);
  const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  beforeEach(() => {
    vi.useFakeTimers();
    place = document.createElement("div");
    root = createRoot(place);
    const play = {
      onWin(listener: (win: Win) => void) {
        tell = listener;
        return () => {};
      },
    };
    const pictures = { toys: TOYS.map((_, i) => `${i}.png`), shadows: [] };
    act(() => root.render(<Won play={play} pictures={pictures} />));
  });
  afterEach(() => {
    act(() => root.unmount());
    vi.useRealTimers();
  });

  it("shows every toy when two fall at the same moment", () => {
    act(() => {
      tell({ kind: 4, fresh: true, count: 1 });
      tell({ kind: 7, fresh: false, count: 2 });
    });
    expect(names()).toEqual([TOYS[4]?.name, TOYS[7]?.name]);
    expect(cards()[0]?.textContent).toContain("New on your shelf!");
    expect(cards()[1]?.textContent).toContain("You have 2 now");
  });

  it("shows two of the same toy as two cards", () => {
    act(() => {
      tell({ kind: 4, fresh: true, count: 1 });
      tell({ kind: 4, fresh: false, count: 2 });
    });
    expect(names()).toEqual([TOYS[4]?.name, TOYS[4]?.name]);
  });

  it("keeps the first one until the last one goes, also when that falls later", () => {
    act(() => tell({ kind: 4, fresh: true, count: 1 }));
    wait(3000);
    act(() => tell({ kind: 7, fresh: true, count: 1 }));
    wait(4000);
    expect(cards()).toHaveLength(2);
    wait(300);
    expect(cards()).toHaveLength(0);
    // And the next win starts with a clean place.
    act(() => tell({ kind: 1, fresh: true, count: 1 }));
    expect(names()).toEqual([TOYS[1]?.name]);
  });

  it("takes away only the card that you tap", () => {
    act(() => {
      tell({ kind: 4, fresh: true, count: 1 });
      tell({ kind: 7, fresh: true, count: 1 });
    });
    act(() => cards()[0]?.click());
    expect(names()).toEqual([TOYS[7]?.name]);
    wait(4300);
    expect(cards()).toHaveLength(0);
  });
});
