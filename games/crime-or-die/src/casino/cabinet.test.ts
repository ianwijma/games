/** The machines of an arcade that ask for quick hands: that they can be played, what they pay, and that nobody makes up a score. */
import { describe, expect, test } from "vitest";
import { Rng } from "../map/index";
import {
  Cabinet,
  type CabinetView,
  GOAL,
  gameDice,
  PLAY,
  POINTS,
  PRICE,
  RECORD,
  SCORE,
} from "./cabinet";
import { LANES, mostAfter, newRoad, type Road, scoreOf, steerRoad, stepRoad } from "./lanes";
import { allOf, HOLES, PLAYS, popAt, popsOf } from "./popups";

const RICH = 1000;
/** Drives as somebody does who looks ahead: `sees` metres, and they need so many seconds before they do something. */
function drives(seed: number, sees: number, slow: number): Road {
  const [road, rng] = [newRoad(), gameDice(seed)];
  let waits = 0;
  for (let t = 0; t < 240 && !road.over; t += 1 / 60) {
    waits -= 1 / 60;
    if (waits <= 0) {
      const blocked = (lane: number) =>
        road.traffic.some((c) => c.look !== "coin" && c.lane === lane && c.y > -5 && c.y < sees);
      if (blocked(road.lane)) {
        // The closest lane that is free, and that they get to.
        const all = Array.from({ length: LANES }, (_, k) => k).filter((k) => !blocked(k));
        const to = all.sort((p, q) => Math.abs(p - road.lane) - Math.abs(q - road.lane))[0];
        if (to !== undefined && to !== road.lane) {
          steerRoad(road, to > road.lane ? 1 : -1);
          waits = slow;
        }
      }
    }
    stepRoad(road, rng, 1 / 60);
  }
  return road;
}
const mean = (all: readonly number[]) => all.reduce((a, b) => a + b, 0) / all.length;

describe("No Brakes", () => {
  test("whoever does nothing hits something soon, and whoever looks gets much further", () => {
    const seeds = Array.from({ length: 40 }, (_, k) => k + 1);
    const asleep = seeds.map((s) => scoreOf(drives(s, 0, 9)));
    const awake = seeds.map((s) => scoreOf(drives(s, 17, 0.28)));
    expect(mean(asleep)).toBeLessThan(260);
    expect(mean(awake)).toBeGreaterThan(mean(asleep) * 3);
    // It gets harder, so it ends for everybody.
    expect(awake.filter((s) => s >= 2500).length).toBeLessThan(6);
  });
  test("there is a way through every row", () => {
    for (let seed = 1; seed < 30; seed++) {
      const [road, rng] = [newRoad(), gameDice(seed)];
      const rows = new Map<number, Set<number>>();
      for (let t = 0, n = 0; t < 60; t += 1 / 30) {
        const before = road.traffic.length;
        // Nobody drives here: what comes is only looked at.
        Object.assign(road, { over: false, lane: 0, x: -9 });
        stepRoad(road, rng, 1 / 30);
        const fresh = road.traffic.filter((c) => c.y > 37 && c.look !== "coin");
        if (road.traffic.length > before) rows.set(n++, new Set(fresh.map((c) => c.lane)));
      }
      expect(rows.size).toBeGreaterThan(20);
      for (const lanes of rows.values()) expect(lanes.size).toBeLessThan(LANES);
    }
  });
  test("no honest score is more than what can be true", () => {
    for (let seed = 1; seed < 60; seed++) {
      const road = drives(seed, 17, 0.2);
      expect(scoreOf(road)).toBeLessThanOrEqual(mostAfter(road.time));
    }
  });
});

describe("what pops up", () => {
  test("comes for half a minute, faster and faster, and never twice in the same hole", () => {
    for (let seed = 1; seed < 40; seed++) {
      const pops = popsOf(gameDice(seed));
      expect(pops.length).toBeGreaterThan(45);
      for (const [k, p] of pops.entries()) {
        expect(p.hole).toBeLessThan(HOLES);
        expect(p.to).toBeLessThanOrEqual(PLAYS);
        expect(p.to - p.from).toBeGreaterThan(0.4);
        const other = pops.slice(k + 1).find((o) => o.hole === p.hole);
        if (other) expect(other.from).toBeGreaterThan(p.to);
      }
      // A good player has room to miss some.
      expect(allOf(pops)).toBeGreaterThan(GOAL * 1.35);
    }
  });
  test("each of them counts once", () => {
    const pops = popsOf(gameDice(3));
    const [first] = pops;
    if (!first) throw new Error("Nothing came up");
    const [hit, t] = [new Set<number>(), first.from + 0.1];
    expect(popAt(pops, hit, first.hole, first.from - 0.01)).toBe(-1);
    expect(popAt(pops, hit, first.hole, t)).toBe(0);
    hit.add(0);
    expect(popAt(pops, hit, first.hole, t)).toBe(-1);
  });
});

describe("the machine", () => {
  const view = (c: Cabinet) => c.view(0) as CabinetView;
  const plays = (c: Cabinet, seconds: number, score: number) => {
    expect(c.ask(0, PLAY, PRICE, RICH)).toBe(PRICE);
    const paid = [];
    for (let t = 0; t < seconds; t += 0.1) paid.push(...c.step(0.1));
    c.ask(0, SCORE + score / POINTS, 0, 0);
    paid.push(...c.step(0.1));
    return paid;
  };
  test("pays for the record once, and then only says who has it", () => {
    const c = new Cabinet("lanes", "bright", new Rng(1, 2, 3));
    c.sit(0);
    const { best } = view(c);
    expect(best).toBeGreaterThanOrEqual(650);
    expect(best).toBeLessThanOrEqual(1350);
    expect(plays(c, 60, best - 10)).toEqual([]);
    expect(view(c)).toMatchObject({ phase: "idle", score: best - 10, beaten: false, paid: 0 });
    expect(plays(c, 80, best + 100)).toEqual([{ seat: 0, much: RECORD, bet: PRICE }]);
    expect(view(c)).toMatchObject({ best: best + 100, beaten: true, paid: RECORD });
    expect(plays(c, 90, best + 200)).toEqual([]);
    expect(view(c)).toMatchObject({ best: best + 200, paid: 0 });
  });
  test("does not believe what cannot be true", () => {
    const road = new Cabinet("lanes", "bright", new Rng(1, 2, 3));
    road.sit(0);
    expect(plays(road, 5, 2000)).toEqual([]);
    // Far below any record.
    expect(view(road).score).toBeLessThan(400);
    const cop = new Cabinet("hammer", "bright", new Rng(1, 2, 3));
    cop.sit(0);
    // Half a minute is half a minute.
    expect(plays(cop, 8, GOAL)).toEqual([]);
    expect(plays(cop, PLAYS, 2500).length).toBeGreaterThan(0);
    expect(view(cop).score).toBeLessThan(900);
    // And without paying there is nothing to say.
    cop.ask(0, SCORE + 60, 0, 0);
    expect(cop.step(0.1)).toEqual([]);
  });
  test("lets something fall out for enough points, and nothing for less", () => {
    const c = new Cabinet("cans", "shady", new Rng(4, 2, 3));
    c.sit(0);
    expect(plays(c, PLAYS, GOAL - 10)).toEqual([]);
    expect(view(c).got).toBeNull();
    const [prize] = plays(c, PLAYS, GOAL);
    expect(prize).toMatchObject({ seat: 0, much: 0 });
    expect(prize?.prize).toBe(view(c).got);
    expect(c.ask(0, PLAY, PRICE, 1)).toBe(0);
  });
});
