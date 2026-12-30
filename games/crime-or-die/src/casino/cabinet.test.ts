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
import { allOf, HOLES, PLAYS, popAt, popsOf } from "./popups";

const RICH = 1000;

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
    const c = new Cabinet("hammer", "bright", new Rng(1, 2, 3));
    c.sit(0);
    const { best } = view(c);
    expect(best).toBeGreaterThanOrEqual(280);
    expect(best).toBeLessThanOrEqual(400);
    const money = (paid: ReturnType<typeof plays>) => paid.reduce((sum, p) => sum + p.much, 0);
    expect(money(plays(c, PLAYS, best))).toBe(0);
    expect(view(c)).toMatchObject({ phase: "idle", score: best, beaten: false, paid: 0 });
    expect(money(plays(c, PLAYS, best + 10))).toBe(RECORD);
    expect(view(c)).toMatchObject({ best: best + 10, beaten: true, paid: RECORD });
    expect(money(plays(c, PLAYS, best + 20))).toBe(0);
    expect(view(c)).toMatchObject({ best: best + 20, paid: 0 });
  });
  test("does not believe what cannot be true", () => {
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
