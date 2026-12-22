// @vitest-environment jsdom
/**
 * Reports in the menu (React, jsdom; 2C): days 1 to `reportId` newest first, "Not available" below
 * `reportFirst`, the newest day from the cache with no request, an earlier day asked for and drawn
 * when it lands, and asked for again after a new stream.
 */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { type AreaCache, applyArea, createAreaCache, resetArea } from "../../area/guest";
import type { DayReport } from "../../types";
import { colourOf, makeReport } from "./fixture";
import { finishedDays, isKept, type ReportsGame, ReportsSection } from "./Reports";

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

const game = (o: Partial<ReportsGame> = {}): ReportsGame => ({
  reportId: 6,
  reportFirst: 1,
  phase: "day",
  earned: 0,
  quota: 900,
  ...o,
});

const render = (g: ReportsGame, cache: AreaCache | undefined, onOpen = vi.fn()) => {
  const show = () =>
    act(() =>
      root.render(
        <ReportsSection game={g} cache={cache} colours={colourOf} me="p0" onOpen={onOpen} />,
      ),
    );
  show();
  return { onOpen, show };
};
const rows = () => [...host.querySelectorAll<HTMLButtonElement>(".mod-de-day")];
const click = (el: Element | undefined | null) => {
  if (!el) throw new Error("nothing to click");
  act(() => (el as HTMLElement).click());
};

/** The report as the area delivers it: one piece, header and rows. */
function install(cache: AreaCache, report: DayReport): void {
  applyArea(cache, {
    k: "rep",
    id: report.id,
    i: 0,
    n: 1,
    h: { day: report.day, startMoney: report.startMoney, quota: report.quota, money: report.money },
    rows: report.rows,
  });
}

describe("which days are listed", () => {
  it("is every day from 1 to the last ended one, newest first", () => {
    expect(finishedDays({ reportId: 6 })).toEqual([6, 5, 4, 3, 2, 1]);
    expect(finishedDays({ reportId: 1 })).toEqual([1]);
    expect(finishedDays({ reportId: 0 })).toEqual([]);
  });

  it("keeps the days from reportFirst to reportId", () => {
    const g = { reportId: 9, reportFirst: 6 };
    expect([5, 6, 9, 10].map((d) => isKept(g, d))).toEqual([false, true, true, false]);
    // A mid-day save: nothing has a report yet, the range is empty.
    expect(isKept({ reportId: 5, reportFirst: 6 }, 5)).toBe(false);
  });
});

