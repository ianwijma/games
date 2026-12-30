/** The races that explain it: they can be run like that, and what the words say is true. */
import {
  chancesNow,
  type Deed,
  everybody,
  order,
  type Played,
  poseAt,
  replay,
  springsOf,
  strain,
} from "@games/race";
import { describe, expect, test } from "vitest";
import { MODES } from "./config";
import { CREW, type State, scriptOf } from "./game";
import {
  doesInLesson,
  endsLesson,
  factsOf,
  LESSONS,
  type Lesson,
  opensLesson,
  othersDo,
  RULES,
  runsLesson,
  type Step,
  seesLesson,
} from "./school";
import { crook } from "./words";

const raceOf = (state: State): Played => replay(scriptOf(state));
/** The chances as they are on the screen at this tick. */
const chancesAt = (state: State, tick: number) => {
  const race = raceOf(state);
  return chancesNow({ ...race, ticks: race.ticks.slice(0, tick + 1), first: null });
};
const whenIs = ({ steps }: Lesson, k: number): [step: Step, tick: number] => {
  const step = steps[k] as Step;
  return [step, step.when as number];
};
const says = (step: Step, state: State, tick = 0) =>
  step.says(factsOf(seesLesson(state), chancesAt(state, tick))).join(" ");

describe("every one of them", () => {
  test.each(MODES)("is short, and says something about everything: %s", (mode) => {
    const { steps, own } = LESSONS[mode];
    expect(steps.length).toBeLessThanOrEqual(8);
    expect(steps[steps.length - 1]).toMatchObject({ when: "home", rules: true });
    expect(RULES[mode]).toHaveLength(3);
    const state = opensLesson(LESSONS[mode]);
    for (const step of steps) {
      const [first, why] = step.says(factsOf(seesLesson(state), chancesAt(state, 0)));
      expect(first.length).toBeLessThan(42);
      expect(why.length).toBeLessThan(125);
      // Whatever they tap where one crook is asked for, there is an answer.
      const { goes } = step;
      if (!("who" in goes)) continue;
      for (const lane of everybody) {
        const answer = step.not?.(lane, factsOf(seesLesson(state), chancesAt(state, 0)));
        // The one that is asked for is taken, and your own does nothing when you should jump away from it.
        if (lane === goes.who || (goes.does === "jump" && lane === own)) continue;
        expect(answer).toHaveLength(2);
      }
    }
  });
});

describe("the first race", () => {
  const lesson = LESSONS.jump;
  const [front, atFront] = whenIs(lesson, 4);
  const [fallen, atDown] = whenIs(lesson, 5);
  const jump = lesson.steps[6] as Step;
  const to = (jump.goes as { who: number }).who;
  const start = opensLesson(lesson);
  const runs = runsLesson(start, lesson);

  test("yours is no favourite, so it brings more", () => {
    const chances = chancesAt(start, 0);
    expect(Math.max(...chances)).toBeGreaterThan((chances[lesson.own] as number) + 0.1);
    expect(says(lesson.steps[2] as Step, start)).toContain(
      `$${Math.round(100 / (chances[lesson.own] as number))}`,
    );
  });

  test("then it is in front, and worth a lot more than what you put in", () => {
    const poses = everybody.map((who) => poseAt(raceOf(runs), who, atFront));
    expect(order(poses)[0]).toBe(lesson.own);
    expect(poses[lesson.own]?.down).toBe(0);
    const { worth, pays } = factsOf(seesLesson(runs), chancesAt(runs, atFront));
    const [now, later] = [worth, pays].map((t) => Number(t.replace(/[$,]/g, "")));
    expect(now).toBeGreaterThan(300);
    expect(later).toBeGreaterThan(now as number);
    expect(says(front, runs, atFront)).toContain(worth);
  });

  test("then it falls, and the one to jump to is the best there is", () => {
    const race = raceOf(runs);
    expect(race.ticks[atDown]?.[lesson.own]?.down).toBeGreaterThan(0);
    expect(race.ticks[atDown - 2]?.[lesson.own]?.down).toBe(0);
    const chances = chancesAt(runs, atDown);
    expect(chances.indexOf(Math.max(...chances))).toBe(to);
    expect(chances[lesson.own]).toBeLessThan(0.2);
    expect(says(fallen, runs, atDown)).toContain("is down");
  });

  test("and jumping brings exactly what the words said, and without it there was nothing", () => {
    const facts = factsOf(seesLesson(runs), chancesAt(runs, atDown));
    const jumped = doesInLesson(runs, { type: "jump", round: 1, at: atDown, who: to }, atDown);
    const end = endsLesson(jumped);
    expect(end.phase).toBe("home");
    expect(end.places[0]).toBe(to);
    expect(`$${end.gains[0]}`).toBe(facts.brings(to));
    expect(end.gains[0]).toBeGreaterThan(100);
    expect(endsLesson(runs).gains[0]).toBe(0);
  });
});

