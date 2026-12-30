/**
 * A lesson of about a minute for every way to play. Each of them is a real round with the real rules, at the real table: only
 * the numbers on the dice and what the computer players do are chosen, so that what the words are about really happens. The
 * last words say so. Time stands still as long as there is something to read. Every number in the words is worked out, and
 * the tests check what they claim. Pure.
 */
import { createRandom } from "@games/game";
import { DEFAULTS, type Mode } from "./config";
import { type Action, type Choice, CREW, game, type State, type View } from "./game";
import {
  BOARD_TURNS,
  boxField,
  FIRST,
  fillsWith,
  growsBy,
  ONCE,
  paysOf,
  SEVEN,
  smallest,
  unitOf,
} from "./odds";
import type { Tap } from "./Table";
import { aOf, chanceOf, dollars } from "./words";

/** You, on the page of a lesson. Your seat is the first one. */
export const YOU = "you";
/** What there is to see, and why that matters. */
export type Words = readonly [says: string, why: string];
export interface Step {
  /** When it is said: after so many throws, in this phase, as soon as the dice lie still. */
  when: readonly [throws: number, phase: State["phase"]];
  /**
   * What the words are about: `dice`, `number` (the big one), `field 0`, `ladder 4`, `box 8`, `mine` (your chip) or the name
   * of a button. Nothing: no place at all.
   */
  at: readonly string[];
  /** What stays light too. */
  lit?: readonly string[];
  words: Words;
  goes: "next" | Tap;
  /** Why something else that they tap is not it now. */
  not?(tap: Tap): Words | null;
  /** A picture of all the ways to throw the number and the 7. */
  ways?: boolean;
  /** All that they learned, to take along. */
  rules?: boolean;
}
export interface Lesson {
  mode: Mode;
  /** The computer players at the table, by their place in `CREW`. They sit behind you, in this order. */
  crew: readonly number[];
  /** What the dice show, throw after throw. */
  dice: readonly (readonly [number, number])[];
  /** jump: what the others choose, after every throw. */
  others?: readonly (readonly Choice[])[];
  /** How far the round is when you come in. */
  begins?: Partial<State>;
  steps: readonly Step[];
}
const nameOf = (guest: number) => CREW[guest]?.name ?? "Somebody";
const [ODETTE, GUS, BRAM] = [0, 1, 4] as const;
/** Every lesson takes three throws, and ends like this. */
const END: Step = {
  ...{ when: [3, "told"], at: [], goes: "next", rules: true },
  words: [
    "Now you can play",
    "Here the dice fell as the lesson needs. In the game nobody can know.",
  ],
};

// ---- the number, or the 7

const [POINT, BOX] = [6, 8] as const;
const EACH = DEFAULTS.each;
const CHIP = smallest(EACH);
const wins = (field: number) => {
  const unit = unitOf(field, POINT, CHIP);
  return `${dollars(unit)} wins ${dollars(unit * paysOf(field, POINT))}`;
};
const often = (field: number) => Math.round(chanceOf(field, POINT));
/** What a chip on this field wins, without that chip. */
const winOf = (field: number) => CHIP * paysOf(field, POINT);
const BACK = winOf(FIRST) + CHIP * 2;

