// @vitest-environment jsdom
/**
 * Reports in the menu (React, jsdom): the list newest first with its labels, a day from `samples`,
 * a kept day that is loading, ready or missing, and "Not available".
 */
import type { KeptEntry, KeptReader } from "@games/realtime";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { State } from "../../types";
import { colourOf, makeGame, makeReport } from "./fixture";
import { asReport, finishedDays, keptKey, ReportsSection } from "./Reports";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const render = (game: State, kept?: KeptReader) =>
  act(() => root.render(<ReportsSection game={game} kept={kept} colours={colourOf} me="p0" />));
const rows = () => [...host.querySelectorAll<HTMLButtonElement>(".mod-de-day")];
const click = (el: Element | undefined | null) => {
  if (!el) throw new Error("nothing to click");
  act(() => (el as HTMLElement).click());
};

/** A reader that answers from `held`, with `loading` keys still on their way. */
function reader(
  held: Record<string, unknown>,
  o: { loading?: string[]; keys?: string[] | null } = {},
): KeptReader & { gets: string[] } {
  const gets: string[] = [];
  return {
    gets,
    get(key): KeptEntry {
      gets.push(key);
      if (o.loading?.includes(key)) return { state: "loading" };
      return key in held ? { state: "ready", value: held[key] as never } : { state: "missing" };
    },
    keys: () => (o.keys === undefined ? Object.keys(held) : o.keys),
  };
}

describe("which days are listed", () => {
  it("lists the day in samples while the phase is shift or over, then the earlier ones", () => {
    expect(finishedDays({ day: 6, phase: "shift" })).toEqual([6, 5, 4, 3, 2, 1]);
    expect(finishedDays({ day: 6, phase: "over" })).toEqual([6, 5, 4, 3, 2, 1]);
    expect(finishedDays({ day: 6, phase: "day" })).toEqual([5, 4, 3, 2, 1]);
    expect(finishedDays({ day: 1, phase: "day" })).toEqual([]);
  });
});

describe("the list", () => {
  it("is newest first and labelled hit, or failed for the last day of a lost run", () => {
    const held = { "day:1": makeReport(1), "day:2": makeReport(2) };
    render(makeGame({ day: 3, phase: "shift" }), reader(held));
    expect(rows().map((r) => r.textContent)).toEqual([
      "Day 3, quota hit",
      "Day 2, quota hit",
      "Day 1, quota hit",
    ]);
    render(makeGame({ day: 3, phase: "over" }), reader(held));
    expect(rows().map((r) => r.textContent)).toEqual([
      "Day 3, quota failed",
      "Day 2, quota hit",
      "Day 1, quota hit",
    ]);
  });

  it("says when there is nothing yet", () => {
    render(makeGame({ day: 1, phase: "day" }), reader({}));
    expect(host.textContent).toContain("No finished days yet.");
  });

  it("greys a day whose key the host does not hold: Not available, not tappable", () => {
    const kept = reader({ "day:2": makeReport(2) }, { keys: ["day:2"] });
    render(makeGame({ day: 4, phase: "day" }), kept);
    const [d3, d2, d1] = rows();
    expect(d3?.textContent).toBe("Day 3, quota hitNot available");
    expect(d3?.disabled).toBe(true);
    expect(d2?.disabled).toBe(false);
    expect(d1?.textContent).toContain("Not available");
    click(d3);
    expect(host.querySelector(".mod-de--fixed")).toBeNull();
    expect(kept.gets).toEqual([]);
  });

  it("does not grey anything while the list of keys is still on its way", () => {
    render(makeGame({ day: 4, phase: "day" }), reader({}, { keys: null }));
    expect(rows().every((r) => !r.disabled)).toBe(true);
  });

  it("every earlier day is Not available without a host store; the day in samples is not", () => {
    render(makeGame({ day: 4, phase: "shift" }), undefined);
    const [d4, ...rest] = rows();
    expect(d4?.disabled).toBe(false);
    expect(rest.every((r) => r.disabled)).toBe(true);
  });
});

describe("opening a day", () => {
  it("the day in samples opens with its three graphs, no chat, no Continue and a close button", () => {
    const kept = reader({});
    render(makeGame({ day: 4, phase: "shift", players: 3 }), kept);
    click(rows()[0]);
    const view = host.querySelector(".mod-de--fixed");
    expect(view?.textContent).toContain("Day 4 report");
    expect(view?.querySelectorAll(".mod-de-thumb")).toHaveLength(3);
    expect(view?.querySelector(".mod-de-chat")).toBeNull();
    expect(view?.querySelector(".mod-de-main-btn")).toBeNull();
    expect(view?.textContent).not.toContain("Continue");
    // From the state: no request to the host's store.
    expect(kept.gets).toEqual([]);
    click(view?.querySelector('[aria-label="Close report"]'));
    expect(host.querySelector(".mod-de--fixed")).toBeNull();
  });

  it("a kept day shows Loading… and then draws its graphs", () => {
    const game = makeGame({ day: 6, phase: "day" });
    const loading = reader({ "day:3": makeReport(3) }, { loading: ["day:3"] });
    render(game, loading);
    click(host.querySelector('[data-day="3"]'));
    expect(host.querySelector(".mod-de--fixed")?.textContent).toContain("Loading…");
    expect(loading.gets).toContain("day:3");
    // The answer arrives: the board re-renders with a reader that has it.
    render(game, reader({ "day:3": makeReport(3) }));
    const view = host.querySelector(".mod-de--fixed");
    expect(view?.textContent).toContain("Day 3 report");
    expect(view?.querySelector('[data-graph="money"]')).not.toBeNull();
    expect(view?.textContent).not.toContain("Loading");
  });

  it("a kept day the host no longer has says Not available in the view", () => {
    const game = makeGame({ day: 6, phase: "day" });
    // The list thought it was there (keys not known yet); the answer is null.
    render(game, reader({}, { keys: null }));
    click(host.querySelector('[data-day="2"]'));
    expect(host.querySelector(".mod-de--fixed")?.textContent).toContain("Not available");
    click(host.querySelector('[aria-label="Close report"]'));
    expect(host.querySelector(".mod-de--fixed")).toBeNull();
  });

  it("a value that is not a day report is Not available, not a crash", () => {
    const game = makeGame({ day: 3, phase: "day" });
    render(game, reader({ "day:1": { nonsense: true }, "day:2": makeReport(2) }));
    click(host.querySelector('[data-day="1"]'));
    expect(host.querySelector(".mod-de--fixed")?.textContent).toContain("Not available");
  });
});

describe("asReport", () => {
  it("takes a day report and nothing else", () => {
    const r = makeReport(2);
    expect(asReport(JSON.parse(JSON.stringify(r)))).toEqual(r);
    expect(asReport(null)).toBeNull();
    expect(asReport({ ...r, money: ["x"] })).toBeNull();
    expect(asReport({ ...r, rows: [{ p: "p0" }] })).toBeNull();
    expect(keptKey(7)).toBe("day:7");
  });
});
