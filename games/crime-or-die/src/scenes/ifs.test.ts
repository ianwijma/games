/** What a scene asks "if it were so" leaves nothing behind, or the fingerprints after it would be of another game. */
import { describe, expect, test, vi } from "vitest";
import * as door from "./door";
import { holding, ifs, when } from "./ifs";
import { EMPTY, PLAIN, Stage } from "./kit";

vi.setConfig({ testTimeout: 60_000 });

class Tank {
  wild = false;
}
class Player {
  speed = 3;
  part = new Tank();
  /** Handed on to a part, as a player does. */
  get wild(): boolean {
    return this.part.wild;
  }
  set wild(on: boolean) {
    this.part.wild = on;
  }
  get fast(): boolean {
    return this.speed > 5;
  }
  race(): string {
    return "none";
  }
}
const stops = (word: string) => () => {
  throw new Error(word);
};

describe("something is so for as long as it takes to ask", () => {
  test("wherever it is kept, and then it is as it was", () => {
    const me = new Player();
    const all = () => [me.speed, me.part.wild, me.fast, me.race()];
    const so = { speed: 9, wild: true, race: () => "mine" };
    expect(holding(me, so, all)).toEqual([9, true, true, "mine"]);
    expect(all()).toEqual([3, false, false, "none"]);
    expect(Object.keys(me)).toEqual(["speed", "part"]);
  });
  test("but not an answer that the game works out", () => {
    const me = new Player();
    expect(() => holding(me, { speed: 9, fast: false }, () => 1)).toThrow(/fast is worked out/);
    // What was put on before that is off again.
    expect(me.speed).toBe(3);
  });
  test("nor what nobody can change", () => {
    const me = { speed: 3, fixed: Object.freeze({ low: 1 }) };
    expect(() => holding(me.fixed, { low: 2 }, () => 1)).toThrow("Nobody can change low");
    expect(holding(me, { fixed: { low: 2 } }, () => me.fixed.low)).toBe(2);
  });
  test("also when asking goes wrong, and what was not there is gone again", () => {
    const me: { speed: number; sunk?: number } = { speed: 3 };
    expect(() => holding(me, { speed: 9, sunk: 0.2 }, stops("no"))).toThrow("no");
    expect(me).toStrictEqual({ speed: 3 });
  });
  test("also when putting one of them back goes wrong", () => {
    const own = { speed: 3, slow: 1 };
    let isBroken = false;
    const me = {
      ...own,
      get odd() {
        return 1;
      },
      set odd(_: number) {
        if (isBroken) throw new Error("stuck");
      },
    };
    const breaks = () => {
      isBroken = true;
    };
    expect(() => holding(me, { speed: 9, odd: 2, slow: 7 }, breaks)).toThrow("stuck");
    expect([me.speed, me.slow]).toEqual([3, 1]);
  });
});

test("a scene stops at a question that leaves something behind, or that lets time pass", () => {
  const world = { ...PLAIN, ...EMPTY };
  const on = new Stage({ name: "a/b", players: 2, warm: true, world, play() {} }, door);
  const me = on.me(1);
  expect(when(on, me.hero, { down: 1 }, () => me.hero.down)).toBe(1);
  ifs(on, () => me.hero.down, [["on the ground", me.hero, { down: 2 }, 2]]);
  expect(() => when(on, me.hero, { down: 1 }, () => (me.score += 5))).toThrow(
    /leaves something behind: .*score was/,
  );
  expect(() => when(on, me.hero, {}, () => on.run(0.1))).toThrow(/leaves something behind/);
  // One in another one: the first looks for both.
  const twice = () =>
    when(on, me.hero, { z: 1 }, () => when(on, me.hero, { x: 1 }, () => me.hero.x));
  expect(twice()).toBe(1);
  expect(() => when(on, me.hero, {}, stops("no"))).toThrow("no");
  expect(when(on, me.hero, { down: 1 }, () => me.hero.down)).toBe(1);
});
