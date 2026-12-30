/** The lessons play by the real rules, and every word in them is true. */
import { describe, expect, test } from "vitest";
import { BETS, LADDER, LIGHTS, STEPS } from "./cloth";
import { MODES, type Mode } from "./config";
import { type Action, CREW, type State, total } from "./game";
import {
  BOARD_TURNS,
  BOXES,
  boxField,
  FIRST,
  fillsWith,
  growsBy,
  isBox,
  isOpen,
  ONCE,
  SEVEN,
  waysOf,
} from "./odds";
import {
  doesInLesson,
  goesOnInLesson,
  LESSONS,
  opensLesson,
  RULES,
  type Step,
  seesLesson,
  YOU,
} from "./school";
import type { Tap } from "./Table";
import { pairsOf } from "./Ways";

const THROWN = { from: [0, 6, 12], aside: 0.1, speed: 240, seed: 7 } as const;
/** What the page asks for when somebody taps this. */
function actionOf(tap: Tap, { thrown: n, round, bets }: State): Action | null {
  if (tap === "throw") {
    return { type: "throw", n: n + 1, thrown: structuredClone(THROWN) as never, takes: 900 };
  }
  if (tap === "ready") return { type: "bets", round, bets: bets[0] ?? [], ready: true };
  if (tap === "jump" || tap === "stay") return { type: "choose", n, choice: tap };
  if (tap === "lock" || tap === "on") return { type: "turn", n, choice: tap };
  if (tap === "shout") return { type: "shout", shout: "cheer" };
  const field = Number(tap.split(" ")[1]);
  return { type: "bets", round, bets: [...(bets[0] ?? []), [field, 10]], ready: false };
}
/** Plays a lesson as it is meant, and says what there was at every step. */
function plays(mode: Mode): { step: Step; at: State }[] {
  const lesson = LESSONS[mode];
  let now = 1000;
  let state = opensLesson(lesson, now);
  return lesson.steps.map((step) => {
    const [throws, phase] = step.when;
    // Nothing to read yet: the time goes on.
    for (let k = 0; state.thrown !== throws || state.phase !== phase; k++) {
      expect(k, `${step.words[0]} never comes`).toBeLessThan(6);
      now = state.deadline as number;
      expect(now).not.toBeNull();
      state = goesOnInLesson(state, lesson, now);
    }
    const at = state;
    if (step.goes !== "next") {
      const action = actionOf(step.goes, state);
      state = doesInLesson(state, lesson, action as Action, now);
    }
    return { step, at };
  });
}
const sayAll = (mode: Mode) =>
  LESSONS[mode].steps.map((s) => s.words.join(" ")).join(" ") +
  RULES[mode].map((r) => r.join(" ")).join(" ");

test.each(MODES)("%s: every step comes, in its own moment, and points at something", (mode) => {
  const all = plays(mode);
  expect(all.length).toBeLessThanOrEqual(10);
  for (const { step } of all) {
    const [says, why] = step.words;
    // Short enough to read in one look.
    expect(says.length, says).toBeLessThan(36);
    expect(why.length, why).toBeLessThan(118);
    for (const name of [...step.at, ...(step.lit ?? [])]) {
      const [what, text] = name.split(" ");
      const n = Number(text);
      const boxes: readonly number[] = BOXES;
      if (what === "field") expect(BETS[n]).toBeDefined();
      if (what === "box") expect(LIGHTS[boxes.indexOf(n)]).toBeDefined();
      if (what === "ladder") {
        expect(LADDER[STEPS.findIndex((pair) => pair.includes(n))]).toBeDefined();
      }
    }
  }
  const { step } = all.at(-1) as { step: Step };
  expect(step.rules).toBe(true);
  // Nobody may think that the dice always do this.
  expect(step.words[1]).toContain("In the game nobody can know");
});