describe("the race with the key", () => {
  const lesson = LESSONS.key;
  const { own } = lesson;
  const limit = springsOf(lesson.springs)[own]?.limit as number;
  /** Winds until it creaks, and again when it is nearly empty: so many turns in a tick, and so many ticks too late. */
  const plays = (turns: number, taps: number, slow: number) => {
    let state = runsLesson(opensLesson(lesson), lesson, turns);
    let [winds, waited] = [false, 0];
    for (let tick = 1; tick < 100; tick++) {
      const race = replay(scriptOf(state), tick);
      if (race.first) break;
      const spring = race.springs?.[own];
      if (!spring || race.ticks[tick]?.[own]?.down) continue;
      if (spring.turns < 3.6 && !winds) [winds, waited] = [true, 0];
      if (!winds || waited++ < slow) continue;
      state = doesInLesson(state, { type: "turn", round: 1, at: tick, turns: taps }, tick);
      if (strain({ turns: spring.turns + taps, limit: spring.limit }) > 0) winds = false;
    }
    return endsLesson(state);
  };

  test("whoever does what the words say gets money, also with slow hands", () => {
    for (const [taps, slow] of [
      [2, 0],
      [1, 0],
      [2, 4],
      [3, 1],
    ] as const) {
      const { gains, caught } = plays(limit - 3, taps, slow);
      expect(caught).not.toContain(own);
      expect(gains[0]).toBeGreaterThan(0);
    }
  });

  test("the spring runs down before the end, so there is something to wind", () => {
    const race = raceOf(runsLesson(opensLesson(lesson), lesson, limit - 3));
    const empty = race.ticks.findIndex(
      (_, k) =>
        (replay(scriptOf(runsLesson(opensLesson(lesson), lesson, limit - 3)), k).springs?.[own]
          ?.turns ?? 9) < 3.6,
    );
    expect(empty).toBeGreaterThan(10);
    expect(empty).toBeLessThan((race.first?.at ?? 0) - 6);
  });

  test("and who never winds again gets nothing, as it says", () => {
    const end = endsLesson(runsLesson(opensLesson(lesson), lesson, limit - 3));
    expect(end.gains[0]).toBe(0);
  });
});

describe("the race with the tricks", () => {
  const lesson = LESSONS.tricks;
  const { own } = lesson;
  const [ahead, atAhead] = whenIs(lesson, 2);
  const [down, atDown] = whenIs(lesson, 3);
  const rival = (ahead.goes as { who: number }).who;
  let state = runsLesson(opensLesson(lesson), lesson);

  test("somebody else is in front, and your banana stops them", () => {
    const poses = everybody.map((who) => poseAt(raceOf(state), who, atAhead));
    expect(order(poses)[0]).toBe(rival);
    const trick = { type: "trick", round: 1, at: atAhead + 1, who: rival } as const;
    state = doesInLesson(state, trick, atAhead);
    expect(state.tricks[0]).toBe(2);
    const { happened } = raceOf(state);
    const fell = happened.find((h) => h.who === rival && h.what === "falls");
    expect(fell).toMatchObject({ on: "banana" });
    expect(fell?.at).toBeLessThan(atDown);
  });

  test("the one who throws at you is who the words say, and it is not there any sooner", () => {
    const [deed] = lesson.theirs as [Deed];
    expect(othersDo(state, lesson, deed[0] - 2)).toBe(state);
    state = othersDo(state, lesson, deed[0] - 1);
    expect(state.deeds).toHaveLength(2);
    expect(othersDo(state, lesson, deed[0])).toBe(state);
    const thrower = CREW[state.chairs[deed[3]]?.guest ?? -1]?.name as string;
    expect(says(down, state, atDown)).toContain(`${thrower} threw one`);
    expect(raceOf(state).ticks[atDown]?.[own]?.down).toBeGreaterThan(0);
  });

  test("an extra turn brings yours home first, and without it that would not have been", () => {
    expect(endsLesson(state).gains[0]).toBe(0);
    const trick = { type: "trick", round: 1, at: atDown + 1, who: own } as const;
    const end = endsLesson(doesInLesson(state, trick, atDown));
    expect(end.places[0]).toBe(own);
    expect(end.gains[0]).toBeGreaterThan(100);
    expect(says(lesson.steps[4] as Step, end)).toContain(`$${end.gains[0]}`);
  });

  test("nobody else is told what you have, and you see theirs only at the end", () => {
    expect(seesLesson(state).tickets.map((t) => t !== null)).toEqual([true, false, false, false]);
    expect(seesLesson(endsLesson(state)).tickets.every((t) => t !== null)).toBe(true);
    expect(crook(own)).toBe("Auntie");
  });
});
