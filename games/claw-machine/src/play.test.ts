// @vitest-environment jsdom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { type Engine, loadEngine } from "@games/claw";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PLAYS, type Way } from "./game";
import { type Play, startPlay } from "./play";
import { LEVELS, type Setup, type Values } from "./setup";
import { readBest, readSave, readShelf, writeSave } from "./store";

// The real physics and rules, without a graphics card or a loudspeaker.
vi.mock("@games/claw", async (all) => ({
  ...(await all<object>()),
  createDrawer: () => ({ resize() {}, draw() {}, dispose() {} }),
  createSound: () => ({ on: true, tap() {}, step() {}, notes() {}, dispose() {} }),
}));

let engine: Engine;
beforeAll(async () => {
  const file = resolve(import.meta.dirname, "../../../packages/claw/src/engine.wasm");
  engine = await loadEngine(new Uint8Array(readFileSync(file)));
});

let picture: FrameRequestCallback = () => {};
let time = 0;
let play: Play;
beforeEach(() => {
  localStorage.clear();
  // Always the same boxes: with others a test may fail once in fifty times.
  let state = 7919;
  vi.spyOn(Math, "random").mockImplementation(() => {
    state = (state * 1_103_515_245 + 12_345) % 2 ** 31;
    return state / 2 ** 31;
  });
  vi.stubGlobal("requestAnimationFrame", (next: FrameRequestCallback) => {
    picture = next;
    return 1;
  });
});
afterEach(() => {
  play.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});
const steps = (count: number) => {
  for (let i = 0; i < count; i++) {
    time += 1000 / 60;
    picture(time);
  }
};
const until = (done: () => boolean, most = 3000) => {
  let count = 0;
  while (!done() && count++ < most) steps(1);
  expect(done()).toBe(true);
};
const start = (values: Partial<Values> = {}, way: Way = "endless") => {
  const setup: Setup = { ...LEVELS.medium.values, level: "medium", ...values };
  play = startPlay(document.createElement("canvas"), engine, setup, way);
  // The first picture is only a picture: nothing moves in it yet.
  steps(3);
  until(() => play.hud.ready);
  // A toy may still roll in the hole, and then it falls in once more: so long nobody plays, and no clock runs.
  steps(240);
  until(() => play.hud.ready);
};
const dropOne = () => {
  play.drop();
  expect(play.hud.ready).toBe(false);
  until(() => play.hud.ready || play.hud.over !== null);
};

describe("the clock", () => {
  it("runs from when you first move the claw, and then drops it", () => {
    start({ clock: 10 });
    // Whoever only looks has all the time.
    steps(900);
    expect(play.hud).toMatchObject({ ready: true, seconds: 10, plays: 0 });
    play.steer(0.2, 0);
    steps(3);
    play.steer(0, 0);
    steps(60 * 6);
    expect(play.hud).toMatchObject({ ready: true, seconds: 4, plays: 0 });
    steps(60 * 4);
    expect(play.hud).toMatchObject({ ready: false, seconds: 10, plays: 1 });
    // The next play waits for you again.
    until(() => play.hud.ready);
    steps(700);
    expect(play.hud.plays).toBe(1);
  });

  it("stands still while a sheet lies over the machine, and is not there without one", () => {
    start({ clock: 10 });
    play.steer(0.2, 0);
    steps(70);
    const sheet = document.createElement("dialog");
    sheet.setAttribute("open", "");
    document.body.append(sheet);
    steps(900);
    expect(play.hud).toMatchObject({ seconds: 9, plays: 0 });
    sheet.remove();
    play.dispose();
    start();
    play.steer(0.2, 0);
    steps(2000);
    expect(play.hud).toMatchObject({ seconds: null, plays: 0 });
  });
});

describe("a fixed number of plays", () => {
  it("is over after the last one, and another game starts with all of them", () => {
    start({ toys: 10, grab: "strong" }, "plays");
    for (let i = 0; i < PLAYS; i++) {
      expect(play.hud.run?.left).toBe(PLAYS - i);
      dropOne();
    }
    until(() => play.hud.over !== null);
    expect(play.hud).toMatchObject({ over: "plays", ready: false });
    play.drop();
    expect(play.hud.plays).toBe(PLAYS);
    const won = play.hud.run?.won ?? 0;
    expect(readBest("medium") ?? 0).toBe(won);
    play.dispose();
    expect(readSave("plays")).toBeNull();
    expect(readShelf().plays).toBe(PLAYS);
    start({ toys: 10 }, "plays");
    play.again();
    expect(play.hud).toMatchObject({ over: null, run: { left: PLAYS, won: 0 } });
  });

  it("goes on where it was", () => {
    start({}, "plays");
    dropOne();
    dropOne();
    play.dispose();
    const saved = readSave("plays");
    expect(saved).toMatchObject({ run: { left: PLAYS - 2 }, setup: { level: "medium" } });
    start({}, "plays");
    expect(play.hud.run?.left).toBe(PLAYS - 2);
  });
});

describe("the box", () => {
  it("fills itself, or not when you play it empty", () => {
    for (const refill of [true, false]) {
      start({ toys: 10, refill });
      play.dispose();
      const saved = readSave("endless");
      if (!saved) throw new Error("not saved");
      // Somebody took most of them out: 33 bytes are one toy.
      writeSave("endless", { ...saved, box: saved.box.slice(0, 33), toys: 1 });
      start({ toys: 10, refill });
      play.dispose();
      expect(readSave("endless")?.toys).toBe(refill ? 10 : 1);
      localStorage.clear();
    }
  });

  it("is over when you played it empty", () => {
    start({ toys: 10, refill: false });
    play.dispose();
    const saved = readSave("endless");
    if (!saved) throw new Error("not saved");
    writeSave("endless", { ...saved, box: saved.box.slice(0, 1), toys: 1 });
    const setup: Setup = { ...LEVELS.medium.values, level: "medium", refill: false };
    play = startPlay(document.createElement("canvas"), engine, setup, "endless");
    until(() => play.hud.over !== null, 200);
    expect(play.hud).toMatchObject({ over: "empty", ready: false, toys: 0 });
    play.again();
    expect(play.hud).toMatchObject({ over: null, toys: 30 });
  });

  it("is a new one when you empty your shelf", () => {
    start();
    dropOne();
    play.emptyShelf();
    expect(play.hud).toMatchObject({ plays: 0, found: 0, filling: true });
  });
});
