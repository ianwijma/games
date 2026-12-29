/// <reference types="node" />
/** The claw machine: what the owner's device believes of a page, and the real things in the box on that page. */
import { readFileSync } from "node:fs";
import { type Engine, loadEngine } from "@games/claw";
import { beforeAll, describe, expect, test, vi } from "vitest";
import { type Kept, kindsOf, type Play, startBox } from "../designer/claw/box";
import { BAG, thingOf } from "../designer/claw/things";
import { Rng } from "../map/index";
import { AT_ONCE, CLAWS, Claw, type ClawName, type ClawView, OUT, PLAY, TAKES } from "./claw";
import { takingsOf } from "./moments";
import { BIG_BEAR, PRIZES, prizeOf } from "./prizes";

vi.setConfig({ testTimeout: 60_000 });
const RICH = 1_000_000;
const NAMES = Object.keys(CLAWS) as ClawName[];
const viewOf = (c: Claw): ClawView => ({ ...c.view(0), sum: 0, mates: [] });
/** They pay for one, as soon as the claw is back. */
const pays = (c: Claw) => {
  c.step(TAKES);
  return c.ask(0, PLAY, c.view(0).price, RICH);
};

describe("what the owner's device believes", () => {
  test("a play is five dollars, and the next one only when the claw can be back", () => {
    const c = new Claw("bright", new Rng(1, 2, 3));
    c.sit(0);
    expect(c.view(0)).toMatchObject({ kind: "bright", price: 5, round: 0, out: 0, got: [] });
    expect(c.view(0).lies).toHaveLength(10);
    expect(c.ask(0, PLAY, 5, 4)).toBe(0);
    expect(c.ask(0, PLAY, 1, RICH)).toBe(0);
    expect(c.ask(0, PLAY, 5, RICH)).toBe(5);
    expect(c.ask(0, PLAY, 5, RICH)).toBe(0);
    c.step(TAKES / 2);
    expect(c.ask(0, PLAY, 5, RICH)).toBe(0);
    c.step(TAKES / 2);
    expect(c.ask(0, PLAY, 5, RICH)).toBe(5);
    expect(c.view(0).round).toBe(2);
  });
  test("what fell is theirs once, and not before they paid", () => {
    const c = new Claw("shady", new Rng(4, 2, 3));
    c.sit(0);
    const [nr, prize] = c.view(0).lies[3] as [number, number];
    c.ask(0, OUT + nr, 0, RICH);
    expect(c.step(0)).toEqual([]);
    pays(c);
    c.ask(0, OUT + nr, 0, RICH);
    c.ask(0, OUT + nr, 0, RICH);
    expect(c.step(0)).toEqual([{ seat: 0, much: 0, bet: 5, prize }]);
    expect(c.view(0)).toMatchObject({ out: 1, got: [[prize, null]] });
    expect(c.view(0).lies.some((l) => l[0] === nr)).toBe(false);
    // Another play, and what came out before is no news any more.
    pays(c);
    expect(c.view(0)).toMatchObject({ out: 1, got: [] });
  });
  test("two things in one play are both theirs, and each is sold or not", () => {
    const c = new Claw("bright", new Rng(4, 2, 3));
    c.sit(0);
    pays(c);
    const [one, two] = c.view(0).lies as [[number, number], [number, number]];
    for (const [nr] of [one, two]) c.ask(0, OUT + nr, 0, RICH);
    expect(c.step(0).map((p) => p.prize)).toEqual([one[1], two[1]]);
    c.became(0, one[1], false);
    c.became(0, two[1], true);
    expect(c.view(0).got).toEqual([
      [one[1], false],
      [two[1], true],
    ]);
    const worth = prizeOf(one[1]).pays + prizeOf(two[1]).pays;
    expect(takingsOf(viewOf(c))).toEqual({ round: 2, won: worth, bet: 5 });
  });
  test("two of the same are two, and each is a win when it is known what became of it", () => {
    const c = new Claw("giant", new Rng(4, 2, 3));
    c.sit(0);
    pays(c);
    for (const nr of [0, 1]) c.ask(0, OUT + nr, 0, RICH);
    c.step(0);
    const { pays: worth } = prizeOf(BIG_BEAR);
    const now = () => ({ got: c.view(0).got.map(([, sold]) => sold), ...takingsOf(viewOf(c)) });
    expect(now()).toEqual({ got: [null, null], round: 0, won: 0, bet: 20 });
    c.became(0, BIG_BEAR, true);
    expect(now()).toEqual({ got: [true, null], round: 1, won: worth, bet: 20 });
    c.became(0, BIG_BEAR, true);
    expect(now()).toEqual({ got: [true, true], round: 2, won: 2 * worth, bet: 20 });
  });
  test("standing up and down again is no new play, but what leans over the hole still counts", () => {
    const c = new Claw("bright", new Rng(6, 2, 3));
    c.sit(0);
    pays(c);
    const all = c.view(0).lies.map(([nr]) => nr);
    const falls = (many: number) => {
      const had = c.view(0).lies.length;
      for (const nr of all) if (had - c.view(0).lies.length < many) c.ask(0, OUT + nr, 0, RICH);
      return c.step(0).length;
    };
    expect(falls(1)).toBe(1);
    c.sit(0);
    // For who sits down next too: they paid for it.
    expect(falls(1)).toBe(1);
    for (let n = 0; n < 5; n++) {
      c.sit(0);
      falls(AT_ONCE);
    }
    expect(c.view(0).lies).toHaveLength(all.length - AT_ONCE);
  });
  test("nobody empties a box with one play, and an empty one takes no money", () => {
    const c = new Claw("bright", new Rng(9, 2, 3));
    c.sit(0);
    pays(c);
    for (const [nr] of c.view(0).lies) c.ask(0, OUT + nr, 0, RICH);
    expect(c.step(0)).toHaveLength(AT_ONCE);
    for (let n = 0; n < 5; n++) {
      pays(c);
      for (const [nr] of c.view(0).lies) c.ask(0, OUT + nr, 0, RICH);
    }
    expect(c.view(0).lies).toEqual([]);
    expect(c.worth).toBe(0);
    expect(pays(c)).toBe(0);
  });
  test("whoever comes next finds what the last one left, and another seat has a box of its own", () => {
    const c = new Claw("bright", new Rng(2, 1, 1));
    c.sit(0);
    pays(c);
    c.ask(0, OUT + 4, 0, RICH);
    const { seed, lies } = c.view(0);
    expect(c.leave()).toBe(0);
    c.sit(0);
    expect(c.view(0)).toMatchObject({ seed, lies, got: [] });
    c.sit(1);
    expect(c.view(1).seed).not.toBe(seed);
    expect(c.view(1).lies).toHaveLength(10);
  });
  test("what is in the bags goes to nobody's page before it is theirs", () => {
    const c = new Claw("evidence", new Rng(1, 9, 1));
    c.sit(0);
    expect(c.view(0).lies.map((l) => l[1])).toEqual(Array(7).fill(-1));
    pays(c);
    c.ask(0, OUT + 2, 0, RICH);
    expect(c.view(0).got[0]?.[0]).toBeGreaterThanOrEqual(0);
  });
  test("the big one has only bears", () => {
    const c = new Claw("giant", new Rng(1, 9, 1));
    c.sit(0);
    expect(c.view(0).lies.map((l) => l[1])).toEqual(Array(3).fill(BIG_BEAR));
    expect(c.worth).toBe(3 * prizeOf(BIG_BEAR).pays);
  });
});

