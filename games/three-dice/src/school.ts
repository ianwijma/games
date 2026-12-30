/**
 * A lesson of about a minute for every way to play. Each of them is a real round with the real rules, at the real table:
 * only the dice and what the computer players do are chosen, so that what the words are about really happens. The last
 * words say so. Time stands still as long as there is something to read. Every number in the words is worked out, and the
 * tests check what they claim. Pure.
 */
import { createRandom } from "@games/game";
import { DEFAULTS, type Mode } from "./config";
import { type Action, CREW, game, type State, type View } from "./game";
import { atLeast, BIG, becomes, chanceOn, guessPart, POINTS, SMALL, sumOf } from "./odds";
import type { Tap } from "./Table";
import { dollars, of100 } from "./words";

/** You, on the page of a lesson. Your seat is the first one. */
export const YOU = "you";
/** What there is to see, and why that matters. */
export type Words = readonly [says: string, why: string];
export interface Step {
  /** When it is said: after so many shakes, in this phase, with so many open. `looked`: you have them all before you. */
  when: readonly [shakes: number, phase: State["phase"], open: number];
  looked?: boolean;
  /** What the words are about: `dome`, `out` (the die beside it), `number`, `field 0` or a button. Nothing: no place. */
  at: readonly string[];
  /** What stays light too. */
  lit?: readonly string[];
  words: Words;
  goes: "next" | Tap;
  /** These are as good, and go on too. */
  also?: readonly Tap[];
  /** Why something else that they tap is not it now. */
  not?(tap: Tap): Words | null;
  /** All that they learned, to take along. */
  rules?: boolean;
}
export interface Lesson {
  mode: Mode;
  /** The computer players at the table, by their place in `CREW`. They sit behind you, in this order. */
  crew: readonly number[];
  /** What lies there, shake after shake, in the order in which it comes to light. */
  dice: readonly (readonly [number, number, number])[];
  /** open: where the others put their money. */
  picks?: readonly number[];
  /** liar: what the others say and show, by the shake, and whether they believe what is said about it. */
  says?: Readonly<Record<number, { many: number; shows: number }>>;
  believes?: Readonly<Record<number, boolean>>;
  steps: readonly Step[];
}
const nameOf = (guest: number) => CREW[guest]?.name ?? "Somebody";
const [ADA, BORIS] = [0, 1] as const;
const end = (when: Step["when"]): Step => ({
  ...{ when, at: [], goes: "next", rules: true },
  words: [
    "Now you can play",
    "Here the dice fell as the lesson needs. In the game nobody can know.",
  ],
});

// ---- open up

const EACH = DEFAULTS.each;
const [ONE, TWO, THREE] = [6, 1, 5] as const;
/** What $100 on Big is worth now. */
const worth = (...open: number[]) => EACH * chanceOn(BIG, open).worth;
const TOGETHER = ONE + TWO + THREE;

