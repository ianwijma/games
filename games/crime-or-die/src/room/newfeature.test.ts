/**
 * A feature that is not there: a farm of the team, with something in the save, a step, an action, an event and words on the screen. **It only
 * stands in the lists,** so this turns red as soon as `game.ts` or `page.ts` does something for each feature by name again.
 *
 * A real one also has its types: a line in `HeadParts` and in `Action` of `head.ts`, and one for each event in `wire/events.ts`. Here is none,
 * so what it hands over is `never` to the compiler. That the compiler names what is forgotten: `roundparts.test.ts` and `acts.test.ts`.
 */
import { GameError } from "@games/game";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { ACTS } from "./acts";
import type { Says } from "./boardpart";
import { saysOf } from "./boardparts";
import { game, lobbyOf } from "./game";
import { HAPPENINGS } from "./happenings";
import type { Head } from "./head";
import type { RoundPart, Tick } from "./roundpart";
import { KEPT, STEPS } from "./roundparts";
import { kindsOf, TestDay } from "./testday";
import { opens } from "./testpage";

interface Farm {
  weeds: number;
}
const farmOf = (head: object) => (head as { farm: Farm }).farm;
/** It has something else now, and everybody hears of it. */
function has(head: Head, ctx: Tick, weeds: number) {
  Object.assign(head, { farm: { weeds } });
  ctx.emit({ k: "farm", farm: farmOf(head) } as never);
}
/** Something grows in every tenth tick. */
const FARM = {
  name: "farm",
  begins: () => ({ weeds: 0 }),
  reads(raw: Farm) {
    if (typeof raw?.weeds !== "number") throw new Error("no farm");
    return { weeds: raw.weeds };
  },
  hears: (_own: Farm, { farm }: { farm: Farm }) => farm,
  travels: () => ({ weeds: 7 }),
  tells: (town: { farm: Farm }, own: Farm) => {
    town.farm = own;
  },
  shows: (page: { mine: string }, _own: Farm, me: string) => {
    page.mine = me;
  },
  remembers: () => ({ farmTicks: 0 }),
  steps(head: Head, ctx: Tick, memory: { farmTicks: number }) {
    memory.farmTicks++;
    if (memory.farmTicks % 10 === 0) has(head, ctx, farmOf(head).weeds + 1);
  },
};
const WEED = {
  parses: ({ much }: Record<string, unknown>) => (typeof much === "number" ? { much } : null),
  does(head: Head, who: string, { much }: { much: number }, ctx: Tick) {
    const { weeds } = farmOf(head);
    if (weeds < much) throw new GameError("Not now");
    has(head, ctx, weeds - much);
    ctx.emit({ k: "weeded", by: who, much } as never);
  },
};
const weeded = vi.fn();

const lists = [KEPT, STEPS] as unknown as RoundPart[][];
beforeAll(() => {
  for (const list of lists) list.push(FARM as never);
  Object.assign(ACTS, { weed: WEED });
  Object.assign(HAPPENINGS, { weeded });
});
afterAll(() => {
  for (const list of lists) list.splice(list.indexOf(FARM as never), 1);
  Reflect.deleteProperty(ACTS, "weed");
  Reflect.deleteProperty(HAPPENINGS, "weeded");
});

const { world } = game;
const loads = (head: object, own: object) =>
  world?.fromSave({ head, world: own } as never, {} as never) as { head: Head };

test("it is in a round from the beginning, steps, and everybody hears of it", () => {
  const day = new TestDay({ mode: "quota" });
  expect(farmOf(day.head)).toEqual({ weeds: 0 });
  const events = day.goes(25);
  expect(farmOf(day.head)).toEqual({ weeds: 2 });
  expect(events.filter((e) => (e.k as string) === "farm")).toHaveLength(2);
  // On another device.
  const { head } = new TestDay();
  for (const e of events) game.applyEvent?.(head, e);
  expect(farmOf(head)).toEqual({ weeds: 2 });
});

test("somebody asks for it, and is refused when it cannot be", () => {
  const day = new TestDay();
  day.goes(30);
  const action = game.parseAction?.({ type: "weed", much: 2 }) as never;
  expect(kindsOf(day.asks("bo", action))).toEqual(["farm", "weeded"]);
  expect(farmOf(day.head)).toEqual({ weeds: 1 });
  expect(() => day.asks("bo", action)).toThrow(new GameError("Not now"));
  expect(() => game.parseAction?.({ type: "weed", much: "all" })).toThrow("Nothing to do");
});

test("it is in a save, and one of before there was a farm begins with none", () => {
  const day = new TestDay({ random: true });
  day.goes(30);
  const { head, world: own } = day.saved();
  const back = loads(head, own);
  expect(farmOf(back.head)).toEqual({ weeds: 3 });
  expect(farmOf(loads({ ...head, farm: undefined }, own).head)).toEqual({ weeds: 0 });
  // One that it does not know is a save that does not open.
  expect(() => loads({ ...head, farm: 3 }, own)).toThrow("no farm");
  expect(lobbyOf({ head: { ...head, farm: 3 } })).toBeUndefined();
  const goesOn = (mode: "recover" | "continue") =>
    world?.rejoin?.(back as never, new TestDay().head, { mode } as never).state.head as Head;
  expect(farmOf(goesOn("recover"))).toEqual({ weeds: 3 });
  expect(farmOf(goesOn("continue"))).toEqual({ weeds: 7 });
});

test("the town hears of it before its step", () => {
  const day = new TestDay();
  day.goes(10);
  const heard: unknown[] = [];
  day.during(() => heard.push((day.live.town as unknown as { farm: Farm }).farm));
  day.goes();
  expect(heard).toEqual([{ weeds: 1 }]);
});

test("the town on a real page hears of it with everything that comes in, and has something of its own", () => {
  const { page, mirror, head, hears } = opens();
  // The head of a new round has it from the list.
  expect(farmOf(head)).toEqual({ weeds: 0 });
  Object.assign(head, { farm: { weeds: 4 } });
  hears();
  expect(farmOf(mirror)).toBe(farmOf(head));
  expect(mirror).toHaveProperty("mine", "ann");
  page.me = "bo";
  hears();
  expect(mirror).toHaveProperty("mine", "bo");
});

test("a real page does something with its event, and the screen says something about it", () => {
  const { page, mirror, says: comes } = opens();
  const event = { k: "weeded", by: "bo", much: 2 } as never;
  const words = {
    weeded: ({ much }: { much: number }) => ({ key: "1", title: `${much}`, about: "" }),
  };
  const all = saysOf([{ id: "farm", says: words as Says }]) as typeof words;
  const said: unknown[] = [];
  page.onNews = (news) => said.push(all.weeded(news as never));
  comes(event);
  expect(weeded.mock.calls).toEqual([[mirror, event, "ann"]]);
  expect(said).toEqual([{ key: "1", title: "2", about: "" }]);
});

/** With such a name all of the above is still green: the farm goes through the lists, and beside it something of today does not. */
test("no part of the head is called by its name in game.ts and page.ts", () => {
  const files = import.meta.glob(["./game.ts", "./page.ts"], {
    query: "?raw",
    import: "default",
    eager: true,
  });
  expect(Object.keys(files)).toEqual(["./game.ts", "./page.ts"]);
  for (const [file, text] of Object.entries(files as Record<string, string>)) {
    const code = text.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    // Something of the file has to be left, or this says nothing.
    expect(code.includes("head.start"), file).toBe(true);
    const found = KEPT.filter(({ name }) => new RegExp(`\\b${name}\\b`, "i").test(code));
    expect(found.map(({ name }) => `${name} in ${file}`)).toEqual([]);
  }
});
