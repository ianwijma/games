// @vitest-environment jsdom
/**
 * Everybody's own list on the screen, word by word: the app on the phone, and the line at the top. Both come out of their list, so this stays
 * as it is when their code moves. The rules behind it: `play/hitlist.test.ts`. Where it stands on the screen: `board.test.tsx`.
 */
import { act, type ReactElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { hashText } from "../../map/num";
import type { RoomScreen } from "../../room/apppart";
import { ROOM_APPS } from "../../room/apps";
import type { LineNow } from "../../room/linepart";
import { LINES } from "../../room/lines";
import type { Hit, HitKind } from "./types";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
function must<T>(v: T | null | undefined): T {
  if (v === null || v === undefined) throw new Error("missing");
  return v;
}

let box: HTMLElement;
let root: Root;
beforeEach(() => {
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
  vi.useFakeTimers({ toFake: ["setInterval", "clearInterval"] });
  // There is nothing to draw on here. What a car looks like: `draw/thumb.ts`.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  box = document.createElement("div");
  document.body.append(box);
  root = createRoot(box);
});
afterEach(() => {
  act(() => root.unmount());
  box.remove();
  vi.restoreAllMocks();
  vi.useRealTimers();
  globalThis.IS_REACT_ACT_ENVIRONMENT = false;
});
const draws = (what: ReactElement) => act(() => root.render(what));

const NOW = 1000;
const hitOf = (kind: HitKind, more: Partial<Hit> = {}): Hit => ({
  ...{ kind, text: 0, pays: 1600, x: 300, y: 400, state: "open", until: 0 },
  ...more,
});
/** One of every kind, as the owner's device makes them. The way over the water goes to another island. */
const ALL: Readonly<Record<HitKind, Hit>> = {
  wreck: hitOf("wreck", { name: "skarn", key: "hit:0", colour: [10, 20, 30] }),
  parcel: hitOf("parcel", { to: [-600, 800], seconds: 95 }),
  boat: hitOf("boat", { to: [3000, 4000] }),
  store: hitOf("store", { name: "Bean There", key: "0:1:0" }),
  escape: hitOf("escape", { x: 0, y: 0 }),
  supply: hitOf("supply", { to: [-600, 800], name: "High Court", key: "0:2:0" }),
};
/** Who plays stands in the middle of the first island. East of 2,000 metres is the other one, and far south there is only sea. */
const areaAt = (x: number, y: number, far = false) => {
  if (!far || y > 9000) return null;
  const name = x < 0 ? "Mint Row" : "Cash Corner";
  return x > 2000 ? { name: "Quay End", island: "Far Rock" } : { name, island: "The Hub" };
};
const worldOf = (hits: readonly Hit[], hero = { x: 0, y: 0 }) => ({
  ...{ hits, hero, flow: { finder: { areaAt } } },
});

describe("the app", () => {
  const { Screen, ...about } = must(ROOM_APPS.find((app) => app.id === "hits"));
  /** What it shows for these. `days`: there are days, and they do not roam free. */
  const opens = (
    hits: readonly Hit[] | null,
    { days = false, lead = vi.fn(), me = "ann", now = NOW } = {},
  ) => {
    const head = { hits: hits ? { ann: { nr: 1, hits }, bo: { nr: 1, hits: [] } } : {} };
    const page = { world: worldOf(hits ?? []), now };
    draws(
      <Screen {...({ head, page, me, lead, run: days ? {} : null } as unknown as RoomScreen)} />,
    );
    return lead;
  };
  const cards = () => [...box.querySelectorAll("article")];
  /** Of one card: what it is called, what it pays, how it stands, and what somebody says about it. */
  const wordsOf = (card: Element) =>
    [...card.querySelectorAll("h3, b, p, button")].map((el) => el.textContent);
  const shows = (hit: Hit, more = {}) => {
    opens([hit], more);
    return wordsOf(must(cards()[0]));
  };

  test("is called Hit List", () => {
    const { icon, ...words } = about;
    expect(words).toEqual({ id: "hits", name: "Hit List", colour: "#ff8b7c" });
    draws(<svg aria-hidden="true">{icon}</svg>);
    expect(hashText(must(box.querySelector("svg")).innerHTML)).toBe(3_920_245_452);
  });

  test("says what each job is, and where to go for it", () => {
    const WAY = "Show me the way";
    const texts = Object.fromEntries(Object.entries(ALL).map(([kind, hit]) => [kind, shows(hit)]));
    expect(texts).toEqual({
      wreck: [
        ...["Wreck Parker Badly's Skarn", "$1,600", "Parked in Cash Corner, 500 m away."],
        ...["“Takes two spaces. Every time.”", WAY],
      ],
      parcel: [
        ...["A wedding cake, in time", "$1,600"],
        "In Cash Corner, 500 m away. Then you have 1:35 to reach Mint Row.",
        ...["“Keep it level. Or do not. It is an ugly cake.”", WAY],
      ],
      boat: [
        ...["A goldfish, by boat", "$1,600"],
        "At a pier in Cash Corner, 500 m away. Then to Quay End on Far Rock by boat.",
        ...["“It always wanted to see the sea.”", WAY],
      ],
      store: [
        ...["Hold up Bean There", "$1,600"],
        "In Cash Corner, 500 m away. Empty the till with a gun.",
        ...["“They sold me two left shoes, and no refund.”", WAY],
      ],
      escape: [
        ...["Lose four police lights", "$1,600", "Get four lights. Then lose them all."],
        "“Make them bring the helicopter. Then be somewhere else.”",
      ],
      supply: [
        ...["Forty kilos of “coffee” for High Court", "$1,600"],
        "In Cash Corner, 500 m away. Then to Mint Row, without any police.",
        ...["“It is not coffee. Do not make it weird.”", WAY],
      ],
    });
  });

  test("says how it stands when they are in the middle of it", () => {
    const on = { state: "on", until: NOW + 61.2 } as const;
    const step = (kind: HitKind) => shows({ ...ALL[kind], ...on })[2];
    expect((["parcel", "boat", "supply", "escape"] as const).map(step)).toEqual([
      "To Mint Row, 1.0 km away. 1:02 left.",
      "To Quay End on Far Rock by boat, 5.0 km away.",
      "To Mint Row, 1.0 km away. With police lights you throw it away.",
      "Lose them all, on your feet.",
    ]);
    expect(cards()[0]?.hasAttribute("data-on")).toBe(true);
    opens([ALL.parcel]);
    expect(cards()[0]?.hasAttribute("data-on")).toBe(false);
  });

  test("calls it the waterside where there is no street", () => {
    expect(shows({ ...ALL.store, x: 0, y: 9100 })[2]).toBe(
      "In the waterside, 9.1 km away. Empty the till with a gun.",
    );
  });

  test("measures from where they stand, also out at sea, where no island is theirs", () => {
    const head = { hits: { ann: { nr: 1, hits: [ALL.store] } } };
    const from = (x: number, y: number) => {
      const page = { world: worldOf([], { x, y }), now: NOW };
      draws(
        <Screen {...({ head, page, me: "ann", lead() {}, run: null } as unknown as RoomScreen)} />,
      );
      return wordsOf(must(cards()[0]))[2];
    };
    expect(from(300, 100)).toBe("In Cash Corner, 300 m away. Empty the till with a gun.");
    expect(from(3000, 400)).toBe(
      "In Cash Corner on The Hub, 2.7 km away. Empty the till with a gun.",
    );
    expect(from(300, 9400)).toBe("In Cash Corner, 9.0 km away. Empty the till with a gun.");
  });

  test("calls a place by another name once they are on another island", () => {
    const hits = [{ ...ALL.parcel, state: "on", until: NOW + 90 } as const];
    const head = { hits: { ann: { nr: 1, hits } } };
    const world = worldOf(hits);
    const page = { world, now: NOW };
    const both = { head, page, me: "ann", lead() {}, run: null };
    const { Line } = must(LINES.find((line) => line.id === "hit list"));
    const says = () => {
      draws(
        <>
          <Screen {...(both as unknown as RoomScreen)} />
          <Line {...(both as unknown as LineNow)} />
        </>,
      );
      return [wordsOf(must(cards()[0]))[2], box.querySelector("strong")?.textContent];
    };
    expect(says()).toEqual([
      ...["To Mint Row, 1.0 km away. 1:30 left.", "Bring the cake to Mint Row"],
    ]);
    // The same player in the same city, with the ferry.
    Object.assign(world.hero, { x: 2400, y: 800 });
    expect(says()).toEqual([
      "To Mint Row on The Hub, 3.0 km away. 1:30 left.",
      "Bring the cake to Mint Row on The Hub",
    ]);
  });

  test("keeps the button that somebody is on when a job begins", () => {
    opens([ALL.store, ALL.parcel]);
    const button = () => must(cards()[1]?.querySelector("button"));
    const before = button();
    before.focus();
    expect(document.activeElement).toBe(before);
    opens([ALL.store, { ...ALL.parcel, state: "on", until: NOW + 90 }]);
    expect(cards()[1]?.hasAttribute("data-on")).toBe(true);
    expect(button()).toBe(before);
    expect(document.activeElement).toBe(before);
  });

  test("shows the picture of the car, and for the others what kind of job it is", () => {
    opens(Object.values(ALL).slice(0, 3));
    opens(Object.values(ALL));
    const pictures = cards().map((card) => card.firstElementChild);
    expect(pictures.map((el) => el?.tagName.toLowerCase())).toEqual([
      ...["canvas", "svg", "svg", "svg", "svg", "svg"],
    ]);
    const svgs = pictures.slice(1).map((el) => must(el));
    expect(svgs.every((el) => el.classList.contains("cod-hit-art"))).toBe(true);
    // Each has its own, and these are the codes of how they are drawn.
    expect(svgs.map((el) => hashText(el.innerHTML))).toEqual([
      ...[2_144_584_221, 951_242_440, 1_129_569_835, 2_611_723_438, 1_806_933_122],
    ]);
  });

  test("leads them to the right place", () => {
    const lead = opens(Object.values(ALL));
    for (const button of box.querySelectorAll("button")) act(() => button.click());
    expect(lead.mock.calls.map(([goal]) => goal)).toEqual([
      { x: 300, y: 400, name: "The Skarn" },
      { x: 300, y: 400, name: "Pick up the cake" },
      { x: 300, y: 400, name: "Pick up the goldfish" },
      { x: 300, y: 400, name: "Bean There" },
      { x: 300, y: 400, name: "Pick up the coffee" },
    ]);
  });

  test("puts what is done at the end, and says when there are new ones", () => {
    const done = { state: "done", until: 5 } as const;
    const hits = [{ ...ALL.parcel, ...done }, ALL.store, ALL.boat];
    opens(hits);
    expect(box.querySelector("p")?.textContent).toBe("These are only for you.");
    expect(cards().map((c) => c.querySelector("h3")?.textContent)).toEqual([
      ...["Hold up Bean There", "A goldfish, by boat", "A wedding cake, in time"],
    ]);
    expect(cards().map((c) => c.hasAttribute("data-sold"))).toEqual([false, false, true]);
    expect(wordsOf(must(cards()[2]))).toEqual(["A wedding cake, in time", "$1,600", "Done."]);
    const all = hits.map((h) => ({ ...h, ...done }));
    opens(all);
    expect(box.querySelector("p")?.textContent).toBe("All done. New ones in a minute.");
    opens(all, { days: true });
    expect(box.querySelector("p")?.textContent).toBe("All done. New ones in the morning.");
    expect(box.firstElementChild?.outerHTML).toMatch(/^<div class="cod-wants" data-hits="true">/);
  });

  test("has nothing for who has no list, or is not in the city yet", () => {
    const NOTHING = "<p>Nothing yet. Look again in a moment.</p>";
    opens([]);
    expect(box.innerHTML).toBe(NOTHING);
    opens(null);
    expect(box.innerHTML).toBe(NOTHING);
    opens([ALL.store], { me: "bo" });
    expect(box.innerHTML).toBe(NOTHING);
    const head = { hits: { ann: { nr: 1, hits: [ALL.store] } } };
    for (const page of [null, { world: null, now: NOW }]) {
      draws(
        <Screen {...({ head, page, me: "ann", lead() {}, run: null } as unknown as RoomScreen)} />,
      );
      expect(box.innerHTML).toBe(NOTHING);
    }
  });

  test("looks again twice a second", () => {
    const head = { hits: { ann: { nr: 1, hits: [ALL.store] } } };
    const world = worldOf([]);
    const page = { world, now: NOW };
    draws(
      <Screen {...({ head, page, me: "ann", lead() {}, run: null } as unknown as RoomScreen)} />,
    );
    world.hero.x = 300;
    expect(wordsOf(must(cards()[0]))[2]).toContain("500 m away");
    act(() => void vi.advanceTimersByTime(500));
    expect(wordsOf(must(cards()[0]))[2]).toBe(
      "In Cash Corner, 400 m away. Empty the till with a gun.",
    );
    // In another city it is somebody new.
    page.world = worldOf([], { x: 300, y: 300 });
    act(() => void vi.advanceTimersByTime(500));
    expect(wordsOf(must(cards()[0]))[2]).toContain("100 m away");
  });
});

describe("the line at the top", () => {
  const { Line } = must(LINES.find((line) => line.id === "hit list"));
  const shows = (hits: readonly Hit[], now = NOW) => {
    draws(<Line {...({ page: { world: worldOf(hits), now } } as unknown as LineNow)} />);
    const line = box.querySelector("section");
    if (!line) return null;
    const words = ["strong", "span"].map((name) => line.querySelector(name)?.textContent);
    return [...words, line.dataset.hurry ?? "calm"];
  };
  const on = (kind: HitKind, left = 61.2): Hit => ({
    ...ALL[kind],
    ...{ state: "on", until: NOW + left },
  });

  test("says what they are in the middle of", () => {
    const lines = (["parcel", "boat", "supply", "escape"] as const).map((kind) =>
      shows([on(kind)]),
    );
    expect(lines).toEqual([
      ["Bring the cake to Mint Row", "1:02 left, $1,600", "calm"],
      ["Bring the goldfish to Quay End on Far Rock", "By boat, $1,600", "calm"],
      ["Bring the coffee to High Court", "No police, $1,600", "calm"],
      ["Lose the police", "All of them, $1,600", "calm"],
    ]);
    const line = must(box.querySelector("section"));
    expect([line.className, line.getAttribute("aria-label")]).toEqual([
      ...["cod-job cod-errand", "Your hit list"],
    ]);
  });

  test("is the one with a clock first, and else the first one", () => {
    expect(shows([on("escape"), on("boat"), on("parcel")])?.[0]).toBe("Bring the cake to Mint Row");
    expect(shows([ALL.parcel, on("escape"), on("boat")])?.[0]).toBe("Lose the police");
  });

  test("warns below twenty seconds, when there is a clock", () => {
    expect(shows([on("parcel", 20)])?.[2]).toBe("calm");
    expect(shows([on("parcel", 19.9)])).toEqual([
      ...["Bring the cake to Mint Row", "0:20 left, $1,600", "true"],
    ]);
    expect(shows([on("boat", 5)])?.[2]).toBe("calm");
  });

  test("is not there when nothing goes on, or before they are in the city", () => {
    expect(shows([])).toBeNull();
    expect(shows(Object.values(ALL))).toBeNull();
    expect(shows([{ ...ALL.parcel, state: "done" }])).toBeNull();
    draws(<Line {...({ page: { world: null, now: NOW } } as unknown as LineNow)} />);
    expect(box.innerHTML).toBe("");
  });

  test("looks again twice a second", () => {
    const page = { world: worldOf([on("parcel")]), now: NOW };
    draws(<Line {...({ page } as unknown as LineNow)} />);
    page.now += 30;
    act(() => void vi.advanceTimersByTime(500));
    expect(box.querySelector("span")?.textContent).toBe("0:32 left, $1,600");
    // In another city it is somebody new, with another list.
    page.world = worldOf([on("escape")]);
    act(() => void vi.advanceTimersByTime(500));
    expect(box.querySelector("strong")?.textContent).toBe("Lose the police");
    page.world = worldOf([]);
    act(() => void vi.advanceTimersByTime(500));
    expect(box.innerHTML).toBe("");
  });
});