const number: Lesson = {
  mode: "number",
  crew: [ODETTE, GUS],
  dice: [
    [2, 4],
    [5, 3],
    [1, 5],
  ],
  steps: [
    {
      ...{ when: [0, "throw"], at: ["dice"], goes: "throw" },
      words: ["Hold the dice, shake them", "And swipe up. This first throw makes the number."],
    },
    {
      ...{ when: [1, "bet"], at: [`field ${boxField(POINT)}`], goes: "next", ways: true },
      words: [`The number is ${POINT}`, `What comes first now: ${aOf(POINT)}, or a 7?`],
    },
    {
      ...{ when: [1, "bet"], at: [`field ${FIRST}`], goes: `field ${FIRST}` },
      words: [
        `Tap here: the ${POINT} first`,
        `It comes first a bit less often than the 7, so it pays a bit more: ${wins(FIRST)}.`,
      ],
      not: (tap) => {
        if (tap === `field ${SEVEN}`) {
          return [
            "The 7 first?",
            `Comes first more often, so it pays less: ${wins(SEVEN)}. Just as good! But here we take the ${POINT}.`,
          ];
        }
        if (tap === `field ${ONCE}`) {
          return [
            "This throw?",
            `Is only about the very next throw, and wins ${often(ONCE)} of 100 times. Here we take the ${POINT}.`,
          ];
        }
        return tap.startsWith("field") ? ["A box?", `Comes next. First the ${POINT}.`] : null;
      },
    },
    {
      ...{ when: [1, "bet"], at: [`field ${boxField(BOX)}`], goes: `field ${boxField(BOX)}` },
      words: [`Now tap the ${BOX}`, "A box pays every time that its number comes, until the end."],
      not: (tap) =>
        tap.startsWith("field")
          ? ["That one too?", `In the game you can. Now tap the ${BOX}.`]
          : null,
    },
    {
      ...{ when: [1, "bet"], at: ["ready"], goes: "ready" },
      words: [
        "Tap Ready",
        `In the game, bet all ${dollars(EACH)}: what you do not bet is gone. Nobody sees your chips yet.`,
      ],
      not: (tap) =>
        tap.startsWith("field") ? ["More chips?", "In the game, yes. Now tap Ready."] : null,
    },
    {
      ...{ when: [1, "throw"], at: ["dice"], lit: [`field ${FIRST}`, `field ${SEVEN}`] },
      goes: "throw",
      words: [
        "Throw for everybody",
        `${nameOf(ODETTE)} is on the ${POINT} too. ${nameOf(GUS)} is on the 7, and hopes against you.`,
      ],
    },
    {
      ...{ when: [2, "told"], at: ["number"], goes: "next" },
      words: [
        `${BOX === 8 ? "An" : "A"} ${BOX}: your box pays ${dollars(winOf(boxField(BOX)))}`,
        `The chip stays there for the next ${BOX}. No ${POINT} and no 7 yet, so it goes on.`,
      ],
    },
    {
      ...{ when: [2, "throw"], at: ["dice"], goes: "throw" },
      words: ["Throw again", `The question is still the same: ${POINT} or 7?`],
    },
    {
      ...{ when: [3, "told"], at: ["number"], goes: "next" },
      words: [
        `The ${POINT} came first!`,
        `You get ${dollars(BACK)}: both your chips, and ${dollars(winOf(FIRST))} more. A 7 would have taken them all.`,
      ],
    },
    END,
  ],
};

// ---- jump off

const [FEW, MANY] = [4, 11] as const;
const [FIRST_POT, POT] = [EACH * growsBy(FEW), EACH * growsBy(FEW) * growsBy(MANY)];
const more = (sum: number) => `${Math.round((growsBy(sum) - 1) * 100)}%`;

