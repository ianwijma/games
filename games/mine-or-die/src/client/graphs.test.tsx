// @vitest-environment jsdom
/** The graphs: series, ticks, labels and the readout, from a day report (spec 1B, d135). */
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pictureReport } from "../picture";
import { MONEY_MAX } from "../tuning";
import type { DayReport } from "../types";
import { colourOf, makeGame, makeReport } from "./dayend/fixture";
import {
  countTicks,
  formatMoney,
  Graph,
  hotSet,
  linesOf,
  moneyPoints,
  nearest,
  niceStep,
  PlayerList,
  plotOf,
  spreadLabels,
  targetOf,
} from "./graphs";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

describe("series and ticks", () => {
  it("money is whole numbers, grouped, with a dollar sign", () => {
    expect(formatMoney(400)).toBe("$400");
    expect(formatMoney(1234567)).toBe("$1,234,567");
  });

  it("graph 1 starts at yesterday's end and aims at start + quota, within the cap", () => {
    const r = makeReport(4, { startMoney: 800, quota: 900, minutes: 5 });
    expect(moneyPoints(r)).toEqual([800, 900, 1000, 1100, 1200, 1300]);
    expect(targetOf(r)).toBe(1700);
    expect(targetOf({ ...r, startMoney: MONEY_MAX - 1 })).toBe(MONEY_MAX);
  });

  it("running totals start at 0, line up from `from` and count a missing point as 0", () => {
    const r: DayReport = {
      id: 1,
      day: 1,
      startMoney: 0,
      quota: 10,
      money: [1, 2, 3, 4],
      rows: [
        { p: "p0", name: "Ana", from: 0, act: [1, 1, 1, 1], walk: [2, 2] },
        { p: "p1", name: "Bo", from: 2, act: [5, 5], walk: [3, 3] },
      ],
    };
    const acts = linesOf(r, "actions");
    expect(acts.map((l) => [l.p, l.points])).toEqual([
      ["p1", [0, 0, 0, 5, 10]],
      ["p0", [0, 1, 2, 3, 4]],
    ]);
    const walk = linesOf(r, "walk");
    // p0 has only two minutes of walk: the rest counts 0. Biggest total first.
    expect(walk.map((l) => [l.p, l.total])).toEqual([
      ["p1", 6],
      ["p0", 4],
    ]);
    expect(walk[1]?.points).toEqual([0, 2, 4, 4, 4]);
  });

  it("the top 3, you and every pinned name are in colour", () => {
    const r = makeReport(2, { players: 6 });
    const lines = linesOf(r, "actions");
    expect(lines.map((l) => l.p)).toEqual(["p5", "p4", "p3", "p2", "p1", "p0"]);
    expect([...hotSet(lines, "p0", new Set())].sort()).toEqual(["p0", "p3", "p4", "p5"]);
    expect([...hotSet(lines, null, new Set(["p1"]))].sort()).toEqual(["p1", "p3", "p4", "p5"]);
  });

  it("builds the same graphs from live samples as from the kept report", () => {
    const game = makeGame({ players: 3, minutes: 6, day: 2 });
    expect(pictureReport(game)).toEqual(makeReport(2, { players: 3, minutes: 6 }));
  });

  it("nice steps and whole-number ticks", () => {
    expect(niceStep(200)).toBe(50);
    expect(countTicks(0)).toEqual([0, 1]);
    expect(countTicks(212)).toEqual([0, 50, 100, 150, 200, 250]);
    expect(countTicks(3)).toEqual([0, 1, 2, 3]);
  });

  it("labels are pushed apart and kept inside", () => {
    const out = spreadLabels([50, 51, 52, 53], 13, 10, 200);
    for (let i = 1; i < out.length; i++)
      expect((out[i] as number) - (out[i - 1] as number)).toBeGreaterThanOrEqual(13);
    const low = spreadLabels([198, 199, 200], 13, 10, 200);
    expect(Math.max(...low)).toBeLessThanOrEqual(200);
    expect(low[1]).toBeGreaterThan(low[0] as number);
  });

  it("the nearest series and minute under a point", () => {
    const r = makeReport(2, { players: 3, minutes: 10 });
    const plot = plotOf(r, "actions", true);
    const lines = linesOf(r, "actions").map((l) => ({ id: l.p, name: l.name, points: l.points }));
    // Minute 5, on the top line (p2 does 6 a minute: 30 by then).
    const hit = nearest(plot, lines, plot.x(5), plot.y(30));
    expect(hit?.minute).toBe(5);
    expect(hit?.series.id).toBe("p2");
    expect(hit?.value).toBe(30);
    // Left of the plot clamps to minute 0.
    expect(nearest(plot, lines, -50, 0)?.minute).toBe(0);
  });
});