describe("the things", () => {
  test("every prize is a real thing that the engine can carry", () => {
    for (const { shape, look } of [...PRIZES.keys(), -1].map(thingOf)) {
      const { limbs, blocks = [] } = shape;
      expect(limbs.length + blocks.length).toBeGreaterThan(0);
      expect(look.pieces.length).toBeGreaterThan(0);
      // Nothing sticks out further than the engine counts on.
      for (const { a, b = a, r } of limbs) {
        for (const p of [a, b]) expect(Math.hypot(...p) + r).toBeLessThanOrEqual(14);
      }
      for (const { at, size, r } of blocks) {
        expect(r).toBeGreaterThanOrEqual(0.4);
        expect(r).toBeLessThanOrEqual(Math.min(...size) / 2);
        const corner = at.map((v, k) => Math.abs(v) + (size[k as 0] as number) / 2);
        expect(Math.hypot(...corner)).toBeLessThanOrEqual(14);
      }
    }
  });
  test("what is smooth in the rules slips sooner here too", () => {
    const grip = (id: string) => thingOf(PRIZES.findIndex((p) => p.id === id)).shape.grip;
    expect(grip("spider")).toBeGreaterThan(grip("duck"));
    expect(grip("duck")).toBeGreaterThan(grip("pistol"));
    expect(grip("pistol")).toBeGreaterThan(grip("grenades"));
  });
  test("a bag shows nothing of what is in it", () => {
    expect(kindsOf("evidence")).toEqual([-1]);
    expect(thingOf(-1)).toBe(BAG);
  });
});