const open: Lesson = {
  mode: "open",
  crew: [ADA, BORIS],
  dice: [[ONE, TWO, THREE]],
  picks: [SMALL, BIG],
  steps: [
    {
      ...{ when: [0, "shake", 0], at: ["dome"], goes: "shake" },
      words: ["Hold the dome and shake it", "Then let go. Or tap Shake, and it goes by itself."],
    },
    {
      ...{ when: [1, "bet", 0], at: [`field ${BIG}`], lit: ["dome"], goes: `field ${BIG}` },
      words: [
        "They lie there, and nobody knows",
        `Tap Big: 11 or more together. That comes ${of100(chanceOn(BIG, []).part)} times, and makes ${dollars(EACH)} into ${dollars(becomes(BIG, [], EACH))}.`,
      ],
      not: (tap) => {
        if (tap === `field ${SMALL}`) return ["Small?", "Just as good! But here we take Big."];
        if (tap === "away")
          return ["Only look?", `Then you keep your ${dollars(EACH)}. But play this once.`];
        return tap.startsWith("field")
          ? ["That comes less often", "So it pays more. Just as good! But here we take Big."]
          : null;
      },
    },
    {
      ...{ when: [1, "bet", 0], at: ["ready"], lit: [`field ${BIG}`], goes: "ready" },
      words: ["Tap Ready", `${nameOf(ADA)} and ${nameOf(BORIS)} choose at the same moment.`],
      not: (tap) =>
        tap === "away" || tap.startsWith("field") ? ["Stay on Big", "Only this once."] : null,
    },
    {
      ...{ when: [1, "open", 0], at: ["dome"], goes: "lift" },
      words: ["Now drag the dome up", "As slowly as you like. The first die comes to light."],
    },
    {
      ...{ when: [1, "bet", 1], at: [`field ${BIG}`], lit: ["dome"], goes: "next" },
      words: [
        `A ${ONE}! Big comes ${of100(chanceOn(BIG, [ONE]).part)} times now`,
        `So your ${dollars(EACH)} is worth ${dollars(worth(ONE))}. What cannot come any more went dark.`,
      ],
    },
    {
      ...{ when: [1, "bet", 1], at: ["ready"], lit: ["away"], goes: "ready" },
      words: [
        "Leave it, move it, or put it away",
        "You can move all of it to any field. It is worth the same everywhere. Now tap Leave it there.",
      ],
      not: (tap) => {
        if (tap === "away")
          return [
            "Safe!",
            `Then ${dollars(worth(ONE))} is yours. Just as good, but leave it this once.`,
          ];
        return tap.startsWith("field")
          ? ["A good moment for it", "In the game you can. Now leave it on Big."]
          : null;
      },
    },
    {
      ...{ when: [1, "open", 1], at: ["dome"], goes: "lift" },
      words: ["Open the next one", "Please something high..."],
    },
    {
      ...{ when: [1, "bet", 2], at: ["ready"], lit: ["away", "dome"], goes: "ready" },
      words: [
        `Only a ${TWO}. Now it is ${of100(chanceOn(BIG, [ONE, TWO]).part)}`,
        `Put ${dollars(worth(ONE, TWO))} away, or leave it for ${dollars(becomes(BIG, [], EACH))} or nothing? Leave it!`,
      ],
      not: (tap) =>
        tap === "away" || tap.startsWith("field")
          ? ["That is just as good", "But we want to see the last one. Leave it there."]
          : null,
    },
    {
      ...{ when: [1, "open", 2], at: ["dome"], goes: "lift" },
      words: ["The last one. Slowly!", `It has to be a ${11 - ONE - TWO} or more.`],
    },
    {
      ...{ when: [1, "told", 3], at: ["number"], goes: "next" },
      words: [
        `Together ${TOGETHER}: Big!`,
        `You get ${dollars(becomes(BIG, [], EACH))}. ${nameOf(ADA)} was on Small, and has nothing.`,
      ],
    },
    end([1, "told", 3]),
  ],
};

// ---- liar

const MINE = [5, 1, 2] as const;
const LIE = 10;
const HERS = [6, 3, 2] as const;
const HIS = [4, 5, 1] as const;
const CLAIM = 14;
const rest = (claim: number, shown: number) => claim - shown;

