// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bar } from "./Bar";
import { Card } from "./Card";
import { type Game, newRecords, ready } from "./game";
import { buttonOf } from "./places";
import type { Hud, Play } from "./play";
import { type Sign, STRIPS, TASKS } from "./tasks";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Painting needs a real browser.
vi.mock("./signs", () => ({ pictureOf: (sign: Sign) => `${sign}.png` }));

const CARD = ["plum3", "bell2", "star2", "cherry4", "pairs", "lemon3", "five", "mirror", "ends"];
/** Three plums, a cherry and a lemon. */
const LINE = [2, 0, 2, 1, 2] as const;
const game = (over: Partial<Game> = {}): Game => ({
  card: CARD.map((id) => TASKS.findIndex((t) => t.id === id)),
  ticked: Array(9).fill(false),
  at: LINE.map((s, i) => (STRIPS[i] as readonly Sign[]).indexOf(s)),
  held: Array(5).fill(false),
  ...{ turn: 1, pulls: 2, nudges: 3, coins: 0 },
  ...over,
});
const hudOf = (g: Game, over: Partial<Hud> = {}): Hud => ({
  ...{ game: g, records: newRecords(), coins: 0, busy: false, ready: ready(g) },
  ...{ lines: [], shout: null, advice: null, first: false, end: null },
  ...over,
});
const drum = (apart: number) => (i: number) => ({ x: 100 + i * apart, y: 50, wide: apart - 4 });

describe("the page", () => {
  let [root, place]: [Root, HTMLElement] = [null as never, null as never];
  const button = (words: string) =>
    [...place.querySelectorAll("button")].find((b) => b.textContent?.includes(words));
  const press = (key: string) =>
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
  beforeEach(() => {
    place = document.createElement("div");
    document.body.append(place);
    root = createRoot(place);
  });
  afterEach(() => {
    act(() => root.unmount());
    place.remove();
  });

  it("lets you tick what is on the line, and says so to who cannot see it", () => {
    const onTick = vi.fn();
    act(() => root.render(<Card hud={hudOf(game())} onTick={onTick} />));
    const plums = button("3 plums");
    expect(plums?.getAttribute("aria-label")).toBe("3 plums, 10 coins, on the line now");
    expect(plums?.getAttribute("aria-disabled")).toBe("false");
    expect(button("2 bells")?.getAttribute("aria-disabled")).toBe("true");
    act(() => plums?.click());
    expect(onTick).toHaveBeenCalledWith(0);
  });

  describe("what you press", () => {
    const play = {
      ...{ onPlace: () => () => {}, drum: drum(60) },
      ...{ hold: vi.fn(), pull: vi.fn(), skip: vi.fn() },
    };
    const onNudging = vi.fn();
    const show = (hud: Hud) =>
      act(() =>
        root.render(
          <Bar play={play as unknown as Play} hud={hud} nudging={false} onNudging={onNudging} />,
        ),
      );
    beforeEach(() => vi.clearAllMocks());

    it("is a pull as long as there is one, and then the next turn", () => {
      show(hudOf(game()));
      act(() => button("Pull again")?.click());
      expect(play.pull).toHaveBeenCalledOnce();
      show(hudOf(game({ pulls: 0 })));
      act(() => button("Pick a square")?.click());
      expect(play.skip).toHaveBeenCalledOnce();
      expect(play.pull).toHaveBeenCalledOnce();
    });
    it("does nothing while the drums turn", () => {
      show(hudOf(game(), { busy: true, ready: [] }));
      act(() => button("Pull again")?.click());
      expect(play.pull).not.toHaveBeenCalled();
      expect(button("Hold")?.disabled).toBe(true);
    });
    it("works with only a keyboard, but not while you write in a form", () => {
      show(hudOf(game()));
      press("3");
      expect(play.hold).toHaveBeenCalledWith(2);
      press(" ");
      expect(play.pull).toHaveBeenCalledOnce();
      press("n");
      expect(onNudging).toHaveBeenCalledWith(true);
      const field = document.createElement("textarea");
      place.append(field);
      act(() => field.dispatchEvent(new KeyboardEvent("keydown", { key: " ", bubbles: true })));
      expect(play.pull).toHaveBeenCalledOnce();
    });
  });

  it("keeps the buttons under the drums, but never too small for a thumb", () => {
    const wide = { drum: drum(66) };
    expect(buttonOf(wide, 1).x).toBeCloseTo(166);
    const small = { drum: drum(36) };
    expect(buttonOf(small, 2).x).toBeCloseTo(small.drum(2).x);
    for (let i = 0; i < 5; i++) expect(buttonOf(small, i).wide).toBeGreaterThanOrEqual(44);
    expect(buttonOf(small, 1).x - buttonOf(small, 0).x).toBeGreaterThan(buttonOf(small, 0).wide);
  });
});
