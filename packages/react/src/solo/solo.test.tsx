// @vitest-environment jsdom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createKept, isCount } from "./kept";
import { SoloGoals, SoloMenu, SoloNext, SoloShelf, SoloWon } from "./parts";
import {
  dayOf,
  doneGoals,
  type Goal,
  nextAfter,
  openGoals,
  type Prize,
  seedOf,
  wonBetween,
} from "./progress";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

type Kind = "a" | "b" | "c";
const GOALS: readonly Goal<Kind>[] = [
  { kind: "a", n: 1, gives: 10 },
  { kind: "b", n: 2, gives: 10 },
  { kind: "c", n: 3, gives: 10 },
  { kind: "a", n: 5, gives: 20 },
  { kind: "b", n: 6, gives: 20 },
];
const PRIZES: readonly Prize[] = [
  { id: "one", name: "One", at: 0 },
  { id: "far", name: "Far", at: 90 },
  { id: "two", name: "Two", at: 20 },
  { id: "three", name: "Three", at: 30 },
  { id: "four", name: "Four", at: 40 },
];
function box(first?: string) {
  const all = new Map<string, string>(first === undefined ? [] : [["games:x", first]]);
  return {
    getItem: (key: string) => all.get(key) ?? null,
    setItem: (key: string, value: string) => void all.set(key, value),
  };
}

describe("a day", () => {
  it("is the one on the clock of the device, with two digits for each", () => {
    expect(dayOf(new Date(2026, 0, 5, 23, 59))).toBe("2026-01-05");
  });
  it("has one number for everybody, and another one for every name and day", () => {
    // Of No Brakes, as its roads of today always were: this may never change.
    expect(seedOf("no brakes", "2026-12-30")).toBe(1375108060);
    const all = ["a", "b"].flatMap((name) =>
      ["2026-12-30", "2026-12-31"].map((d) => seedOf(name, d)),
    );
    expect(new Set(all).size).toBe(4);
  });
});

describe("goals", () => {
  it("are three at a time, and a new one comes for each that you did", () => {
    expect(openGoals(GOALS, [])).toEqual([0, 1, 2]);
    expect(openGoals(GOALS, [1])).toEqual([0, 2, 3]);
    expect(openGoals(GOALS, [0, 1, 2, 3, 4])).toEqual([]);
  });
  it("only count when they were open as the round began", () => {
    const tally = { a: 9, b: 9, c: 9 };
    expect(doneGoals(GOALS, tally, [])).toEqual([0, 1, 2]);
    expect(doneGoals(GOALS, { a: 9, b: 1, c: 0 }, [])).toEqual([0]);
  });
});

describe("the shelf", () => {
  it("gives everything that you came past, the nearest first", () => {
    expect(wonBetween(PRIZES, 0, 30).map((p) => p.id)).toEqual(["two", "three"]);
    expect(wonBetween(PRIZES, 30, 30)).toEqual([]);
    expect(nextAfter(PRIZES, 40)?.id).toBe("far");
    expect(nextAfter(PRIZES, 90)).toBeNull();
  });
});

describe("what is kept", () => {
  it("comes back, and another version starts over", () => {
    const area = box();
    createKept("games:x", 1, () => area).write({ points: 5 });
    expect(createKept("games:x", 1, () => area).read()).toEqual({ points: 5 });
    expect(createKept("games:x", 2, () => area).read()).toBeNull();
  });
  it("never throws, whatever is there and whatever goes wrong", () => {
    for (const text of ["", "{", "null", "7", '{"version":1}', '{"version":1,"game":3}'])
      expect(createKept("games:x", 1, () => box(text)).read()).toBeNull();
    const shut = () => {
      throw new Error("closed");
    };
    const kept = createKept("games:x", 1, () => ({ getItem: shut, setItem: shut }));
    expect(kept.read()).toBeNull();
    expect(() => kept.write({})).not.toThrow();
    expect(kept.flag("calm").read()).toBeNull();
    expect(createKept("games:x", 1, () => null).read()).toBeNull();
  });
  it("has choices apart from the game", () => {
    const area = box();
    const calm = createKept("games:x", 1, () => area).flag("calm");
    expect(calm.read()).toBeNull();
    calm.write(false);
    expect(calm.read()).toBe(false);
    calm.write(true);
    expect(calm.read()).toBe(true);
    const hands = createKept("games:x", 1, () => area).word("hands");
    expect(hands.read()).toBeNull();
    hands.write("swipe");
    expect([hands.read(), area.getItem("games:x:hands")]).toEqual(["swipe", "swipe"]);
  });
  it("knows what can have been counted", () => {
    expect([0, 7, 2.5].every(isCount)).toBe(true);
    expect([-1, Number.NaN, Infinity, "7", null, undefined].some(isCount)).toBe(false);
  });
});

