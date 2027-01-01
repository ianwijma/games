// @vitest-environment jsdom
/**
 * The six parts of the board that are about the day: when each of them is there, what it is handed, and what it asks the game. What they look
 * like has a test for each screen, and their places among the others are in `boardparts.test.ts` and `board.test.tsx` of `room/`.
 */
import * as shell from "@games/react";
import type { ComponentType } from "react";
import { beforeEach, describe, expect, test, vi } from "vitest";
import { testCity } from "../../level/testcity";
import { PATIENCE } from "../../play/run";
import type { World } from "../../play/world";
import type { BoardNow, BoardPart } from "../../room/boardpart";
import type { RoomPage } from "../../room/page";
import { message, morning, nightLine, notices, report, saves } from "./hud";
import { colour, nameOf, onScreen, people, rowOf, runOf } from "./testscreen";

const screen = onScreen();
const { draws, wait, texts, press } = screen;

const mates = new Set<string>();
const page = {
  ...{ me: "ann", now: 2000, onNews: null },
  mate: (id: string) => (mates.has(id) ? { x: 1, y: 2 } : null),
} as unknown as RoomPage & { now: number };
const world = {
  flow: { city: testCity(), finder: { areaAt: () => null } },
  ...{ banks: [], dealers: { all: [] } },
} as unknown as World;
const [act, again, stopsReading, begins] = [vi.fn(), vi.fn(), vi.fn(), vi.fn()];
beforeEach(() => {
  Object.assign(page, { now: 2000 });
  mates.clear();
  for (const one of [act, again, stopsReading, begins]) one.mockClear();
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});
const AWAY = { asleep: false, reading: false, picks: false, asking: null };
const REPORT = { day: 2, quota: 7500, banked: 8100, line: [0, 8100], heats: [], rows: [] };
const night = (more: Parameters<typeof runOf>[0] = {}) =>
  runOf({ phase: "night", since: 1900, until: 0, report: REPORT, ...more });
const nowOf = (more: Partial<BoardNow> = {}): BoardNow =>
  ({
    ...{ page, world, inside: true, head: { dice: null }, run: night(), me: "ann", isOwner: true },
    ...{
      here: people("ann", "bo"),
      nameOf,
      name: nameOf,
      colour,
      act,
      again,
      stopsReading,
      begins,
    },
    ...{ chat: { inline: () => <em>All that was said</em> }, making: null, elsewhere: false },
    ...{ buzz: { card: null, news: false, read: () => {} }, over: AWAY, says: {} },
    ...more,
  }) as unknown as BoardNow;
const shows = (part: BoardPart, more: Partial<BoardNow> = {}) => {
  const Show = part.Show as ComponentType<BoardNow>;
  draws(<Show {...nowOf(more)} />);
  return screen.box.innerHTML !== "";
};
const over = (more: Partial<BoardNow["over"]>) => ({ over: { ...AWAY, ...more } });
const asked = () => act.mock.calls.map(([action]) => action);

test("the message on the phone: what they answer is that they are ready, or not any more", () => {
  const card = (does: "yes" | "back") => ({
    ...{ key: does, title: "Well?", about: "", answers: [["So be it", does]] as const },
  });
  for (const does of ["yes", "back"] as const) {
    const read = vi.fn();
    expect(shows(message, { buzz: { card: card(does), news: true, read } })).toBe(true);
    press("So be it");
    expect(read).toHaveBeenCalledTimes(1);
  }
  expect(asked()).toEqual([
    { type: "ready", on: true },
    { type: "ready", on: false },
  ]);
  expect(shows(message)).toBe(false);
});

describe("the line at night", () => {
  test("only then, and only once there is a page", () => {
    expect(shows(nightLine)).toBe(true);
    expect(texts("p > *")[1]).toBe("Waiting for you and Bo");
    for (const phase of ["wait", "day", "over"] as const) {
      expect(shows(nightLine, { run: runOf({ phase }) }), phase).toBe(false);
    }
    expect(shows(nightLine, { page: null })).toBe(false);
    expect(shows(nightLine, { run: null })).toBe(false);
  });
  test("the owner goes on without the others, and it knows of the city of tomorrow", () => {
    page.now = 1900 + PATIENCE;
    shows(nightLine);
    wait(500);
    press("Begin without them");
    expect(asked()).toEqual([{ type: "go" }]);
    shows(nightLine, { isOwner: false });
    expect(texts("button")).toEqual([]);
    shows(nightLine, { making: 0.5 });
    expect(texts("p > *")).toEqual(["Making the city of tomorrow", "50%"]);
  });
});