const liar: Lesson = {
  mode: "liar",
  crew: [ADA, BORIS],
  dice: [MINE, HERS, HIS],
  says: { 2: { many: sumOf(HERS), shows: 0 }, 3: { many: CLAIM, shows: 0 } },
  believes: { 1: true, 2: true },
  steps: [
    {
      ...{ when: [0, "shake", 0], at: ["dome"], goes: "shake" },
      words: ["Shake the dome", "After that only you may look."],
    },
    {
      ...{ when: [1, "look", 0], at: ["dome"], goes: "lift" },
      words: ["Drag it up, and look", "The others do not see this."],
    },
    {
      ...{ when: [1, "look", 0], looked: true, at: ["dome"], goes: "next" },
      words: [
        `You have ${sumOf(MINE)} together`,
        "Now you say how much there is at least. True, or not. Nobody can check it.",
      ],
    },
    {
      ...{ when: [1, "look", 0], looked: true, at: ["show 0"], goes: "next" },
      words: [
        `One die you show: the ${MINE[0]}`,
        "The highest one makes a big number easy to believe.",
      ],
    },
    {
      ...{ when: [1, "look", 0], looked: true, at: [`say ${LIE}`], goes: `say ${LIE}` },
      words: [
        `Now lie: tap ${LIE}`,
        `With a ${MINE[0]} on the table that is true ${of100(atLeast(LIE, [MINE[0]]))} times. So they will believe it.`,
      ],
      not: (tap) => {
        if (tap.startsWith("show")) return ["Better the high one", "A low die makes them doubt."];
        if (!tap.startsWith("say")) return null;
        const claim = Number(tap.slice(4));
        if (claim <= sumOf(MINE)) {
          return ["That is true, and safe", `But then the next one easily says more. Tap ${LIE}.`];
        }
        return claim >= 14
          ? [
              "Nobody believes that",
              `Only ${of100(atLeast(claim, [MINE[0]]))} times it is true. Tap ${LIE}.`,
            ]
          : ["That can work too", `Here we take ${LIE}.`];
      },
    },
    {
      ...{ when: [1, "judge", 0], at: ["out"], goes: "next" },
      words: [
        `${nameOf(ADA)} sees only the ${MINE[0]}`,
        `She can believe you, and then she has to say more than ${LIE}. Or she opens it.`,
      ],
    },
    {
      ...{
        when: [2, "judge", 0],
        at: ["smell true"],
        lit: ["smell lie", "out"],
        goes: "smell true",
      },
      also: ["smell lie"],
      words: [
        "She believed you! Now she says",
        `At least ${sumOf(HERS)}. ${nameOf(BORIS)} has to judge that. You may guess along: is it a lie?`,
      ],
    },
    {
      ...{ when: [3, "judge", 0], at: ["out"], lit: ["believe", "doubt"], goes: "next" },
      words: [
        `${nameOf(BORIS)} says at least ${CLAIM}`,
        `But there lies a ${HIS[0]}. The other two have to be ${rest(CLAIM, HIS[0])} or more: only ${of100(atLeast(CLAIM, [HIS[0]]))}.`,
      ],
    },
    {
      ...{ when: [3, "judge", 0], at: ["doubt"], lit: ["out"], goes: "doubt" },
      words: ["Tap Liar!", "Who is wrong loses a heart: he, or you."],
      not: (tap) =>
        tap === "believe"
          ? [
              "Believe that?",
              `Then you have to say more than ${CLAIM} yourself. That is true only ${of100(atLeast(CLAIM + 1, [HIS[0]]))} times.`,
            ]
          : null,
    },
    {
      ...{ when: [3, "open", 0], at: ["dome"], goes: "lift" },
      words: ["Open it", `Together the two need ${rest(CLAIM, HIS[0])}.`],
    },
    {
      ...{ when: [3, "open", 1], at: ["dome"], goes: "lift" },
      words: [
        `A ${HIS[1]}. That is ${HIS[0] + HIS[1]}`,
        `The last one has to be a ${CLAIM - HIS[0] - HIS[1]} or a 6...`,
      ],
    },
    {
      ...{ when: [3, "told", 2], at: ["number"], goes: "next" },
      words: [
        `Only ${sumOf(HIS)}: a lie!`,
        `${nameOf(BORIS)} loses a heart, and begins again. The last one with a heart wins.`,
      ],
    },
    end([3, "told", 2]),
  ],
};

// ---- streak

const [FIRST, SECOND] = [
  [5, 4, 5],
  [2, 5, 4],
] as const;
const THIRD = [6, 3, 4] as const;
const [A, B] = [sumOf(FIRST), sumOf(SECOND)];