describe("drawing", () => {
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

  it("graph 1 draws the money line and the dashed target", () => {
    const r = makeReport(4);
    act(() => root.render(<Graph report={r} kind="money" me="p0" colours={colourOf} large />));
    const dashed = host.querySelector('[data-line="target"]');
    expect(dashed?.getAttribute("stroke-dasharray")).toBeTruthy();
    expect(
      host.querySelector('[data-line="money"]')?.getAttribute("points")?.split(" "),
    ).toHaveLength(r.money.length + 1);
    expect(host.textContent).toContain("quota $900");
    expect(host.textContent).toContain("yesterday ended here");
  });

  it("graph 1 on day 1 has no yesterday: its start note says 'day start'", () => {
    const r = makeReport(1);
    act(() => root.render(<Graph report={r} kind="money" me="p0" colours={colourOf} large />));
    expect(host.textContent).toContain("day start");
    expect(host.textContent).not.toContain("yesterday");
  });

  it("graphs 2 and 3 colour the top 3 and you, grey the rest, and name the coloured ends", () => {
    const r = makeReport(4, { players: 6 });
    act(() => root.render(<Graph report={r} kind="actions" me="p0" colours={colourOf} large />));
    const colour = [...host.querySelectorAll('[data-line="colour"]')].map((e) =>
      e.getAttribute("data-player"),
    );
    expect(colour.sort()).toEqual(["p0", "p3", "p4", "p5"]);
    expect(host.querySelectorAll('[data-line="grey"]')).toHaveLength(2);
    const labels = [...host.querySelectorAll("[data-label]")].map((e) => e.textContent);
    expect(labels.sort()).toEqual(["Dee", "Eli", "Fay", "You"]);
  });

  it("dragging reads the player and value at that minute; a mouse hovers", () => {
    const r = makeReport(4, { players: 3, minutes: 10 });
    act(() =>
      root.render(<Graph report={r} kind="walk" me="p0" colours={colourOf} large interactive />),
    );
    const svg = host.querySelector("svg") as SVGSVGElement;
    svg.getBoundingClientRect = () =>
      ({
        left: 0,
        top: 0,
        width: 360,
        height: 300,
        right: 360,
        bottom: 300,
        x: 0,
        y: 0,
      }) as DOMRect;
    const plot = plotOf(r, "walk", true);
    const move = (type: string, x: number, y: number, extra: Record<string, unknown> = {}) =>
      act(() => {
        const e = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y });
        // jsdom has no PointerEvent: give the mouse event the fields React reads from one.
        for (const [k, v] of Object.entries(extra)) Object.defineProperty(e, k, { value: v });
        svg.dispatchEvent(e);
      });
    // p0 walks 6 a minute: 24 at minute 4. Hover with a mouse, no button down.
    move("pointermove", plot.x(4), plot.y(24), { pointerType: "mouse" });
    const read = host.querySelector("[data-readout]")?.getAttribute("data-readout");
    expect(read).toBe("You 24 m (min 4)");
    // React makes "leave" from the browser's pointerout.
    move("pointerout", 0, 0);
    expect(host.querySelector("[data-readout]")).toBeNull();
    // A finger reads only while it is down.
    move("pointermove", plot.x(4), plot.y(24), { pointerType: "touch", buttons: 0 });
    expect(host.querySelector("[data-readout]")).toBeNull();
    move("pointerdown", plot.x(7), plot.y(42), { pointerType: "touch", buttons: 1 });
    expect(host.querySelector("[data-readout]")?.getAttribute("data-readout")).toBe(
      "You 42 m (min 7)",
    );
    move("pointerup", plot.x(7), plot.y(42), { pointerType: "touch" });
    expect(host.querySelector("[data-readout]")).toBeNull();
  });

  it("the list shows every player with a total, top first, and buttons only when asked", () => {
    const r = makeReport(4, { players: 4, minutes: 10 });
    act(() => root.render(<PlayerList report={r} kind="actions" me="p1" colours={colourOf} />));
    const rows = [...host.querySelectorAll("li")].map((li) => li.textContent);
    expect(rows).toEqual(["Dee80", "Bo60", "Cy (you)40", "Ana20"]);
    expect(host.querySelector("button")).toBeNull();
  });
});