test.each(MODES)("%s: the dice are yours, and only three throws are needed", (mode) => {
  const lesson = LESSONS[mode];
  const state = opensLesson(lesson, 0);
  expect(state.chairs[0]).toEqual({ player: YOU, guest: null });
  expect(state).toMatchObject({ phase: "throw", thrower: 0, thrown: 0, deadline: null });
  expect(lesson.dice).toHaveLength(3);
  for (const pair of lesson.dice) for (const eyes of pair) expect(pair && eyes).toBeGreaterThan(0);
});

test("what you do that is not allowed changes nothing", () => {
  const state = opensLesson(LESSONS.number, 0);
  const before = structuredClone(state);
  const late: Action = { type: "bets", round: 1, bets: [], ready: true };
  expect(() => doesInLesson(state, LESSONS.number, late, 0)).toThrow();
  expect(state).toEqual(before);
});

describe("number", () => {
  const at = (n: number) => plays("number")[n]?.at as State;

  test("the chips, and who is on what, are as the words say", () => {
    // After Ready everybody sees them.
    const { bets, chairs } = at(5);
    expect(bets[0]).toEqual([
      [FIRST, 10],
      [boxField(8), 10],
    ]);
    expect(chairs.slice(1).map((c) => CREW[c.guest ?? -1]?.name)).toEqual(["Odette", "Gus"]);
    expect(bets[1]?.map(([field]) => field)).toEqual([FIRST]);
    expect(bets[2]?.map(([field]) => field)).toEqual([SEVEN]);
    // And before it nobody does.
    expect(seesLesson(at(4)).bets.slice(1)).toEqual([[], []]);
  });

  test("pays what the words say", () => {
    const words = (n: number) => LESSONS.number.steps[n]?.words.join(" ") ?? "";
    expect(at(6).gains[0]).toBe(12);
    expect(words(6)).toContain("your box pays $12");
    expect(at(6).bets[0]).toHaveLength(2);
    expect(at(8).gains[0]).toBe(32);
    expect(words(8)).toContain("You get $32: both your chips, and $12 more");
    expect(words(2)).toContain("$10 wins $12");
    // What is not on the cloth is gone, as the game says it.
    expect(total(at(5).bets[0] ?? [])).toBe(20);
    expect(at(8).money[0]).toBe(12 + 32);
  });

  test("shows every way to throw a 7 and a 6", () => {
    for (const sum of [6, 7, 8, 9]) {
      expect(pairsOf(sum)).toHaveLength(waysOf(sum));
      for (const [a, b] of pairsOf(sum)) expect(a + b).toBe(sum);
    }
  });

  test("every other field has its own answer", () => {
    const [, , first, box, ready] = LESSONS.number.steps as Step[];
    for (let field = 0; field < BETS.length; field++) {
      const tap: Tap = `field ${field}`;
      if (!isOpen(field, 6)) continue;
      if (field !== FIRST) expect(first?.not?.(tap)).not.toBeNull();
      expect(box?.not?.(tap)).not.toBeNull();
      expect(ready?.not?.(tap)).not.toBeNull();
    }
    expect(first?.not?.(`field ${SEVEN}`)?.[1]).toContain("$12 wins $10");
    expect(first?.not?.(`field ${ONCE}`)?.[1]).toContain("44 of 100");
  });
});

describe("jump off", () => {
  test("the money and the friends are as the words say", () => {
    const all = plays("jump");
    expect(all[1]?.at.pots).toEqual([120, 120, 120]);
    // Odette and Bram stay on, and then only Bram does.
    expect(all[3]?.at.on).toEqual([true, true, true]);
    expect(all[4]?.at.pots[0]).toBeCloseTo(180);
    expect(all[5]?.at.on).toEqual([false, false, true]);
    expect(all[5]?.at.money).toEqual([180, 180, 0]);
    expect(all[6]?.at.losses).toEqual([0, 0, 180]);
    expect(sayAll("jump")).toContain("Bram loses $180");
  });

  test("staying and jumping are worth the same, and rare numbers bring the most", () => {
    const sums = [2, 3, 4, 5, 6, 8, 9, 10, 11, 12];
    const worth = sums.reduce((all, n) => all + (waysOf(n) / 36) * growsBy(n), 0);
    expect(worth).toBeCloseTo(1, 10);
    for (const a of sums) {
      for (const b of sums) {
        if (waysOf(a) < waysOf(b)) expect(growsBy(a)).toBeGreaterThan(growsBy(b));
      }
    }
  });
});

