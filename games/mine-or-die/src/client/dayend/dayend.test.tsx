// @vitest-environment jsdom
/**
 * The day-end sequence (React, jsdom): the splash's outcome, the timed steps, a tap that skips (per
 * device, pinning nothing), the final report with its graphs and pins, and who gets the button.
 */
import type { ReactNode } from "react";
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Action, DayReport, State } from "../../types";
import { DayEnd } from "./DayEnd";
import { colourOf, dayEndOf, makeGame, reportFrom } from "./fixture";
import { DayEndMemory, GRAPH_MS, SPLASH_MS, type Step } from "./sequence";

declare global {
  var IS_REACT_ACT_ENVIRONMENT: boolean;
}
globalThis.IS_REACT_ACT_ENVIRONMENT = true;

// The shell's world api (2B) as the owner's page gets it; null is a guest or a game without saves.
// `ExportBackupButton` is stood in with its contract (the api's `ios`); the real one is tested in
// `packages/react` (world-sheets.test.tsx).
const world = vi.hoisted(() => ({
  api: null as null | { ios: boolean; saveDayEnd: (o?: { ended?: boolean }) => Promise<void> },
}));
vi.mock("@games/react", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@games/react")>()),
  useWorldSave: () => world.api,
  ExportBackupButton: ({ className }: { className?: string }) =>
    world.api?.ios ? (
      <button type="button" className={className}>
        Export backup
      </button>
    ) : null,
}));

const mounted: { host: HTMLDivElement; root: Root }[] = [];

interface MountOptions {
  me?: string;
  isOwner?: boolean;
  act?: (a: Action) => void;
  chat?: boolean;
  /** The day's report as the area installed it; absent: installed, null: not arrived yet. */
  report?: DayReport | null;
  /** The board's page memory: where the sequence starts, and told when it began. */
  memory?: DayEndMemory;
  start?: Step;
}

/** The screen for a game, as the board renders it. */
function screen(game: State, o: MountOptions = {}) {
  const chat: { inline(): ReactNode } | undefined = o.chat
    ? { inline: () => <div data-testid="chat">chat box</div> }
    : undefined;
  const head = dayEndOf(game);
  return (
    <DayEnd
      game={head}
      report={o.report === undefined ? reportFrom(game) : o.report}
      me={o.me ?? "p0"}
      colours={colourOf}
      isOwner={o.isOwner ?? false}
      start={o.start ?? o.memory?.start(head.reportId) ?? "splash"}
      onBegin={o.memory ? (id) => o.memory?.begin(id) : undefined}
      act={o.act ?? (() => {})}
      chat={chat}
    />
  );
}

function mount(game: State, o: MountOptions = {}) {
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  act(() => root.render(screen(game, o)));
  mounted.push({ host, root });
  return { host, root };
}

const wait = (...steps: number[]) => {
  // One step at a time: the next timer is only set once the step before it has rendered.
  for (const ms of steps) act(() => vi.advanceTimersByTime(ms));
};
const stepOf = (host: HTMLElement) => host.querySelector("[data-step]")?.getAttribute("data-step");
const click = (el: Element | null) => {
  if (!el) throw new Error("nothing to click");
  // dispatchEvent, because an SVG element has no click().
  act(() => {
    el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  });
};
const q = <T extends Element>(host: Element, sel: string): T => {
  const el = host.querySelector<T>(sel);
  if (!el) throw new Error(`missing ${sel}`);
  return el;
};

beforeEach(() => {
  world.api = null;
  vi.useFakeTimers();
});
afterEach(() => {
  for (const m of mounted.splice(0)) {
    act(() => m.root.unmount());
    m.host.remove();
  }
  vi.useRealTimers();
});