describe("the box on the page", () => {
  let engine: Engine;
  beforeAll(async () => {
    const file = new URL("../../../../packages/claw/src/engine.wasm", import.meta.url);
    engine = await loadEngine(new Uint8Array(readFileSync(file)));
  });
  /** A machine and a page at it, that hears at once what the owner's device says. */
  function sits(claw: Claw, kept?: Kept, hears = () => true) {
    claw.sit(0);
    const say = (what: number, much: number) => {
      if (!hears()) return false;
      const had = claw.ask(0, what, much, RICH);
      return what === PLAY ? had > 0 : true;
    };
    return startBox(engine, viewOf(claw), say, kept);
  }
  /** Goes to a thing that lies free, and drops. What it said until the claw was back. */
  function plays(claw: Claw, play: Play, rng: Rng) {
    const { box } = play;
    const { reach } = box.facts;
    const poses = box.poses();
    const all: [x: number, y: number, z: number][] = [];
    for (let at = 8 + 4 * 9; at < poses.length; at += 9) {
      if ((poses[at + 7] as number) < 0) continue;
      all.push([poses[at] as number, poses[at + 1] as number, poses[at + 2] as number]);
    }
    const free = all.filter(([x, y, z]) =>
      all.every((o) => o[1] - y < 4 || Math.hypot(o[0] - x, o[2] - z) > 8),
    );
    const [x, , z] = free[rng.int(free.length)] ?? [0, 0, 0];
    // What leaned over the glass can still fall in while they steer.
    const news: string[] = [];
    for (let n = 0; n < 240; n++) {
      const now = box.poses();
      const [dx, dz] = [x - (now[0] as number), z - (now[2] as number)];
      const to = (v: number) => Math.max(-1, Math.min(1, v / 4));
      box.stick(to(dx), z < reach.back ? -1 : to(dz));
      news.push(...play.step());
    }
    box.stick(0, 0);
    claw.step(TAKES);
    play.hears(viewOf(claw));
    if (box.left === 0) return news;
    if (!play.drop()) return null;
    do news.push(...play.step());
    while (box.phase !== "steer");
    return news;
  }

  test("has all that the owner's device says, and the same pile for everybody", () => {
    for (const name of NAMES) {
      const claw = new Claw(name, new Rng(3, 3, 3));
      const [one, two] = [sits(claw), sits(claw)];
      expect(one.box.left).toBe(CLAWS[name].toys);
      expect(one.box.hash()).toBe(two.box.hash());
      expect(one.box.overlap()).toBeLessThan(0.2);
      expect(one.ready).toBe(true);
    }
  });
  test("whoever goes on gets things out of every machine, and both sides know the same", () => {
    for (const name of NAMES) {
      const claw = new Claw(name, new Rng(6, 1, 8));
      const play = sits(claw);
      const rng = new Rng(5, 5, 5);
      const all: string[] = [];
      for (let n = 0; n < 12 && play.box.left > 0; n++) {
        const had = play.box.left;
        const news = plays(claw, play, rng);
        if (!news) throw new Error("It did not go down");
        const out = news.filter((what) => what === "out").length;
        expect(play.box.left).toBe(had - out);
        // Either something came out, or it says why not.
        expect(news.length).toBeGreaterThan(0);
        expect(claw.view(0).lies.length).toBe(play.box.left);
        all.push(...news);
        expect(claw.view(0).out).toBe(all.filter((what) => what === "out").length);
      }
      expect(all, name).toContain("out");
    }
  });
  test("lies there as they left it, without what somebody took since", () => {
    const claw = new Claw("shady", new Rng(8, 1, 8));
    const play = sits(claw);
    plays(claw, play, new Rng(1, 1, 1));
    const kept = play.keep();
    const { left } = play.box;
    expect(sits(claw, kept).box.left).toBe(left);
    const [gone] = claw.view(0).lies[0] as [number, number];
    pays(claw);
    claw.ask(0, OUT + gone, 0, RICH);
    expect(sits(claw, kept).box.left).toBe(left - 1);
  });
  test("tells it again when nobody heard that something fell", () => {
    const claw = new Claw("bright", new Rng(12, 1, 8));
    let hears = true;
    const play = sits(claw, undefined, () => hears);
    const rng = new Rng(2, 5, 5);
    for (let n = 0; n < 12; n++) {
      const { box } = play;
      const had = box.left;
      const step = play.step;
      // The line is gone as soon as the claw is on its way.
      play.step = () => {
        hears = box.phase === "steer";
        return step();
      };
      plays(claw, play, rng);
      play.step = step;
      if (box.left === had) continue;
      expect(claw.view(0).lies.length).toBe(had);
      hears = true;
      for (let k = 0; k < 90; k++) play.step();
      expect(claw.view(0).lies.length).toBe(box.left);
      return;
    }
    throw new Error("Nothing ever fell");
  });
  test("what did not count lies in it again when they sit down again", () => {
    const claw = new Claw("bright", new Rng(12, 1, 8));
    claw.sit(0);
    // It hears of the plays, and not of what fell.
    const deaf = (what: number, much: number) =>
      what === PLAY ? claw.ask(0, what, much, RICH) > 0 : true;
    const play = startBox(engine, viewOf(claw), deaf);
    const rng = new Rng(2, 5, 5);
    for (let n = 0; n < 12 && play.box.left === 10; n++) plays(claw, play, rng);
    expect(play.box.left).toBeLessThan(10);
    const again = startBox(engine, viewOf(claw), deaf, play.keep());
    expect(again.box.left).toBe(10);
    // It comes from above, and then they can play.
    expect(again.ready).toBe(false);
    for (let n = 0; n < 60; n++) again.step();
    expect(again.ready).toBe(true);
    expect(startBox(engine, viewOf(claw), deaf, again.keep()).box.left).toBe(10);
  });
  test("without money it does not go down", () => {
    const claw = new Claw("bright", new Rng(1, 1, 8));
    const play = startBox(engine, viewOf(claw), (what) => what !== PLAY);
    expect(play.drop()).toBe(false);
    expect(play.box.phase).toBe("steer");
  });
});