describe("on the page", () => {
  let root: Root;
  let place: HTMLElement;
  beforeEach(() => {
    vi.useFakeTimers();
    place = document.createElement("div");
    document.body.append(place);
    root = createRoot(place);
    // jsdom has no dialogs yet.
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) {
      this.open = true;
    };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) {
      this.open = false;
      this.dispatchEvent(new Event("close"));
    };
  });
  afterEach(() => {
    act(() => root.unmount());
    place.remove();
    vi.useRealTimers();
  });
  const button = (text: string) =>
    [...place.querySelectorAll("button")].find((b) => b.textContent?.includes(text));
  const press = (text: string) => act(() => button(text)?.click());

  it("shows what you did on top, and no progress for a goal that was not open yet", () => {
    act(() =>
      root.render(
        <SoloGoals
          list={GOALS}
          done={[0]}
          did={[0]}
          tally={{ a: 4, b: 1, c: 0 }}
          textOf={(g) => `${g.kind} ${g.n}`}
          gives={(n) => `+${n}`}
        />,
      ),
    );
    const rows = [...place.querySelectorAll("li")];
    expect(rows.map((r) => r.textContent)).toEqual(["a 1Done! +10", "b 2+10", "c 3+10", "a 5+20"]);
    const bars = rows.map((r) => r.querySelector<HTMLElement>(".solo-bar span")?.style.transform);
    expect(bars).toEqual(["scaleX(1)", "scaleX(0.5)", "scaleX(0)", "scaleX(0)"]);
  });

  it("shows the best two of a lot of new things, and counts the rest", () => {
    const onTake = vi.fn();
    act(() =>
      root.render(
        <SoloWon
          prizes={wonBetween(PRIZES, 0, 40)}
          what={() => "toy"}
          take="Take it"
          onTake={onTake}
        />,
      ),
    );
    expect([...place.querySelectorAll("b")].map((b) => b.textContent)).toEqual(["Three", "Four"]);
    expect(place.textContent).toContain("And 1 more on your shelf");
    press("Take it");
    expect(onTake).toHaveBeenCalledWith(PRIZES[3]);
    act(() =>
      root.render(
        <SoloWon
          prizes={wonBetween(PRIZES, 0, 40)}
          what={() => "toy"}
          take={(p) => `Take ${p.id}`}
          onTake={onTake}
          where="in the box"
        />,
      ),
    );
    expect(place.textContent).toContain("And 1 more in the box");
    press("Take four");
    expect(onTake).toHaveBeenLastCalledWith(PRIZES[4]);
  });

  it("says what is next, and nothing when you have everything", () => {
    const show = (much: number) =>
      act(() =>
        root.render(
          <SoloNext list={PRIZES} much={much} what={() => "toy"} togo={(n) => `${n} to go`} />,
        ),
      );
    show(45);
    expect(place.textContent).toBe("Next toy: Far45 to go");
    show(90);
    expect(place.textContent).toBe("");
  });

  it("has a shelf that gives only what is yours, and makes its pictures after it is open", () => {
    const [onChoose, all, pictures] = [vi.fn(), vi.fn(), vi.fn(() => ({ one: "data:one" }))];
    const show = (on: boolean) =>
      act(() =>
        root.render(
          <SoloShelf
            title="Shelf"
            label="One"
            parts={[{ id: "toys", name: "Toys", list: PRIZES, own: "one" }]}
            much={25}
            counts="25"
            togo={(n) => `In ${n}`}
            pictures={pictures}
            size={[100, 80]}
            onChoose={onChoose}
            all={{ on, set: all }}
          />,
        ),
      );
    show(false);
    press("Change");
    expect(button("Toys")?.textContent).toBe("Toys 2 of 5");
    expect(pictures).not.toHaveBeenCalled();
    act(() => vi.advanceTimersByTime(50));
    expect(pictures).toHaveBeenCalledWith("toys");
    expect(place.querySelectorAll("img")).toHaveLength(1);
    press("Far");
    expect(onChoose).not.toHaveBeenCalled();
    expect(button("Far")?.textContent).toBe("FarIn 65");
    press("Two");
    expect(onChoose).toHaveBeenCalledWith("toys", "two");
    act(() => place.querySelector("input")?.click());
    expect(all).toHaveBeenCalledWith(true);
    show(true);
    press("Far");
    expect(onChoose).toHaveBeenLastCalledWith("toys", "far");
  });

  it("shows pictures that come one after the other, and stops them when you go to another tab", () => {
    let stopped = 0;
    function* pictures(part: string) {
      try {
        for (const { id } of PRIZES) yield [id, `data:${part}`] as const;
      } finally {
        stopped++;
      }
    }
    const parts = ["toys", "tools"].map((id) => ({ id, name: id, list: PRIZES, own: "one" }));
    act(() =>
      root.render(
        <SoloShelf
          {...{ title: "Shelf", label: "One", parts, much: 25, counts: "25", pictures }}
          {...{ togo: () => "", size: [100, 80] as const, onChoose: () => {} }}
        />,
      ),
    );
    const shown = () => place.querySelectorAll("img").length;
    press("Change");
    act(() => vi.advanceTimersByTime(30));
    expect(shown()).toBe(1);
    act(() => vi.advanceTimersToNextTimer());
    expect(shown()).toBe(2);
    press("tools");
    expect([shown(), stopped]).toEqual([0, 1]);
    act(() => vi.advanceTimersByTime(200));
    expect([shown(), stopped]).toEqual([PRIZES.length, 2]);
    press("toys");
    // What was there is there at once.
    expect(shown()).toBe(2);
  });

  it("asks twice before it throws everything away", () => {
    const onStartOver = vi.fn();
    act(() =>
      root.render(
        <SoloMenu
          rules={[{ what: "Tap.", how: "That is all" }]}
          loses="All of it is gone."
          onStartOver={onStartOver}
        />,
      ),
    );
    press("Start over");
    expect(onStartOver).not.toHaveBeenCalled();
    expect(place.textContent).toContain("All of it is gone.");
    press("Yes, start over");
    expect(onStartOver).toHaveBeenCalledOnce();
  });
});
