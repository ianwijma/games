/**
 * Three short races that explain the game while you play them, one for every way to play. They are real races with the real
 * rules: only the track and the luck are chosen, so that what the words are about really happens. The race stands still as
 * long as there is something to read. Every number in the words is worked out, and the tests check what they claim. Pure.
 */
import { createRandom } from "@games/game";
import { type Deed, everybody, replay } from "@games/race";
import { DEFAULTS, type Mode } from "./config";
import { type Action, game, ON, type State, scriptOf, TICK_MS, type View } from "./game";
import { crook, dollars } from "./words";

/** You, on the page of a lesson. */
export const YOU = "you";
/** What somebody has to do to go on. */
export type Goes =
  | { does: "next" | "go" | "wind" | "rewind" }
  | { does: "pick" | "jump" | "trick"; who: number };

/** What the words can use: all of it as it is on the screen. */
export interface Facts {
  /** Of 100 times. */
  often(who: number): number;
  /** What somebody brings when you bet or jump on them now. */
  brings(who: number): string;
  /** What your bet is worth now, and what it pays when yours wins. */
  worth: string;
  pays: string;
  /** What the race brought you, and your place in a race with keys. 0: caught. */
  gain: string;
  place: number;
}
export interface Step {
  /** When it is said: at this tick, when your spring is nearly empty, or after the race. Nothing: right after the last one. */
  when?: number | "low" | "home";
  /**
   * What the words are about, with a space between them: `crooks`, `crook 2` (the toy), `tile 2`, `chances` (all of them),
   * `take`, `wind`, `spring`, `gains`.
   */
  at: string;
  /** What there is to see, and why that matters. */
  says(facts: Facts): readonly [says: string, why: string];
  goes: Goes;
  /** Why something else that they tap is not it now. A lane, or a button. */
  not?(tap: number | "take" | "wind", facts: Facts): readonly [says: string, why: string] | null;
  /** What the button says that goes on. */
  button?: string;
  /** All that they learned, to take along. */
  rules?: boolean;
}
export interface Lesson {
  mode: Mode;
  /** The track and the springs, and where the luck comes from. */
  course: number;
  springs: number;
  luck: number;
  own: number;
  /** Who the computer players have, by their seat, and what they do. Their names are in `CREW`. */
  others: readonly { guest: number; who: number }[];
  theirs: readonly Deed[];
  steps: readonly Step[];
}

const next: Goes = { does: "next" };
/** Another one than they were asked to take, before a race. */
const another =
  (own: number) =>
  (tap: number | "take" | "wind", { often, brings }: Facts) => {
    if (typeof tap !== "number" || tap === own) return null;
    const more = often(tap) > often(own);
    return [
      `${crook(tap)}?`,
      more
        ? `Wins more often, but brings only ${brings(tap)}. A good choice too! Here we take ${crook(own)}.`
        : `Brings ${brings(tap)}, but wins only ${often(tap)} of 100 times. Here we take ${crook(own)}.`,
    ] as const;
  };

/** In the first race: who is yours, who you jump to, and when. Found by `numbers/lesson.ts` of the makers. */
const JUMP = { course: 18, luck: 734, own: 4, to: 5, front: 33, down: 41 };
const KEY = { course: 4, luck: 922, springs: 184, own: 1 };
const TRICKS = { course: 80, luck: 9655, own: 1, rival: 0, rivalAt: 15, thrown: 22, down: 26 };
/** Who throws at you in the third race: their place in `CREW`. */
const THROWER = { guest: 1, name: "Joost" };

