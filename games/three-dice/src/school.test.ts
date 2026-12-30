/** Every lesson is a real round, and what it says is true. */
import { describe, expect, test } from "vitest";
import { MODES } from "./config";
import type { Action, State } from "./game";
import { AWAY, atLeast, BIG, chanceOn, guessPart, sumOf } from "./odds";
import {
  doesInLesson,
  goesOnInLesson,
  LESSONS,
  type Lesson,
  opensLesson,
  RULES,
  type Step,
  seesLesson,
} from "./school";
import type { Tap } from "./Table";

/** What a tap asks for, as the table does it. */
function actionOf(tap: Tap, { n, opened, eyes }: State, picked: number | null): Action {
  const step = opened.length;
  const [what = "", which = ""] = tap.split(" ");
  if (tap === "shake") return { type: "shake", n, leave: false };
  if (tap === "lift") return { type: "lift", n, step };
  if (tap === "ready") return { type: "pick", n, step, field: picked, ready: true };
  if (tap === "away") return { type: "pick", n, step, field: AWAY, ready: true };
  if (what === "say") {
    return { type: "say", n, many: Number(which), shows: eyes.indexOf(Math.max(...eyes)) };
  }
  if (tap === "believe" || tap === "doubt")
    return { type: "judge", n, believes: tap === "believe" };
  if (what === "smell") return { type: "smell", n, lie: which === "lie" };
  return { type: "call", n, step, up: tap === "wait" ? null : tap === "higher" };
}
/** Goes through a lesson as somebody who does what it says. Gives every step with how the table was. */
function walk(lesson: Lesson): { step: Step; state: State }[] {
  let state = opensLesson(lesson, 0);
  let picked: number | null = null;
  const seen: { step: Step; state: State }[] = [];
  for (const step of lesson.steps) {
    const [shakes, phase, open] = step.when;
    for (let k = 0; ; k++) {
      if (state.n === shakes && state.phase === phase && state.opened.length === open) break;
      if (k > 20 || state.deadline === null) {
        throw new Error(
          `"${step.words[0]}" waits for ${step.when}, and it is ${state.n} ${state.phase} ${state.opened.length}`,
        );
      }
      state = goesOnInLesson(state, lesson, k);
      // Nobody waits long for the others in a lesson.
      expect((state.deadline ?? 0) - k).toBeLessThan(6500);
    }
    seen.push({ step, state });
    if (step.goes === "next") continue;
    if (step.goes.startsWith("field")) picked = Number(step.goes.slice(6));
    // Looking under the dome is only something of this page.
    else if (!(phase === "look" && step.goes === "lift")) {
      const action = actionOf(step.goes, state, picked);
      if (step.goes === "ready") picked = null;
      state = doesInLesson(state, lesson, action, 0);
    }
  }
  return seen;
}

describe.each(MODES)("the lesson of %s", (mode) => {
  const lesson = LESSONS[mode];
  test("comes to its end by the rules of the game, step after step", () => {
    const seen = walk(lesson);
    expect(seen).toHaveLength(lesson.steps.length);
    expect(seen.at(-1)?.step.rules).toBe(true);
  });
  test("is short: a line and a sentence or two at a time", () => {
    for (const { words } of lesson.steps) {
      expect(words[0].length).toBeLessThan(48);
      expect(words[1].length).toBeLessThan(150);
    }
    expect(lesson.steps.length).toBeLessThan(20);
    expect(RULES[mode]).toHaveLength(3);
  });
  test("says why, whatever else they tap", () => {
    const others: Partial<Record<State["phase"], Tap[]>> = {
      bet: ["away"],
      judge: ["believe"],
      guess: ["higher", "lower", "wait"],
    };
    for (const step of lesson.steps) {
      if (step.goes === "next") continue;
      for (const tap of others[step.when[1]] ?? []) {
        if (tap === step.goes || step.also) continue;
        expect(step.not?.(tap), `${step.words[0]}: ${tap}`).toBeTruthy();
      }
    }
  });
  test("never shows what lies there to who may not see it", () => {
    for (const { state } of walk(lesson)) {
      const view = seesLesson(state);
      expect("eyes" in view).toBe(false);
      if (view.phase !== "look" || view.turn !== 0) {
        expect(view.mine === null || view.turn === 0).toBe(true);
      }
    }
  });
});

describe("the numbers in the words are true", () => {
  const text = (lesson: Lesson, k: number) => lesson.steps[k]?.words.join(" ") ?? "";
  const has = (lesson: Lesson, part: number) =>
    lesson.steps.some((_, k) => text(lesson, k).includes(`${Math.round(part * 100)} of 100`));
  test("open up", () => {
    expect(has(LESSONS.open, chanceOn(BIG, []).part)).toBe(true);
    expect(chanceOn(BIG, []).part).toBe(0.5);
    expect(chanceOn(BIG, [6]).part).toBeCloseTo(5 / 6);
    expect(chanceOn(BIG, [6, 1]).part).toBeCloseTo(1 / 2);
    const last = walk(LESSONS.open).at(-1)?.state;
    // You have 200, who was on Small nothing, and the other one on Big as much as you.
    expect(last?.gains).toEqual([200, 0, 200]);
  });
  test("liar", () => {
    expect(atLeast(10, [5])).toBeCloseTo(30 / 36);
    expect(atLeast(14, [4])).toBeCloseTo(6 / 36);
    expect(atLeast(15, [4])).toBeCloseTo(3 / 36);
    const seen = walk(LESSONS.liar);
    const claims = seen.map(({ state }) => state.said?.many).filter((n) => n !== undefined);
    expect([...new Set(claims)]).toEqual([10, 11, 14]);
    const last = seen.at(-1)?.state as State;
    expect(last.verdict).toEqual({ lie: true, loser: 2 });
    expect(last.hearts).toEqual([3, 3, 2]);
    expect(sumOf(last.eyes)).toBe(10);
  });
  test("streak", () => {
    expect(guessPart(false, 14, [])).toBeCloseTo(196 / 216);
    expect(guessPart(true, 11, [])).toBeCloseTo(guessPart(false, 10, []));
    expect(guessPart(true, 11, [6])).toBeCloseTo(30 / 36);
    const last = walk(LESSONS.streak).at(-1)?.state as State;
    expect(last.row).toEqual([14, 11, 13]);
    expect(last.runs[0]).toBe(5);
  });
});