describe("the list", () => {
  it("is newest first and labelled hit, or failed for the last day of a lost run", () => {
    render(game({ reportId: 3, phase: "day" }), createAreaCache());
    expect(rows().map((r) => r.textContent)).toEqual([
      "Day 3, quota hit",
      "Day 2, quota hit",
      "Day 1, quota hit",
    ]);
    render(game({ reportId: 3, phase: "over" }), createAreaCache());
    expect(rows().map((r) => r.textContent)).toEqual([
      "Day 3, quota failed",
      "Day 2, quota hit",
      "Day 1, quota hit",
    ]);
  });

  it("says when there is nothing yet", () => {
    render(game({ reportId: 0, reportFirst: 1 }), createAreaCache());
    expect(host.textContent).toContain("No finished days yet.");
  });

  it("greys every day below reportFirst: Not available, not tappable, nothing asked", () => {
    const { onOpen } = render(game({ reportId: 6, reportFirst: 4 }), createAreaCache());
    const list = rows();
    expect(list.map((r) => r.dataset.day)).toEqual(["6", "5", "4", "3", "2", "1"]);
    for (const day of [3, 2, 1]) {
      const r = list.find((x) => x.dataset.day === String(day));
      expect(r?.textContent).toBe(`Day ${day}, quota hitNot available`);
      expect(r?.disabled).toBe(true);
    }
    for (const day of [6, 5, 4]) {
      const r = list.find((x) => x.dataset.day === String(day));
      expect(r?.disabled).toBe(false);
      expect(r?.textContent).not.toContain("Not available");
    }
    click(list.find((x) => x.dataset.day === "3"));
    expect(host.querySelector(".mod-de--fixed")).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("a fallback mid-day: the last ended day has no report either", () => {
    // reportId 5, reportFirst 6: nothing is kept, so every day is Not available.
    render(game({ reportId: 5, reportFirst: 6 }), createAreaCache());
    expect(rows().every((r) => r.disabled)).toBe(true);
    expect(rows().every((r) => r.textContent?.includes("Not available"))).toBe(true);
  });
});

describe("opening a day", () => {
  it("the newest day opens from the cache with no request: three graphs, no chat, no Continue, a close button", () => {
    const cache = createAreaCache();
    install(cache, makeReport(6, { players: 3 }));
    const { onOpen } = render(game(), cache);
    click(rows()[0]);
    const view = host.querySelector(".mod-de--fixed");
    expect(view?.textContent).toContain("Day 6 report");
    expect(view?.querySelectorAll(".mod-de-thumb")).toHaveLength(3);
    expect(view?.querySelector(".mod-de-chat")).toBeNull();
    expect(view?.querySelector(".mod-de-main-btn")).toBeNull();
    expect(view?.textContent).not.toContain("Continue");
    expect(view?.getAttribute("data-loading")).toBeNull();
    expect(onOpen).not.toHaveBeenCalled();
    click(view?.querySelector('[aria-label="Close report"]'));
    expect(host.querySelector(".mod-de--fixed")).toBeNull();
    // The newest was never asked for, so closing says nothing either.
    expect(onOpen).not.toHaveBeenCalled();
  });

  it("the newest day not in the newest slot (a skipped seat) is asked for like an earlier one", () => {
    const cache = createAreaCache();
    const { onOpen, show } = render(game(), cache);
    click(rows()[0]);
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(6);
    expect(cache.wantReport).toBe(6);
    expect(host.querySelector(".mod-de--fixed")?.getAttribute("data-loading")).toBe("true");
    // The owner answers as for an earlier report: it lands in `opened`.
    install(cache, makeReport(6, { players: 3 }));
    show();
    expect(host.querySelector(".mod-de--fixed")?.getAttribute("data-loading")).toBeNull();
    expect(host.querySelectorAll(".mod-de--fixed .mod-de-thumb")).toHaveLength(3);
    click(host.querySelector('.mod-de--fixed [aria-label="Close report"]'));
    expect(onOpen).toHaveBeenLastCalledWith(null);
  });

  it("the newest day's graphs stay empty until it is installed, then draw", () => {
    const cache = createAreaCache();
    const { show } = render(game(), cache);
    click(rows()[0]);
    const lines = () => host.querySelectorAll(".mod-de--fixed polyline[data-player]").length;
    expect(host.querySelector(".mod-de--fixed")?.textContent).toContain("Day 6 report");
    expect(lines()).toBe(0);
    install(cache, makeReport(6, { players: 3 }));
    show();
    expect(host.querySelectorAll('.mod-de--fixed [data-graph="actions"]').length).toBeGreaterThan(
      0,
    );
  });

  it("an earlier day is asked for once, waits empty, and draws when it lands", () => {
    const cache = createAreaCache();
    install(cache, makeReport(6, { players: 3 }));
    const { onOpen, show } = render(game(), cache);
    click(host.querySelector('[data-day="3"]'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(onOpen).toHaveBeenCalledWith(3);
    expect(cache.wantReport).toBe(3);
    const view = () => host.querySelector(".mod-de--fixed");
    expect(view()?.textContent).toContain("Day 3 report");
    expect(view()?.getAttribute("data-loading")).toBe("true");
    // Re-renders while it waits ask for nothing more.
    show();
    expect(onOpen).toHaveBeenCalledTimes(1);
    // The report arrives in the area: the screen draws it.
    install(cache, makeReport(3, { players: 3 }));
    show();
    expect(view()?.getAttribute("data-loading")).toBeNull();
    expect(view()?.querySelectorAll(".mod-de-thumb")).toHaveLength(3);
    expect(onOpen).toHaveBeenCalledTimes(1);
    // Closing says so, and the cache forgets what it waited for.
    click(view()?.querySelector('[aria-label="Close report"]'));
    expect(onOpen).toHaveBeenLastCalledWith(null);
    expect(cache.wantReport).toBeNull();
    expect(view()).toBeNull();
  });

  it("asks again after a new stream while it still waits, and not when it has landed", () => {
    const cache = createAreaCache();
    const { onOpen, show } = render(game(), cache);
    click(host.querySelector('[data-day="2"]'));
    expect(onOpen).toHaveBeenCalledTimes(1);
    resetArea(cache); // the link came back: a new stream
    show();
    expect(onOpen).toHaveBeenCalledTimes(2);
    expect(onOpen).toHaveBeenLastCalledWith(2);
    // Landed: another new stream asks for nothing.
    install(cache, makeReport(2, { players: 2 }));
    show();
    resetArea(cache);
    show();
    expect(onOpen).toHaveBeenCalledTimes(2);
  });

  it("the last day of a lost run says Quota failed", () => {
    const cache = createAreaCache();
    install(cache, makeReport(6, { players: 2 }));
    render(game({ phase: "over" }), cache);
    click(rows()[0]);
    expect(host.querySelector(".mod-de--fixed")?.textContent).toContain("Quota failed");
  });
});