describe("splash", () => {
  it("says the day is over and that the quota was hit, with the sums", () => {
    const { host } = mount(makeGame({ day: 4, earned: 1000, quota: 900 }));
    expect(stepOf(host)).toBe("splash");
    expect(host.textContent).toContain("Day 4 is over");
    expect(host.textContent).toContain("Quota hit");
    expect(host.textContent).toContain("$1,000 of $900");
    expect(q(host, ".mod-de-splash").getAttribute("data-outcome")).toBe("hit");
  });

  it("says the quota failed in phase over", () => {
    const { host } = mount(makeGame({ day: 4, phase: "over", earned: 640, quota: 900 }));
    expect(host.textContent).toContain("Quota failed");
    expect(host.textContent).toContain("$640 of $900");
    expect(q(host, ".mod-de-splash").getAttribute("data-outcome")).toBe("failed");
  });
});

describe("the sequence", () => {
  it("runs splash 3 s, three graphs 4 s each, then the report", () => {
    const { host } = mount(makeGame());
    expect(stepOf(host)).toBe("splash");
    wait(SPLASH_MS - 1);
    expect(stepOf(host)).toBe("splash");
    wait(1);
    expect(stepOf(host)).toBe("money");
    expect(host.textContent).toContain("Money vs quota");
    wait(GRAPH_MS);
    expect(stepOf(host)).toBe("actions");
    expect(host.textContent).toContain("Productivity");
    wait(GRAPH_MS);
    expect(stepOf(host)).toBe("walk");
    expect(host.textContent).toContain("Distance walked");
    wait(GRAPH_MS);
    expect(stepOf(host)).toBe("report");
    expect(host.textContent).toContain("Day 4 report");
  });

  it("the report of a failed quota says the game is over, a met quota keeps its title", () => {
    const failed = mount(makeGame({ day: 4, phase: "over", earned: 640, quota: 900 }), {
      start: "report",
    });
    expect(q(failed.host, ".mod-de-head h2").textContent).toBe("Day 4: game over");
    const hit = mount(makeGame({ day: 4, earned: 1000, quota: 900 }), { start: "report" });
    expect(q(hit.host, ".mod-de-head h2").textContent).toBe("Day 4 report");
  });

  it("a tap on the splash skips to the report", () => {
    const { host } = mount(makeGame());
    click(host.querySelector(".mod-de-splash"));
    expect(stepOf(host)).toBe("report");
  });

  it("a tap on a fading graph or on its name list skips and pins nothing", () => {
    const game = makeGame();
    const a = mount(game);
    wait(SPLASH_MS, GRAPH_MS);
    expect(stepOf(a.host)).toBe("actions");
    click(a.host.querySelector('[data-graph="actions"]'));
    expect(stepOf(a.host)).toBe("report");
    expect(a.host.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(a.host.querySelector(".mod-de-modal")).toBeNull();

    const b = mount(makeGame({ seed: 2 }));
    wait(SPLASH_MS, GRAPH_MS, GRAPH_MS);
    expect(stepOf(b.host)).toBe("walk");
    // The list is not tappable here: a plain row, and a tap on it is a tap on the screen.
    expect(b.host.querySelector(".mod-gr-list button")).toBeNull();
    click(b.host.querySelector(".mod-gr-list li .mod-gr-row"));
    expect(stepOf(b.host)).toBe("report");
    expect(b.host.querySelector('[aria-pressed="true"]')).toBeNull();
    expect(b.host.querySelector(".mod-de-modal")).toBeNull();
  });

  it("skipping is per device: another device keeps its own sequence", () => {
    const one = mount(makeGame({ seed: 11 }));
    const two = mount(makeGame({ seed: 12 }));
    wait(SPLASH_MS);
    expect(stepOf(one.host)).toBe("money");
    click(one.host.querySelector(".mod-de"));
    expect(stepOf(one.host)).toBe("report");
    expect(stepOf(two.host)).toBe("money");
    wait(GRAPH_MS);
    expect(stepOf(two.host)).toBe("actions");
  });

  it("starts once for a report id: the page remembers, a second mount lands on the report", () => {
    const memory = new DayEndMemory();
    memory.land(1, 6, false);
    const game = makeGame({ seed: 5, day: 7 });
    const first = mount(game, { memory });
    expect(stepOf(first.host)).toBe("splash");
    // The same day end again (the screen came back): the sequence does not start again.
    const again = mount(game, { memory });
    expect(stepOf(again.host)).toBe("report");
    // The next day's end is a new one.
    const next = mount(makeGame({ seed: 5, day: 8 }), { memory });
    expect(stepOf(next.host)).toBe("splash");
  });

  it("never restarts for an id, whatever the screen does in between", () => {
    const memory = new DayEndMemory();
    memory.land(1, 0, false);
    const game = makeGame({ day: 3 });
    const a = mount(game, { memory });
    wait(SPLASH_MS);
    expect(stepOf(a.host)).toBe("money");
    // The screen comes back (a remount): the report, not the splash.
    const b = mount(game, { memory });
    expect(stepOf(b.host)).toBe("report");
    // Continue and the next shift is a new id: its splash.
    expect(memory.start(3)).toBe("report");
    expect(memory.start(4)).toBe("splash");
  });

  it("a page that loads into the shift lands on the report; the next day end plays its splash", () => {
    const memory = new DayEndMemory();
    memory.land(1, 7, true); // the first head this page sees is already in the shift of day 7
    expect(memory.start(7)).toBe("report");
    expect(memory.start(8)).toBe("splash");
    // A page that loads in the middle of a day has seen no day end.
    const day = new DayEndMemory();
    day.land(1, 7, false);
    expect(day.start(8)).toBe("splash");
  });

  it("a new round plays its sequences again, whatever the old one saw", () => {
    const memory = new DayEndMemory();
    memory.land(3, 5, false);
    memory.begin(5);
    expect(memory.start(5)).toBe("report");
    memory.land(4, 0, false); // another round: its report ids start at 1 again
    expect(memory.start(1)).toBe("splash");
  });

  it("the splash never waits for the report: it shows from the head with no report installed", () => {
    const { host } = mount(makeGame({ day: 4, earned: 1000, quota: 900 }), { report: null });
    expect(stepOf(host)).toBe("splash");
    expect(host.textContent).toContain("Quota hit");
    expect(host.textContent).toContain("$1,000 of $900");
  });

  it("the graphs stay empty until the report is installed, then draw", () => {
    const game = makeGame({ players: 4 });
    const { host, root } = mount(game, { report: null });
    wait(SPLASH_MS, GRAPH_MS);
    expect(stepOf(host)).toBe("actions");
    expect(host.querySelector('[data-graph="actions"]')).not.toBeNull();
    expect(host.querySelectorAll("polyline[data-player]")).toHaveLength(0);
    // The last piece lands: the report is installed and the same box draws.
    act(() => root.render(screen(game, {})));
    expect(stepOf(host)).toBe("actions");
    expect(host.querySelectorAll("polyline[data-player]").length).toBeGreaterThan(0);
  });

  it("a report of another day does not draw in this day end", () => {
    const game = makeGame({ players: 3, day: 5 });
    const old = reportFrom(makeGame({ players: 3, day: 4 }));
    const { host } = mount(game, { report: old });
    wait(SPLASH_MS, GRAPH_MS);
    expect(host.querySelectorAll("polyline[data-player]")).toHaveLength(0);
  });

  it("nothing in the animation reacts to a tap in any other way", () => {
    const act1 = vi.fn();
    const { host } = mount(makeGame({ seed: 9 }), { isOwner: true, act: act1 });
    wait(SPLASH_MS, GRAPH_MS, GRAPH_MS);
    expect(host.querySelector("button")).toBeNull();
    click(host.querySelector(".mod-gr-list li"));
    expect(act1).not.toHaveBeenCalled();
  });
});

describe("the report", () => {
  const toReport = (game: State, o: Parameters<typeof mount>[1] = {}) => {
    const m = mount(game, o);
    click(m.host.querySelector(".mod-de"));
    return m;
  };

  it("shows the three small graphs, the upgrades placeholder and the chat box", () => {
    const { host } = toReport(makeGame(), { chat: true });
    expect(
      [...host.querySelectorAll(".mod-de-thumb")].map((t) => t.getAttribute("data-thumb")),
    ).toEqual(["money", "actions", "walk"]);
    expect(host.textContent).toContain("Upgrades (later)");
    expect(q(host, ".mod-de-chat").textContent).toBe("chat box");
  });

  it("a small graph opens large with a close button; a tap outside closes it", () => {
    const { host } = toReport(makeGame());
    click(q(host, '[data-thumb="money"]'));
    const modal = q(host, ".mod-de-modal");
    expect(modal.getAttribute("data-modal")).toBe("money");
    expect(modal.querySelector('[data-graph="money"][data-interactive]')).not.toBeNull();
    click(q(host, '[aria-label="Close graph"]'));
    expect(host.querySelector(".mod-de-modal")).toBeNull();
    click(q(host, '[data-thumb="walk"]'));
    click(q(host, ".mod-de-modal"));
    expect(host.querySelector(".mod-de-modal")).toBeNull();
    // A tap inside the card does not close it.
    click(q(host, '[data-thumb="actions"]'));
    click(q(host, ".mod-de-card"));
    expect(host.querySelector(".mod-de-modal")).not.toBeNull();
  });

  it("tapping a name pins its line in colour, tapping again unpins it", () => {
    // You are p3 (the most active): with four players the top 3 are p3, p2, p1; p0 is grey.
    const { host } = toReport(makeGame({ players: 4 }), { me: "p3" });
    click(q(host, '[data-thumb="actions"]'));
    const modal = q(host, ".mod-de-modal");
    const line = (p: string) =>
      modal.querySelector(`polyline[data-player="${p}"]`)?.getAttribute("data-line");
    expect(line("p0")).toBe("grey");
    const ana = [...modal.querySelectorAll<HTMLButtonElement>(".mod-gr-row")].find((b) =>
      b.textContent?.startsWith("Ana"),
    );
    expect(ana?.getAttribute("aria-pressed")).toBe("false");
    click(ana ?? null);
    expect(ana?.getAttribute("aria-pressed")).toBe("true");
    expect(line("p0")).toBe("colour");
    expect(modal.querySelector('[data-label="p0"]')?.textContent).toBe("Ana");
    click(ana ?? null);
    expect(line("p0")).toBe("grey");
  });

  it("the report has no day length control any more (it lives in the world settings dialog)", () => {
    const owner = toReport(makeGame({ seed: 31 }), { isOwner: true });
    expect(owner.host.querySelector("[aria-label='Day length']")).toBeNull();
    expect(owner.host.textContent).not.toContain("Applies from next day");
    const failed = toReport(makeGame({ seed: 32, phase: "over" }), { isOwner: true });
    expect(failed.host.querySelector("[aria-label='Day length']")).toBeNull();
    const guest = toReport(makeGame({ seed: 33 }), { isOwner: false });
    expect(guest.host.querySelector("[aria-label='Day length']")).toBeNull();
  });

  it("only the owner gets the button: Continue, or Back to lobby after a failed quota", () => {
    const go = vi.fn();
    const owner = toReport(makeGame({ seed: 21 }), { isOwner: true, act: go });
    const btn = q<HTMLButtonElement>(owner.host, ".mod-de-main-btn");
    expect(btn.textContent).toBe("Continue");
    expect(btn.disabled).toBe(false);
    click(btn);
    expect(go).toHaveBeenCalledWith({ type: "continueDay" });

    const lost = vi.fn();
    const failed = toReport(makeGame({ seed: 22, phase: "over" }), { isOwner: true, act: lost });
    const back = q<HTMLButtonElement>(failed.host, ".mod-de-main-btn");
    expect(back.textContent).toBe("Back to lobby");
    click(back);
    expect(lost).toHaveBeenCalledWith({ type: "finish" });

    const guestAct = vi.fn();
    const guest = toReport(makeGame({ seed: 23 }), { isOwner: false, act: guestAct });
    const waiting = q<HTMLButtonElement>(guest.host, ".mod-de-main-btn");
    expect(waiting.textContent).toBe("Waiting for the owner");
    expect(waiting.disabled).toBe(true);
    click(waiting);
    expect(guestAct).not.toHaveBeenCalled();
    expect(guest.host.textContent).not.toContain("Continue");
  });
});

describe("the world save (2B, d46, d120)", () => {
  const api = (ios = false) => ({ ios, saveDayEnd: vi.fn(async () => {}) });
  const skipToReport = (host: HTMLElement) => click(q(host, ".mod-de"));
  const exportButton = (host: HTMLElement) =>
    [...host.querySelectorAll("button")].find((b) => b.textContent === "Export backup");

  it("saves once as the sequence starts, not again as it runs or re-renders", () => {
    const mine = api();
    world.api = mine;
    const { host, root } = mount(makeGame({ day: 4 }), { isOwner: true });
    expect(mine.saveDayEnd).toHaveBeenCalledTimes(1);
    expect(mine.saveDayEnd).toHaveBeenCalledWith({ ended: false });
    wait(SPLASH_MS, GRAPH_MS, GRAPH_MS, GRAPH_MS);
    expect(stepOf(host)).toBe("report");
    // A new api object (the shell's state changed) for the same day end saves nothing more.
    const again = api();
    world.api = again;
    act(() => root.render(screen(makeGame({ day: 4 }), { isOwner: true })));
    expect(again.saveDayEnd).not.toHaveBeenCalled();
    expect(mine.saveDayEnd).toHaveBeenCalledTimes(1);
  });

  it("a day end in phase over is the final one: ended true", () => {
    const mine = api();
    world.api = mine;
    mount(makeGame({ day: 6, phase: "over" }), { isOwner: true });
    expect(mine.saveDayEnd).toHaveBeenCalledTimes(1);
    expect(mine.saveDayEnd).toHaveBeenCalledWith({ ended: true });
  });

  it("the next day's end saves again", () => {
    const mine = api();
    world.api = mine;
    const { root } = mount(makeGame({ day: 4 }), { isOwner: true });
    act(() => root.render(screen(makeGame({ day: 5 }), { isOwner: true })));
    expect(mine.saveDayEnd).toHaveBeenCalledTimes(2);
  });

  it("a guest has no world api: nothing saves, no Export backup", () => {
    const { host } = mount(makeGame({ day: 4 }), { isOwner: false });
    skipToReport(host);
    expect(stepOf(host)).toBe("report");
    expect(exportButton(host)).toBeUndefined();
  });

  it("a save that fails does not break the screen", () => {
    const mine = api();
    mine.saveDayEnd.mockRejectedValue(new Error("no"));
    world.api = mine;
    const { host } = mount(makeGame({ day: 4 }), { isOwner: true });
    expect(stepOf(host)).toBe("splash");
  });

  it("Export backup: the owner on an iPhone, on the final screen only", () => {
    world.api = api(true);
    const { host } = mount(makeGame({ day: 4 }), { isOwner: true });
    expect(exportButton(host)).toBeUndefined();
    skipToReport(host);
    expect(exportButton(host)).toBeTruthy();
  });

  it("Export backup: not for the owner on another platform", () => {
    world.api = api(false);
    const { host } = mount(makeGame({ day: 4 }), { isOwner: true });
    skipToReport(host);
    expect(exportButton(host)).toBeUndefined();
  });

  it("Export backup: not in the footer of a player who is not the owner", () => {
    world.api = api(true);
    const { host } = mount(makeGame({ day: 4 }), { isOwner: false });
    skipToReport(host);
    expect(exportButton(host)).toBeUndefined();
  });
});