describe("the notices", () => {
  test("stand there while they are in a city, each one as another line", () => {
    expect(shows(notices)).toBe(true);
    expect(texts("p > *")).toEqual(["Day 2 done", "$8,100 in the bank. Go shopping!"]);
    const first = screen.box.querySelector("p");
    shows(notices, { run: night({ banked: 1 }) });
    expect(screen.box.querySelector("p")).toBe(first);
    shows(notices, { run: night({ day: 3 }) });
    expect(screen.box.querySelector("p")).not.toBe(first);
    expect(shows(notices, { inside: false })).toBe(false);
    expect(shows(notices, { run: null })).toBe(true);
  });
  test("nobody listens to the city while it is still being made", () => {
    shows(notices);
    expect(page.onNews).not.toBeNull();
    shows(notices, { world: null });
    expect(page.onNews).toBeNull();
  });
});

/**
 * The board is drawn again whenever something of the room changes, and hands over new lists and new functions each time. A part that is made
 * anew by that loses what somebody tapped, where they scrolled to and its clocks, and the message on the phone shakes again.
 */
describe("drawn again with everything anew, a part is the same one on the page", () => {
  const anew = (more: Partial<BoardNow>): Partial<BoardNow> => ({
    ...{ act: (a) => act(a), again: () => again(), begins: (place) => begins(place) },
    ...{
      stopsReading: () => stopsReading(),
      colour: (id) => colour(id),
      nameOf: (id) => nameOf(id),
    },
    ...{ here: people("ann", "bo"), head: { dice: null } as unknown as BoardNow["head"] },
    ...more,
  });
  const card = () => ({ key: "made 2", title: "Quota hit!", about: "", answers: [] });
  const buzz = () => ({ card: card(), news: true, read: () => {} });
  const all: readonly [name: string, part: BoardPart, more: () => Partial<BoardNow>][] = [
    ["the message", message, () => ({ buzz: buzz() })],
    ["the line at night", nightLine, () => ({})],
    ["the notices", notices, () => ({})],
    ["the report that they read", report, () => over({ reading: true })],
    ["the report at night", report, () => over({ asleep: true })],
    [
      ...(["the vote", morning] as const),
      () => ({ ...over({ picks: true }), run: runOf({ phase: "wait", until: 0 }) }),
    ],
  ];
  test.each(all)("%s", (_name, part, more) => {
    shows(part, anew(more()));
    const first = screen.box.firstElementChild;
    expect(first).not.toBeNull();
    shows(part, anew(more()));
    expect(screen.box.firstElementChild).toBe(first);
  });
  test("and what keeps the game does that once", () => {
    const saveDayEnd = vi.fn(async () => {});
    vi.spyOn(shell, "useWorldSave").mockImplementation(() => ({ saveDayEnd }) as never);
    for (const _ of [1, 2]) shows(saves, anew({}));
    expect(saveDayEnd).toHaveBeenCalledTimes(1);
  });
});

test("the game is kept at night and at the end, and at no other moment", () => {
  const saveDayEnd = vi.fn(async () => {});
  vi.spyOn(shell, "useWorldSave").mockReturnValue({ saveDayEnd } as never);
  for (const run of [null, runOf({ phase: "wait" }), runOf()]) shows(saves, { run });
  expect(saveDayEnd).not.toHaveBeenCalled();
  shows(saves);
  shows(saves, { run: night({ day: 3 }) });
  shows(saves, { run: runOf({ day: 3, phase: "over" }) });
  expect(saveDayEnd.mock.calls).toEqual([
    ...[[{ ended: false }], [{ ended: false }], [{ ended: true }]],
  ]);
});