export const LESSONS: Readonly<Record<Mode, Lesson>> = {
  jump: {
    ...{ mode: "jump", course: JUMP.course, luck: JUMP.luck, springs: 1, own: JUMP.own },
    ...{ others: [], theirs: [] },
    steps: [
      {
        ...{ at: "crooks", goes: next },
        says: () => ["Six crooks run to the car", "Is yours the first one? Then you win money."],
      },
      {
        ...{ at: "chances", goes: next },
        says: ({ often }) => {
          const best = everybody.reduce((a, b) => (often(b) > often(a) ? b : a), 0);
          return [
            "How often each of them wins",
            `${crook(best)} wins ${often(best)} of 100 races like this one, and ${crook(JUMP.own)} only ${often(JUMP.own)}.`,
          ];
        },
      },
      {
        ...{ at: `tile ${JUMP.own}`, goes: { does: "pick", who: JUMP.own } },
        says: ({ brings }) => [
          `Tap ${crook(JUMP.own)}`,
          `You bet $100. Who wins less often brings more: here ${brings(JUMP.own)}.`,
        ],
        not: another(JUMP.own),
      },
      {
        ...{ at: `crook ${JUMP.own}`, goes: { does: "go" } },
        says: () => ["The ring says: this one is yours", "Tap Go, and they run."],
      },
      {
        ...{ when: JUMP.front, at: "take", goes: next, button: "Wait for more" },
        says: ({ worth, pays }) => [
          "Yours is in front!",
          `Your $100 is worth ${worth} now. This button gives you that, right away. Or you wait for ${pays}.`,
        ],
        not: (tap, { worth }) =>
          tap === "take"
            ? ["Good thinking!", `Then ${worth} is yours, whatever happens. But wait this once.`]
            : null,
      },
      {
        ...{ when: JUMP.down, at: `crook ${JUMP.own}`, goes: next },
        says: ({ often, worth }) => [
          "Oh no, yours is down!",
          `Now it wins only ${often(JUMP.own)} of 100 times. So your bet is worth ${worth}.`,
        ],
      },
      {
        ...{ at: `tile ${JUMP.to}`, goes: { does: "jump", who: JUMP.to } },
        says: ({ worth, brings }) => [
          `Tap ${crook(JUMP.to)}: you jump over`,
          `Your ${worth} goes along. If ${crook(JUMP.to)} wins, you get ${brings(JUMP.to)}.`,
        ],
        not: (tap, { often, worth, brings }) =>
          tap === "take"
            ? [
                "Safe, but little",
                `You keep ${worth}. ${crook(JUMP.to)} can make it ${brings(JUMP.to)}.`,
              ]
            : typeof tap === "number" && tap !== JUMP.own
              ? often(tap) > 25
                ? [
                    `${crook(tap)}?`,
                    `A good one too. But ${crook(JUMP.to)} wins more often from here.`,
                  ]
                : [`${crook(tap)}?`, `Wins only ${often(tap)} of 100 times from here.`]
              : null,
      },
      {
        ...{ when: "home", at: "gains", goes: next, rules: true },
        says: ({ gain }) => [`You get ${gain}!`, "Without that jump it was nothing."],
      },
    ],
  },
  key: {
    ...{ mode: "key", course: KEY.course, luck: KEY.luck, springs: KEY.springs, own: KEY.own },
    ...{ others: [], theirs: [] },
    steps: [
      {
        ...{ at: `crook ${KEY.own}`, goes: next },
        says: () => ["This one is yours", "Now you do not bet. You make it run."],
      },
      {
        ...{ at: "wind", goes: { does: "wind" } },
        says: () => ["Tap Wind, again and again", "The tighter the spring, the faster your crook."],
      },
      {
        ...{ at: "spring", goes: { does: "go" } },
        says: () => ["Hear it creak? Stop!", "Too tight, and it breaks. Tap Start."],
        not: (tap) =>
          tap === "wind"
            ? ["Brave!", "Faster still. But one more can be too many. Tap Start."]
            : null,
      },
      {
        ...{ when: "low", at: "spring", goes: { does: "rewind" } },
        says: () => [
          "It is nearly empty",
          "Then it stands still, and the cop comes. Tap Wind until it creaks. Quick!",
        ],
      },
      {
        ...{ when: "home", at: "gains", goes: next, rules: true },
        says: ({ place, gain }) =>
          place === 0
            ? ["The cop has yours", "It stood still too long. The first three get money."]
            : [
                `You are number ${place}`,
                gain === "$0"
                  ? "The first three get money."
                  : `That brings ${gain}. The first three get money.`,
              ],
      },
    ],
  },
  tricks: {
    ...{ mode: "tricks", course: TRICKS.course, luck: TRICKS.luck, springs: 1, own: TRICKS.own },
    others: [
      { guest: THROWER.guest, who: TRICKS.rival },
      { guest: 5, who: 3 },
      { guest: 9, who: 4 },
    ],
    theirs: [[TRICKS.thrown, TRICKS.own, 0, 1]],
    steps: [
      {
        ...{ at: `tile ${TRICKS.own}`, goes: { does: "pick", who: TRICKS.own } },
        says: () => [
          `Tap ${crook(TRICKS.own)}`,
          "Your friends bet too. But nobody sees who has whom.",
        ],
        not: another(TRICKS.own),
      },
      {
        ...{ at: `crook ${TRICKS.own}`, goes: { does: "go" } },
        says: () => ["Only you see this ring", "Tap Go, and keep it a secret."],
      },
      {
        ...{
          when: TRICKS.rivalAt,
          at: `crook ${TRICKS.rival}`,
          goes: { does: "trick", who: TRICKS.rival },
        },
        says: () => [
          `${crook(TRICKS.rival)} is in front`,
          `Tap ${crook(TRICKS.rival)}, and you throw a banana. You have three tricks in every race.`,
        ],
        not: (tap) =>
          tap === TRICKS.own
            ? ["That one is yours", "Keep an extra turn for when it lies down."]
            : typeof tap === "number"
              ? [`${crook(tap)}?`, `Is not in front. ${crook(TRICKS.rival)} is.`]
              : null,
      },
      {
        ...{
          when: TRICKS.down,
          at: `crook ${TRICKS.own}`,
          goes: { does: "trick", who: TRICKS.own },
        },
        says: () => [
          `${THROWER.name} threw one at yours!`,
          "Tap your own crook: an extra turn of the key, and it is up at once.",
        ],
        not: (tap) =>
          typeof tap === "number" && tap !== TRICKS.own
            ? ["First help yours", "It lies there, and the others run on."]
            : null,
      },
      {
        ...{ when: "home", at: "gains", goes: next, rules: true },
        says: ({ gain }) => [
          `Yours gets away: ${gain}!`,
          "And only now everybody sees who had whom.",
        ],
      },
    ],
  },
};

