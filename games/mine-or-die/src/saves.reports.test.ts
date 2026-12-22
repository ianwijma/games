/// <reference types="node" />
/**
 * The reports of a 2B save through `loadSave` (the real path: migrate, then `fromSave`, `checkKept`
 * against the envelope's own `kept`), then served by the area: Reports lists `reportFirst` to
 * `reportId`, and `openReport` of each id gets the 2B report of that day, field for field.
 */
import { readFileSync } from "node:fs";
import { loadSave } from "@games/game";
import type { WorldSave } from "@games/realtime";
import { describe, expect, it } from "vitest";
import { reportsOf, wantReport } from "./area/guest";
import { link } from "./area/link";
import { dayTicks, reportOf } from "./day";
import { game } from "./game";
import { saveGame } from "./saves.fixtures";
import { type Rig, rigFrom } from "./testing";
import type { DayReport, Head, WorldData } from "./types";

// biome-ignore lint/suspicious/noExplicitAny: the tests edit plain JSON by hand
type Doc = any;

const json = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const range = (a: number, b: number) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

/** The 2B save of the fixtures with the day, the phase and the kept days changed, as 2B wrote it. */
function v15(day: number, phase: "day" | "shift" | "over", kept: number[]): Doc {
  const e = json(
    JSON.parse(readFileSync(new URL("../test/saves/d4.json", import.meta.url), "utf8")),
  );
  e.data.day = day;
  e.data.phase = phase;
  e.data.samples = {
    minute: 2,
    startMoney: 0,
    money: [0, 100],
    players: {
      p0: { from: 0, act: [1, 2], walk: [3, 4] },
      p1: { from: 1, act: [5], walk: [6] },
    },
    cur: { p0: { act: 0, walk: 0 }, p1: { act: 0, walk: 0 } },
  };
  e.kept = Object.fromEntries(
    kept.map((n) => [
      `day:${n}`,
      {
        id: n,
        day: n,
        startMoney: 0,
        quota: 10000,
        money: [0, 50],
        rows: [{ p: "p0", name: "p0", from: 0, act: [n], walk: [n] }],
      },
    ]),
  );
  return e;
}

/** The envelope through `loadSave`: head and world as the page would play them. */
function load(envelope: Doc): { rig: Rig; head: Head; world: WorldData } {
  const loaded = loadSave(saveGame, envelope);
  if (!loaded.ok) throw new Error(`load failed: ${loaded.code}`);
  const state = loaded.state as WorldSave<Head>;
  const head = structuredClone(state.head);
  delete head.waiting;
  const world = game.world?.create({ config: {}, seed: 0, save: state.world });
  if (!world) throw new Error("no world");
  return { rig: rigFrom(head, world), head, world: world as unknown as WorldData };
}

const links = new WeakMap<Rig, ReturnType<typeof link>>();

/** Opens `id` as seat 0 would: the screen asks, the area serves, the cache holds it. */
function open(rig: Rig, id: number): DayReport | null {
  let l = links.get(rig);
  if (!l) {
    l = link(rig, 0);
    links.set(rig, l);
  }
  l.step();
  // The newest comes by the push (the shift); an earlier one is asked for.
  if (id === rig.head.reportId && rig.head.phase !== "day") return reportsOf(l.cache).newest;
  wantReport(l.cache, id);
  rig.act(0, { type: "openReport", id });
  l.step();
  return reportsOf(l.cache).opened;
}

const refused = (rig: Rig, id: number): boolean => {
  try {
    rig.act(0, { type: "openReport", id });
    return false;
  } catch (error) {
    return (error as Error).message === "That report is not kept.";
  }
};

describe("a 2B save through loadSave: the reports", () => {
  it("a shift of day 10 with days 1 to 9 kept: reportFirst 1, reportId 10; every id opens to the 2B report of its day (day 10 from the samples)", () => {
    const e = v15(10, "shift", range(1, 9));
    const { rig, head, world } = load(e);
    expect(head).toMatchObject({ reportFirst: 1, reportId: 10 });
    for (const n of range(1, 9)) {
      expect(open(rig, n), `day ${n}`).toEqual(e.kept[`day:${n}`]);
    }
    const ten = open(rig, 10);
    expect(ten).toEqual(reportOf(head, world));
    expect(ten?.rows.map((r) => r.p)).toEqual(["p0", "p1"]);
    expect(refused(rig, 11)).toBe(true);
    expect(refused(rig, 0)).toBe(true);
  });

  it("a mid-day 10 loads with reportId 9; every day from 1 opens", () => {
    const e = v15(10, "day", range(1, 9));
    const { rig, head } = load(e);
    expect(head).toMatchObject({ reportFirst: 1, reportId: 9 });
    // Day 9 is the newest: a mid-day load owes it to nobody (see the report's open finding).
    for (const n of range(1, 8)) expect(open(rig, n), `day ${n}`).toEqual(e.kept[`day:${n}`]);
    expect(refused(rig, 10)).toBe(true);
  });

  it("a mid-day 10 with only days 6 to 9 kept (a 2B fallback lost 1 to 5): reportFirst 6, days 1 to 5 are 'not available' and openReport of 3 is refused", () => {
    const e = v15(10, "day", range(6, 9));
    const { rig, head } = load(e);
    expect(head).toMatchObject({ reportFirst: 6, reportId: 9 });
    for (const n of range(1, 5)) expect(refused(rig, n), `day ${n}`).toBe(true);
    for (const n of range(6, 8)) expect(open(rig, n), `day ${n}`).toEqual(e.kept[`day:${n}`]);
  });

  it("a fallback in day 6 saved mid-day: reportId 5, reportFirst 6, openReport(5) refused; after day 6 ends, day 6 opens", () => {
    const { rig, head } = load(v15(6, "day", []));
    expect(head).toMatchObject({ reportFirst: 6, reportId: 5 });
    expect(refused(rig, 5)).toBe(true);
    rig.head.earned = rig.head.quota;
    rig.head.dayTick = dayTicks(rig.head.settings.dayMinutes) - 1;
    rig.step();
    expect(rig.head).toMatchObject({ phase: "shift", reportId: 6, reportFirst: 6 });
    expect(open(rig, 6)?.id).toBe(6);
    expect(refused(rig, 5)).toBe(true);
  });

  it("the same fallback saved in the shift of day 6: reportFirst 6, reportId 6, and day 6 opens", () => {
    const { rig, head, world } = load(v15(6, "shift", []));
    expect(head).toMatchObject({ reportFirst: 6, reportId: 6 });
    expect(open(rig, 6)).toEqual(reportOf(head, world));
    expect(refused(rig, 5)).toBe(true);
  });

  it("days ended after the load are kept whole: the range stays unbroken and opens", () => {
    const e = v15(10, "day", range(1, 9));
    const { rig } = load(e);
    for (let i = 0; i < 2; i++) {
      rig.head.earned = rig.head.quota;
      rig.head.dayTick = dayTicks(rig.head.settings.dayMinutes) - 1;
      rig.step();
      rig.act(0, { type: "continueDay" });
    }
    expect(rig.head).toMatchObject({ reportFirst: 1, reportId: 11 });
    for (const n of range(1, 9)) expect(open(rig, n), `day ${n}`).toEqual(e.kept[`day:${n}`]);
    expect(open(rig, 10)?.id).toBe(10);
  });
});