const jump: Lesson = {
  mode: "jump",
  crew: [ODETTE, BRAM],
  dice: [
    [1, 3],
    [5, 6],
    [3, 4],
  ],
  others: [
    ["stay", "stay"],
    ["jump", "stay"],
  ],
  steps: [
    {
      ...{ when: [0, "throw"], at: ["dice"], lit: ["mine"], goes: "throw" },
      words: [
        "Swipe the dice up",
        `You all begin with ${dollars(EACH)}. Every throw makes it more. Only a 7 takes it all.`,
      ],
    },
    {
      ...{ when: [1, "choose"], at: [`ladder ${FEW}`], lit: ["mine"], goes: "next" },
      words: [
        `A ${FEW}: ${more(FEW)} more`,
        `You have ${dollars(FIRST_POT)} now. The numbers that come rarely bring the most.`,
      ],
    },
    {
      ...{ when: [1, "choose"], at: ["stay"], goes: "stay" },
      words: [
        "Stay on, or jump off?",
        "5 of 6 times the next throw makes it more. So this time: tap Stay on.",
      ],
      not: (tap) =>
        tap === "jump"
          ? [
              "Good thinking!",
              `Then ${dollars(FIRST_POT)} is yours, whatever comes. But stay this once.`,
            ]
          : null,
    },
    {
      ...{ when: [1, "throw"], at: ["dice"], goes: "throw" },
      words: ["Throw again", `${nameOf(ODETTE)} and ${nameOf(BRAM)} stay on too.`],
    },
    {
      ...{ when: [2, "choose"], at: ["jump"], lit: ["mine"], goes: "jump" },
      words: [
        `${dollars(POT)}! Tap Jump off`,
        "1 of 6 times the next throw takes all of it.",
      ],
      not: (tap) =>
        tap === "stay"
          ? [
              "Brave!",
              `That is just as good: 5 of 6 times more, 1 of 6 times ${dollars(POT)} gone. But jump this once.`,
            ]
          : null,
    },
    {
      ...{ when: [2, "throw"], at: ["dice"], goes: "throw" },
      words: [
        `${dollars(POT)} is yours`,
        `${nameOf(ODETTE)} jumped too. ${nameOf(BRAM)} is still on. Throw for him!`,
      ],
    },
    {
      ...{ when: [3, "told"], at: ["number"], goes: "next" },
      words: [
        `A 7: ${nameOf(BRAM)} loses ${dollars(POT)}`,
        "You were off in time. After a 7 the dice go to the next one, and you all begin again.",
      ],
    },
    END,
  ],
};

// ---- fill up

const KEPT = [4, 6, 10] as const;
const [ONE, TWO, LAST] = [8, 5, 9] as const;
/** Turns that are over when you come in: Bram had the first one. */
const DONE = 1;
const LEFT = BOARD_TURNS - 1 - DONE;
const ofHundred = (much: number) => Math.round(much * 100);
const [early, late] = [fillsWith(KEPT, [ONE], LEFT), fillsWith(KEPT, [ONE, TWO], LEFT)];

const board: Lesson = {
  mode: "board",
  crew: [ODETTE, BRAM],
  dice: [
    [3, 5],
    [1, 4],
    [4, 5],
  ],
  begins: { kept: [...KEPT], turns: DONE, passed: DONE, money: [0, 0, KEPT.length] },
  steps: [
    {
      ...{ when: [0, "throw"], at: [`box ${ONE}`], lit: [`box ${TWO}`, `box ${LAST}`, "dice"] },
      goes: "throw",
      words: [
        "Light all six boxes, together",
        `${nameOf(BRAM)} locked three. Swipe the dice up for a ${TWO}, ${aOf(ONE)} or a ${LAST}.`,
      ],
    },
    {
      ...{ when: [1, "choose"], at: [`box ${ONE}`], goes: "next" },
      words: [`The ${ONE} is lit, but not safe`, "A 7 puts it out. What is locked stays."],
    },
    {
      ...{ when: [1, "choose"], at: ["on"], lit: [`box ${ONE}`], goes: "on" },
      words: [
        "Tap Once more",
        `Two boxes are still dark. Once more fills ${ofHundred(early.on)} of 100 boards like this, and locking now ${ofHundred(early.lock)}.`,
      ],
      not: (tap) =>
        tap === "lock"
          ? [
              "Safe, but slow",
              `Then the others still need two boxes. That fills ${ofHundred(early.lock)} of 100 boards, and once more ${ofHundred(early.on)}.`,
            ]
          : null,
    },
    {
      ...{ when: [1, "throw"], at: ["dice"], goes: "throw" },
      words: ["Throw again", `A ${TWO} or a ${LAST}. But please no 7!`],
    },
    {
      ...{ when: [2, "choose"], at: ["lock"], lit: [`box ${ONE}`, `box ${TWO}`], goes: "lock" },
      words: [
        "One is dark: tap Lock it",
        `The others have ${LEFT} turns for that ${LAST}. Locking fills ${ofHundred(late.lock)} of 100 boards, once more ${ofHundred(late.on)}.`,
      ],
      not: (tap) =>
        tap === "on"
          ? [
              "One more?",
              `A 7 puts out both. Then it is ${ofHundred(late.on)} of 100, not ${ofHundred(late.lock)}.`,
            ]
          : null,
    },
    {
      ...{ when: [2, "throw"], at: ["shout"], lit: [`box ${LAST}`], goes: "shout" },
      words: [
        `${nameOf(ODETTE)} has the dice now`,
        `Only the ${LAST} is dark. You cannot throw, but you can shout!`,
      ],
    },
    {
      ...{ when: [3, "told"], at: ["number"], goes: "next" },
      words: ["The board is full!", "You all win. And the two boxes that you lit count for you."],
    },
    END,
  ],
};