describe("the report", () => {
  const covers = (more: Partial<BoardNow["over"]>) => report.covers?.(nowOf(over(more)));
  test("is there when they sleep and when they read it, and then the game is not on the screen", () => {
    expect([covers({}), covers({ picks: true })]).toEqual([false, false]);
    expect([covers({ asleep: true }), covers({ reading: true })]).toEqual([true, true]);
    expect(shows(report)).toBe(false);
    expect(shows(report, over({ asleep: true }))).toBe(true);
    expect(shows(report, over({ reading: true }))).toBe(true);
    expect(shows(report, { ...over({ asleep: true }), page: null })).toBe(false);
    expect(shows(report, { ...over({ asleep: true }), run: null })).toBe(false);
  });
  test("they read it: with a way back, without the chat", () => {
    shows(report, over({ reading: true }));
    expect(texts("footer")).toEqual(["Back"]);
    expect(texts("em")).toEqual([]);
    press("Back");
    expect(stopsReading).toHaveBeenCalledTimes(1);
  });
  test("they sleep: with the chat and without a way back, also when they read it at that moment", () => {
    shows(report, { ...over({ asleep: true, reading: true }), here: people("ann") });
    expect(texts("em")).toEqual(["All that was said"]);
    expect(texts("footer button")).toEqual(["Ready for day 3"]);
    expect(texts("footer p")[0]).toMatch(/^The city is repaired/);
    press("Ready for day 3");
    page.now = 1900 + PATIENCE;
    shows(report, { ...over({ asleep: true }), run: night({ yes: ["ann"] }) });
    wait(500);
    press("Begin without them");
    press("Not ready");
    expect(asked()).toEqual([
      { type: "ready", on: true },
      { type: "go" },
      { type: "ready", on: false },
    ]);
    // A room without a chat.
    shows(report, { ...over({ asleep: true }), chat: undefined });
    expect(texts("h3")).not.toContain("Chat");
  });
  test("with Random it says so, also in the second city", () => {
    const head = { dice: { seed: "h", nr: 2 } } as unknown as BoardNow["head"];
    shows(report, { ...over({ asleep: true }), head, here: people("ann") });
    expect(texts("footer p")[0]).toMatch(/another city/);
    shows(report, { ...over({ asleep: true }), head, making: 0.3 });
    expect(texts("footer button")).toEqual(["Making the city… 30%"]);
    shows(report, { ...over({ asleep: true }), head: null, here: people("ann") });
    expect(texts("footer p")[0]).toMatch(/^The city is repaired/);
  });
  test("everybody in their colour, and at the end the owner begins again", () => {
    const rows = [rowOf("bo", { earned: 5 }), rowOf("di", { earned: 2 })];
    shows(report, { ...over({ reading: true }), run: night({ report: { ...REPORT, rows } }) });
    const dots = [...screen.box.querySelectorAll<HTMLElement>(".cod-dot")];
    expect(dots.map((el) => el.style.background)).toEqual([colour("bo"), colour("di")]);
    shows(report, { ...over({ asleep: true }), run: night({ phase: "over" }) });
    press("New run");
    expect(again).toHaveBeenCalledTimes(1);
  });
});

describe("where the day begins", () => {
  const picks = over({ picks: true });
  test("as long as they pick, and then the game is not on the screen", () => {
    expect(morning.covers?.(nowOf(picks))).toBe(true);
    expect(morning.covers?.(nowOf(over({ asleep: true })))).toBe(false);
    const run = runOf({ phase: "wait", until: 0 });
    expect(shows(morning, { ...picks, run })).toBe(true);
    expect(shows(morning, { run })).toBe(false);
    expect(shows(morning, { ...picks, run, page: null })).toBe(false);
    expect(shows(morning, { ...picks, run, world: null })).toBe(false);
  });
  test("who plays here is there, and of the others only who is on the page", () => {
    const run = runOf({ phase: "wait", until: 0 });
    mates.add("bo");
    shows(morning, { ...picks, run, here: people("ann", "bo", "cy") });
    expect(texts("footer > p")).toEqual(["Waiting for Cy"]);
    mates.add("cy");
    shows(morning, { ...picks, run, here: people("ann", "bo", "cy") });
    expect(texts("footer > p")[0]).toMatch(/^Most votes wins/);
  });
  test("with days it asks the game, and who roams free begins by themselves", () => {
    shows(morning, { ...picks, run: runOf({ phase: "wait", until: 0 }) });
    screen.does(() => screen.box.querySelector<HTMLElement>(".cod-home")?.click());
    expect([asked(), begins.mock.calls]).toEqual([[{ type: "pick", place: 0 }], []]);
    shows(morning, { ...picks, run: null });
    press("Begin here");
    expect([asked().length, begins.mock.calls]).toEqual([1, [[0]]]);
  });
});