const streak: Lesson = {
  mode: "streak",
  crew: [ADA, BORIS],
  dice: [FIRST, SECOND, THIRD],
  steps: [
    {
      ...{ when: [0, "shake", 0], at: ["dome"], goes: "shake" },
      words: ["Shake the dome", "The first one is free."],
    },
    {
      ...{ when: [1, "open", 0], at: ["dome"], goes: "lift" },
      words: ["Drag it open", "This is what you play against."],
    },
    {
      ...{ when: [1, "told", 3], at: ["number"], goes: "next" },
      words: [`Together ${A}`, "Will the next one be higher or lower? One wrong, and you are out."],
    },
    {
      ...{ when: [1, "shake", 0], at: ["dome"], goes: "shake" },
      words: ["Shake again", "They lie there, and then you choose."],
    },
    {
      ...{ when: [2, "guess", 0], at: ["lower"], lit: ["higher", "last"], goes: "lower" },
      words: [
        "Tap Lower",
        `${A} is high, so lower comes ${of100(guessPart(false, A, []))} times. Said at once, it counts for ${POINTS[0]}.`,
      ],
      not: (tap) => {
        if (tap === "higher")
          return ["Brave!", `That comes only ${of100(guessPart(true, A, []))} times. Tap Lower.`];
        return tap === "wait"
          ? ["You do not need it", "It is nearly sure already, and waiting costs a point."]
          : null;
      },
    },
    ...[0, 1, 2].map(
      (k): Step => ({
        ...{ when: [2, "open", k], at: ["dome"], goes: "lift" },
        words: [["Open it"], ["The next one"], ["And the last one"]][k]?.concat(
          `Lower than ${A}, or the same. That counts too.`,
        ) as unknown as Words,
      }),
    ),
    {
      ...{ when: [2, "told", 3], at: ["number"], goes: "next" },
      words: [
        `${B}: right!`,
        `You get ${POINTS[0]} points. Now it has to be higher or lower than ${B}.`,
      ],
    },
    {
      ...{ when: [2, "shake", 0], at: ["dome"], goes: "shake" },
      words: ["Shake again", `${B} is in the middle. That is the hard one.`],
    },
    {
      ...{ when: [3, "guess", 0], at: ["wait"], lit: ["higher", "lower"], goes: "wait" },
      words: [
        "First open a die",
        `Now both are about as likely. One die tells you more, and then it counts for ${POINTS[1]}.`,
      ],
      not: (tap) =>
        tap === "higher" || tap === "lower"
          ? [
              "That is a real gamble",
              `It is right ${of100(guessPart(true, B, []))} times, for ${POINTS[0]} points. Wait this once.`,
            ]
          : null,
    },
    {
      ...{ when: [3, "open", 0], at: ["dome"], goes: "lift" },
      words: ["Open one", "Only one die comes to light."],
    },
    {
      ...{ when: [3, "guess", 1], at: ["higher"], lit: ["dome"], goes: "higher" },
      words: [
        `A ${THIRD[0]}: tap Higher`,
        `That comes ${of100(guessPart(true, B, [THIRD[0]]))} times now, and counts for ${POINTS[1]}.`,
      ],
      not: (tap) => {
        if (tap === "lower")
          return [
            "With a 6 already?",
            `Only ${of100(guessPart(false, B, [THIRD[0]]))} times. Tap Higher.`,
          ];
        return tap === "wait" ? ["One more die?", "You can. But then it counts for only 1."] : null;
      },
    },
    ...[1, 2].map(
      (k): Step => ({
        ...{ when: [3, "open", k], at: ["dome"], goes: "lift" },
        words: [k === 1 ? "Open the others" : "And the last one", `${B} or higher, please.`],
      }),
    ),
    {
      ...{ when: [3, "told", 3], at: ["number"], goes: "next" },
      words: [
        `${sumOf(THIRD)}: right again!`,
        `${POINTS[1]} points more. It goes on until you are wrong.`,
      ],
    },
    end([3, "told", 3]),
  ],
};

export const LESSONS: Readonly<Record<Mode, Lesson>> = { open, liar, streak };