export const LESSONS: Readonly<Record<Mode, Lesson>> = { number, jump, board };

/** All that they learned, to take along. */
export const RULES: Readonly<
  Record<Mode, readonly (readonly [when: string, what: string, why: string])[]>
> = {
  number: [
    ["Every bet", "Is just as good", "often and little, or rarely and a lot"],
    ["A box", "Pays every time", "until the number or a 7 comes"],
    [`All ${dollars(EACH)}`, "Bet it", "what you do not bet is gone"],
  ],
  jump: [
    ["A throw", "5 of 6 times more", "1 of 6 times it is all gone"],
    ["2 and 12", "Bring the most", "and come the least"],
    ["Stay or jump", "Both just as good", "it is about who dares"],
  ],
  board: [
    ["Mostly", "Once more", "a 7 comes only 1 of 6 times"],
    ["One is dark", "Lock the others", "if two more turns come"],
    ["The last turn", "Never lock", "nobody comes after you"],
  ],
};

// ---- the round itself

const context = (now: number) => ({ now, random: createRandom(1) });
/** The numbers of this throw, and what the others choose after it. Nothing else is changed. */
function stage(state: State, { dice, others }: Lesson): State {
  const { phase, roll } = state;
  if (phase === "roll" && roll) {
    const [a, b] = dice[roll.n - 1] ?? roll.eyes;
    roll.eyes = [a, b];
  }
  if (phase === "choose" && others) {
    for (const [k, choice] of (others[state.thrown - 1] ?? []).entries()) {
      if (state.on[k + 1]) state.choices[k + 1] = choice;
    }
  }
  return state;
}
/** You come in: the dice are yours. */
export function opensLesson(lesson: Lesson, now: number): State {
  const { mode, crew, begins } = lesson;
  const config = { ...DEFAULTS, mode, end: "never", fill: 0 } as const;
  // They sit down as friends, and become who the story needs.
  const players = [YOU, ...crew.map(nameOf)];
  const state = game.setup({ ...context(now), players, config });
  state.chairs = [{ player: YOU, guest: null }, ...crew.map((guest) => ({ player: null, guest }))];
  // Nobody waits for you here.
  state.deadline = null;
  return Object.assign(state, structuredClone(begins ?? {}));
}
/** You do something, by the rules of the game. It throws when that is not allowed. */
export function doesInLesson(before: State, lesson: Lesson, action: Action, now: number): State {
  const state = structuredClone(before);
  game.apply(state, action, { ...context(now), actor: YOU });
  return stage(state, lesson);
}
/** The time of this phase is over. */
export function goesOnInLesson(before: State, lesson: Lesson, now: number): State {
  const state = structuredClone(before);
  game.onDeadline?.(state, context(now));
  return stage(state, lesson);
}
export const seesLesson = (state: State): View => game.view(state, YOU);
