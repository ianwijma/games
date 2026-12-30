// @vitest-environment jsdom
import { type Game, newRecords, ready, type Sign } from "@games/wheels/slots";
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { Bar } from "./Bar";
import { Book } from "./Book";
import { Card } from "./Card";
import { Hint } from "./Hint";
import { type Kind, KindContext } from "./kind";
import { fruit } from "./machines/fruit";
import { fruitKind } from "./machines/fruit-kind";
import { street } from "./machines/street";
import { streetKind } from "./machines/street-kind";
import { Pot } from "./Pot";
import { buttonOf } from "./places";
import type { Hud, Play } from "./play";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// Painting needs a real browser.
vi.mock("./kind", async (real) => ({
  ...(await real<typeof import("./kind")>()),
  pictureOf: (kind: Kind, sign: Sign) => `${kind.machine.signs[sign]?.id}.png`,
}));

const CARD = ["plum3", "bell2", "star2", "cherry4", "pairs", "lemon3", "five", "mirror", "ends"];
/** Three plums, a cherry and a lemon. */
const LINE = [2, 0, 2, 1, 2] as const;
const game = (over: Partial<Game> = {}): Game => ({
  card: CARD.map((id) => fruit.tasks.findIndex((t) => t.id === id)),
  ticked: Array(9).fill(false),
  at: LINE.map((s, i) => (fruit.strips[i] as readonly Sign[]).indexOf(s)),
  held: Array(5).fill(false),
  ...{ turn: 1, pulls: 2, nudges: 3, coins: 0, jackpot: 0, hit: 0 },
  ...over,
});
const hudOf = (g: Game, over: Partial<Hud> = {}): Hud => ({
  ...{ game: g, records: newRecords(fruit), coins: 0, busy: false, ready: ready(fruit, g) },
  ...{ lines: [], shout: null, advice: null, joker: null, first: false, end: null },
  ...over,
});
const drum = (apart: number) => (i: number) => ({ x: 100 + i * apart, y: 50, wide: apart - 4 });

describe("the page", () => {
  let [root, place]: [Root, HTMLElement] = [null as never, null as never];
  const button = (words: string) =>
    [...place.querySelectorAll("button")].find((b) => b.textContent?.includes(words));
  const press = (key: string) =>
    act(() => window.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true })));
  const draw = (what: ReactNode, kind = fruitKind) =>
    act(() => root.render(<KindContext value={kind}>{what}</KindContext>));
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
    draw(<Card hud={hudOf(game())} onTick={onTick} />);
    const plums = button("3 plums");
    expect(plums?.getAttribute("aria-label")).toBe("3 plums, 10 coins, on the line now");
    expect(plums?.getAttribute("aria-disabled")).toBe("false");
    expect(button("2 bells")?.getAttribute("aria-disabled")).toBe("true");
    act(() => plums?.click());
    expect(onTick).toHaveBeenCalledWith(0);
  });

  describe("a joker", () => {
    /** Two plums, a joker, a cherry and a lemon. */
    const joker = game({
      at: [2, 0, 5, 1, 2].map((s, i) => (fruit.strips[i] as readonly Sign[]).indexOf(s)),
    });
    it("lies in the square that is ready with it, where the drums have it", () => {
      draw(<Card hud={hudOf(joker)} onTick={() => {}} />);
      const plums = button("3 plums");
      expect(plums?.getAttribute("aria-label")).toBe(
        "3 plums, 10 coins, on the line now, with a joker as plum",
      );
      const signs = [...(plums?.querySelector("i")?.children ?? [])];
      expect(signs.map((el) => el.getAttribute("src"))).toEqual([
        ...["plum.png", null, "joker.png", null, "plum.png"],
      ]);
      // One that is not ready still shows what it asks for.
      const bells = button("2 bells")?.querySelectorAll("img");
      expect([...(bells ?? [])].map((el) => el.getAttribute("src"))).toEqual([
        ...["bell.png", "bell.png"],
      ]);
    });
    it("is explained before anything else, with the sign that it is now", () => {
      const play = { onPlace: () => () => {}, drum: drum(60), lever: () => ({ x: 0, y: 0 }) };
      const show = (over: Partial<Hud>) =>
        draw(
          <Hint
            {...{ play: play as unknown as Play, hud: hudOf(joker, over), nudging: false }}
            board={{ current: place as HTMLDivElement }}
          />,
        );
      show({ joker: { drum: 2, as: 2, square: 0 }, advice: { do: "tick", square: 0 } });
      expect(place.textContent).toContain("Joker: any sign you need.");
      expect(place.querySelector("img")?.getAttribute("alt")).toBe("plum");
      expect(place.textContent).not.toContain("Take");
      show({ advice: { do: "tick", square: 0 } });
      expect(place.textContent).toContain("Take “3\u00a0plums”");
      expect(place.textContent).not.toContain("Joker");
    });
  });

  it("shows the signs, the tasks and the prizes of the machine that it is about", () => {
    draw(<Book records={newRecords(street)} />, streetKind);
    expect(place.textContent).toContain("2 getaway cars");
    expect(place.textContent).not.toContain("plum");
    expect(place.querySelector('img[src="donut.png"]')).not.toBeNull();
    expect(button("of")?.textContent).toBe(`0 of ${street.tasks.length}`);
  });

  it("says what is in the jackpot, and how you win it when you ask", () => {
    const records = { ...newRecords(fruit), pot: 1250 };
    draw(<Pot hud={hudOf(game(), { records })} />);
    expect(button("Jackpot")?.textContent).toBe("Jackpot 1,250");
    expect(place.textContent).not.toContain("5 stars");
    act(() => button("Jackpot")?.click());
    expect(place.textContent).toContain(
      "5 stars on the line take all of it. Every pull puts 5 in.",
    );
    // Out of the way as soon as the drums turn.
    draw(<Pot hud={hudOf(game(), { records, busy: true })} />);
    expect(place.textContent).not.toContain("5 stars");
    // And a machine may have none.
    draw(<Pot hud={hudOf(game())} />, { ...fruitKind, machine: { ...fruit, jackpot: null } });
    expect(place.textContent).toBe("");
  });

  describe("what you press", () => {
    const play = {
      ...{ onPlace: () => () => {}, drum: drum(60) },
      ...{ hold: vi.fn(), pull: vi.fn(), skip: vi.fn() },
    };
    const onNudging = vi.fn();
    const show = (hud: Hud) =>
      draw(<Bar play={play as unknown as Play} hud={hud} nudging={false} onNudging={onNudging} />);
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
    expect(buttonOf(wide, 1, 5).x).toBeCloseTo(166);
    const small = { drum: drum(36) };
    expect(buttonOf(small, 2, 5).x).toBeCloseTo(small.drum(2).x);
    for (let i = 0; i < 5; i++) expect(buttonOf(small, i, 5).wide).toBeGreaterThanOrEqual(44);
    const [a, b] = [buttonOf(small, 0, 5), buttonOf(small, 1, 5)];
    expect(b.x - a.x).toBeGreaterThan(a.wide);
  });
});