/** All that they learned, to take along. */
export const RULES: Readonly<
  Record<Mode, readonly (readonly [when: string, what: string, why: string])[]>
> = {
  jump: [
    ["Before", "Choose one", "often and little, or rarely and a lot"],
    ["In front", "Take it, or wait", "the button says what you get now"],
    ["It falls", "Jump over", "what is left goes along"],
  ],
  key: [
    ["It creaks", "Stop winding", "one or two more is brave"],
    ["Nearly empty", "Wind again", "it stands still in the meantime"],
    ["Too tight", "It breaks", "and lies there for a while"],
  ],
  tricks: [
    ["In front of you", "Tap that one", "and it gets a banana"],
    ["Yours is down", "Tap your own", "and it is up again"],
    ["Until the end", "Tell nobody", "who is yours"],
  ],
};

// ---- the race itself

const context = (tick: number) => ({ now: tick * TICK_MS, random: createRandom(1) });
/** All the luck of a lesson, for more ticks than any race takes. */
const luckOf = ({ luck }: Lesson): number[] => {
  const random = createRandom(luck);
  return Array.from({ length: 110 }, () => random.int(2 ** 24));
};

/** Before the race: everybody has chosen, but you. */
export function opensLesson(lesson: Lesson): State {
  const { mode, course, springs, others } = lesson;
  const config = { ...DEFAULTS, mode, long: "short", ends: "never", fill: 0, wait: 0 } as const;
  const state = game.setup({ ...context(0), players: [YOU], config });
  Object.assign(state, { course, springs });
  if (others.length > 0) {
    const ticket = (who: number) => ({ who, pays: 0, at: 0, jumps: 0 });
    state.chairs = [
      { player: YOU, guest: null },
      ...others.map(({ guest }) => ({ player: null, guest })),
    ];
    state.tickets = [null, ...others.map(({ who }) => ticket(who))];
    for (const name of ["wound", "tricks", "money", "gains", "turned", "missed"] as const) {
      state[name] = state.chairs.map(() => (name === "tricks" ? 3 : 0));
    }
    state.ready = state.chairs.map((_, s) => s > 0);
  }
  if (mode === "key") state.tickets[0] = { who: lesson.own, pays: 0, at: 0, jumps: 0 };
  return state;
}
/** You are ready, and they run. All the luck is there at once: here nobody can look ahead. */
export function runsLesson(before: State, lesson: Lesson, turns = 0): State {
  const state = structuredClone(before);
  const pick: Action = { type: "pick", round: 1, who: lesson.own, turns, ready: true };
  game.apply(state, pick, { ...context(0), actor: YOU });
  Object.assign(state, { at: 0, luck: luckOf(lesson), deadline: null });
  return state;
}
/** What the computer players do until this tick is on the screen, a tick before it counts. The same state when it is nothing. */
export function othersDo(before: State, { theirs }: Lesson, tick: number): State {
  const has = (deed: Deed) => before.deeds.some((d) => d.join() === deed.join());
  const late = theirs.filter((deed) => deed[0] <= tick + 1 && !has(deed));
  if (before.phase !== "race" || late.length === 0) return before;
  return { ...structuredClone(before), deeds: [...before.deeds, ...late] };
}
/** What you do at this tick, by the rules of the game. */
export function doesInLesson(before: State, action: Action, tick: number): State {
  const state = structuredClone(before);
  game.apply(state, action, { ...context(tick), actor: YOU });
  return state;
}
/** Everybody has seen how it ended: what did it bring? */
export function endsLesson(before: State): State {
  const state = trimmed(structuredClone(before));
  state.done = true;
  game.onDeadline?.(state, context(state.luck.length));
  return state;
}
/** A few ticks after the first one is home there is nothing left to run for. */
function trimmed(state: State): State {
  const { first } = replay(scriptOf(state));
  if (first) state.luck = state.luck.slice(0, Math.ceil(first.at) + ON);
  return state;
}
/** What the page shows of it. */
export const seesLesson = (state: State): View =>
  game.view(state.phase === "race" ? trimmed(structuredClone(state)) : state, YOU);

/** What the words can say about what is on the screen. */
export function factsOf(view: View, chances: readonly number[]): Facts {
  const ticket = view.tickets[0] ?? null;
  const chance = (who: number) => chances[who] ?? 0;
  const worth =
    ticket && ticket.who !== null ? ticket.pays * chance(ticket.who) : (ticket?.pays ?? 0);
  const has = view.phase === "bet" ? 100 : worth;
  const who = ticket?.who ?? -1;
  return {
    often: (one) => Math.round(chance(one) * 100),
    brings: (one) => dollars(has / (chance(one) || 1)),
    ...{ worth: dollars(worth), pays: dollars(ticket?.pays ?? 0) },
    gain: dollars(view.gains[0] ?? 0),
    place: view.caught.includes(who) ? 0 : view.places.indexOf(who) + 1,
  };
}