/** All that they learned, to take along. */
export const RULES: Readonly<
  Record<Mode, readonly (readonly [when: string, what: string, why: string])[]>
> = {
  open: [
    ["Every field", "Is just as good", "often and little, or rarely and a lot"],
    ["After a die", "Move, leave or keep", "your money is worth the same everywhere"],
    ["It goes dark", "It cannot come", "and what lies there is gone"],
  ],
  liar: [
    ["You lie", "A bit, not a lot", "with a high die on the table"],
    ["They say a lot", "Look at the die", "what do the other two need?"],
    ["You believe it", "Say more", "and you may leave the die there"],
  ],
  streak: [
    ["High or low", "Say it at once", `it counts for ${POINTS[0]}`],
    ["Around 10", "First open a die", `then it counts for ${POINTS[1]}, or ${POINTS[2]}`],
    ["The same", "Counts as right", "for higher and for lower"],
  ],
};

// ---- the round itself

const context = (now: number) => ({ now, random: createRandom(1) });
/** So long (ms) one of the others takes in a lesson. */
const SOON = 1500;
/** The dice of this shake, and what the others do. Nothing else is changed. */
function stage(before: State, state: State, { dice, picks }: Lesson): State {
  if (state.n > before.n) state.eyes = [...(dice[state.n - 1] ?? state.eyes)];
  if (state.phase === "bet" && picks) {
    for (const [k, pick] of picks.entries())
      state.picks[k + 1] = state.opened.length === 0 ? pick : null;
  }
  // The others are right with you, or a run would be over while you still learn it.
  if (state.config.mode === "streak" && state.phase === "guess") {
    for (const s of [1, 2]) {
      if (!state.still[s] || state.calls[s]?.at !== state.opened.length) continue;
      const last = state.row.at(-1) as number;
      state.calls[s] = { up: sumOf(state.eyes) >= last, at: state.opened.length };
    }
  }
  return state;
}
/** You come in: the dome is yours. */
export function opensLesson(lesson: Lesson, now: number): State {
  const { mode, crew } = lesson;
  const config = { ...DEFAULTS, mode, end: "never", fill: 0 } as const;
  // They sit down as friends, and become who the story needs.
  const players = [YOU, ...crew.map(nameOf)];
  const state = game.setup({ ...context(now), players, config });
  state.chairs = [{ player: YOU, guest: null }, ...crew.map((guest) => ({ player: null, guest }))];
  // Nobody waits for you here.
  state.deadline = null;
  return state;
}
/** You do something, by the rules of the game. It throws when that is not allowed. */
export function doesInLesson(before: State, lesson: Lesson, action: Action, now: number): State {
  const state = structuredClone(before);
  game.apply(state, action, { ...context(now), actor: YOU });
  return stage(before, state, lesson);
}
/** The time of this phase is over. The others do what the story needs, and all of that by the rules. */
export function goesOnInLesson(before: State, lesson: Lesson, now: number): State {
  const state = structuredClone(before);
  const { phase, n, turn, judge } = state;
  const { says, believes } = lesson;
  // For a moment they are friends, so they can do it as you would.
  const as = (seat: number, action: Action) => {
    const chairs = state.chairs;
    state.chairs = chairs.map((c, s) => (s === seat ? { player: "them", guest: null } : c));
    game.apply(state, action, { ...context(now), actor: "them" });
    state.chairs = chairs;
    // A friend may think for long, and nobody waits for you. Neither fits a lesson.
    state.deadline = (state.judge ?? state.turn) > 0 ? now + SOON : null;
  };
  const claim = says?.[n];
  if (phase === "look" && turn > 0 && claim) as(turn, { type: "say", n, ...claim });
  else if (phase === "judge" && judge !== null && judge > 0) {
    as(judge, { type: "judge", n, believes: believes?.[n] ?? true });
  } else game.onDeadline?.(state, context(now));
  return stage(before, state, lesson);
}
export const seesLesson = (state: State): View => game.view(state, YOU);