describe("fill up", () => {
  test("the chances are worked out, and what you have to tap is the best", () => {
    // As exactly as it was worked out before the game was made: 39.9 of 100 whole boards.
    expect(fillsWith([], [], BOARD_TURNS - 1).on).toBeCloseTo(0.3994, 4);
    const left = BOARD_TURNS - 2;
    const [one, two] = [fillsWith([4, 6, 10], [8], left), fillsWith([4, 6, 10], [8, 5], left)];
    expect(one.on).toBeGreaterThan(one.lock + 0.05);
    expect(two.lock).toBeGreaterThan(two.on + 0.05);
    const words = sayAll("board");
    expect(words).toContain("Once more fills 64 of 100 boards like this, and locking now 54");
    expect(words).toContain("Locking fills 78 of 100 boards, once more 67");
    expect(words).toContain(`The others have ${left} turns for that 9`);
  });

  test("playing it a hundred thousand times comes to the same", () => {
    let seed = 7;
    const random = () => {
      seed = (seed * 48271) % 2147483647;
      return seed / 2147483647;
    };
    const die = () => 1 + Math.floor(random() * 6);
    const board = (kept: number[], lit: number[], left: number): boolean => {
      for (let [safe, fresh, turns] = [kept, lit, left]; ; ) {
        if (safe.length + fresh.length === 6) return true;
        const { on, lock } = fillsWith(safe, fresh, turns);
        if (fresh.length > 0 && lock > on) {
          [safe, fresh, turns] = [[...safe, ...fresh], [], turns - 1];
          continue;
        }
        const sum = die() + die();
        const has = [...safe, ...fresh].includes(sum);
        if (sum === 7) {
          if (turns === 0) return false;
          [fresh, turns] = [[], turns - 1];
        } else if (isBox(sum) && !has) fresh = [...fresh, sum];
      }
    };
    let full = 0;
    for (let k = 0; k < 100_000; k++) if (board([], [], BOARD_TURNS - 1)) full++;
    expect(full / 100_000).toBeCloseTo(0.3994, 2);
  });

  test("the rules to take along are nearly always right, and never cost much", () => {
    let [right, all, worst] = [0, 0, 0];
    // Every board that there can be: each box is locked, lit or dark.
    for (let code = 0; code < 3 ** BOXES.length; code++) {
      const is = BOXES.map((_, k) => Math.floor(code / 3 ** k) % 3);
      const [kept, lit, dark] = [0, 1, 2].map((what) => BOXES.filter((_, k) => is[k] === what));
      if (!kept || !lit?.length || !dark?.length) continue;
      for (let left = 0; left < BOARD_TURNS; left++) {
        const { on, lock } = fillsWith(kept, lit, left);
        // Who locks in the last turn has lost for sure.
        if (left === 0) expect(lock).toBe(0);
        const says = dark.length === 1 && left >= 2 ? lock : on;
        all++;
        if (says >= Math.max(on, lock)) right++;
        worst = Math.max(worst, Math.max(on, lock) - says);
      }
    }
    expect(right / all).toBeGreaterThan(0.85);
    expect(worst).toBeLessThan(0.12);
  });

  test("it ends with a full board, and everybody's boxes count", () => {
    const all = plays("board");
    expect(all[0]?.at).toMatchObject({ kept: [4, 6, 10], turns: 1 });
    expect(all[2]?.at.lit).toEqual([8]);
    expect(all[4]?.at.lit).toEqual([8, 5]);
    // Now it is Odette who throws, and only the 9 is dark.
    expect(all[5]?.at.thrower).toBe(1);
    expect(all[5]?.at.kept).toEqual([4, 5, 6, 8, 10]);
    expect(all[6]?.at).toMatchObject({ kept: [...BOXES], full: 1, money: [2, 1, 3] });
  });
});
