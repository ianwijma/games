/**
 * The lessons: one short game for each way to play, with the real rules. Only the luck is chosen, so that the story is the same
 * every time. Pure.
 */
import { createRandom, type Random } from "@games/game";
import type { Kind } from "./build";
import type { Mode } from "./config";
import { type Action, CREW, DEFAULTS, game, type State, type View } from "./game";
import { WEDGES } from "./stay";
import { dollars, offText, strengthOf } from "./words";

export type Taught = Exclude<Mode, "words">;
export const LESSONS_IN: readonly Taught[] = ["stay", "build", "hand"];

/** What the words are about: something of the wheel, or something on the page. */
export type Aim = "wheel" | "leather" | "stopped" | "gold" | "red" | "riders" | "meter" | Key;
type Key = "swing" | "take" | "stay" | "pig" | "toll" | "past";

/** What they have to do. `next`: only read. */
type Goes = "next" | "swing" | "take" | "stay" | "pig" | "place";
export interface Step {
  at: Aim;
  says(view: View): readonly [string, string?];
  goes: Goes;
  /** Where the wheel stops, when this step swings it. */
  lands?: number;
  /** What the others do at the choice that comes after it, by their seat. */
  others?: readonly boolean[];
  /** What to say when they do something else, and why that is not it. */
  not?: readonly [string, string];
}

/** On the wheel of the lesson, by hand: so the words fit the story. */
const WHEEL = [
  ...[120, 240, 120, 180, 0, 120, 360, 120, 180, 120, 240, 120],
  ...[180, 120, 960, 120, 0, 180, 240, 120, 360, 180, 120, 240],
];
const pot = (view: View) => dollars(view.stay?.pots[0] ?? 0);
const mine = (view: View) => view.hand?.rolls[0] ?? null;
const howFar = (view: View): string => {
  const roll = mine(view);
  return roll ? offText(roll.wedge, view.hand?.gold ?? 0, roll.speed) : "";
};
const howHard = (view: View) => strengthOf(mine(view)?.speed ?? 0);

export const LESSONS: Record<Taught, readonly Step[]> = {
  stay: [
    {
      at: "wheel",
      says: () => ["All four of you are on this wheel", "What it stops on, you share."],
      goes: "next",
    },
    { at: "red", says: () => ["Only red is bad", "2 of the 24 are red now."], goes: "next" },
    {
      at: "leather",
      says: () => ["Swing it!", "Pull the wheel round with your thumb. Or tap the button."],
      ...{ goes: "swing", lands: 6, others: [true, false, false, true] },
    },
    {
      at: "stopped",
      says: () => ["$360 for the four of you", "That is $90 each. And this wedge is red now."],
      goes: "next",
    },
    {
      at: "stay",
      says: () => ["21 of the 24 are still good", "So stay on. You all choose at the same moment."],
      goes: "stay",
      not: ["That is safe, but early", "Only 3 of the 24 are red. Tap Stay on."],
    },
    {
      at: "riders",
      says: () => ["Two of them took their money", "They are safe. You share with only one now."],
      goes: "next",
    },
    {
      at: "leather",
      says: () => ["Swing it again", "The two of you share what comes."],
      ...{ goes: "swing", lands: 10, others: [true, false, false, true] },
    },
    {
      at: "take",
      says: (view) => [
        `You have ${pot(view)} on the wheel`,
        "On red all of it is gone. Take it now!",
      ],
      goes: "take",
      not: ["Brave, but this time: take it", "What you take, nobody can take from you."],
    },
    // The other one goes on alone, and it goes wrong.
    {
      at: "stopped",
      says: () => ["Red! And you were off", "Who stays on too long loses all of it."],
      ...{ goes: "next", lands: 6 },
    },
  ],
  build: [
    {
      at: "wheel",
      says: () => ["This wheel is yours", "You decide what is on it."],
      goes: "next",
    },
    {
      at: "toll",
      says: () => ["The toll pays when it goes past", "1 coin, every time. So swing hard!"],
      goes: "next",
    },
    {
      at: "leather",
      says: () => ["Swing it!", "Pull the wheel round with your thumb. Or tap the button."],
      ...{ goes: "swing", lands: 3 },
    },
    {
      at: "stopped",
      says: () => ["A coin pays when it stops there", "60, and what went past comes on top."],
      goes: "next",
    },
    {
      at: "pig",
      says: () => [
        "Now something new",
        "Take the pig: it eats when it goes past, and pays when it stops.",
      ],
      goes: "pig",
      not: ["That one is good too", "But try the pig first."],
    },
    { at: "wheel", says: () => ["Where does it go?", "Tap an empty place."], goes: "place" },
    {
      at: "meter",
      says: () => [
        "Every evening asks for more",
        "You have 4 swings each time. How many evenings can you do?",
      ],
      goes: "next",
    },
  ],
  hand: [
    {
      at: "gold",
      says: () => ["Hit the gold", "Nothing is drawn here. Your thumb decides."],
      goes: "next",
    },
    {
      at: "leather",
      says: () => ["Swing it!", "It has to go round at least once."],
      goes: "swing",
    },
    {
      at: "past",
      says: (view) => [
        `Strength ${howHard(view)}: ${howFar(view).toLowerCase()}`,
        "The same swing always ends the same. So now a bit harder or softer.",
      ],
      goes: "next",
    },
    {
      at: "leather",
      says: () => [
        "Once more",
        "The gold stays where it is, and the wheel hangs where it stopped.",
      ],
      goes: "swing",
    },
    {
      at: "gold",
      says: (view) => [
        `This time: ${howFar(view).toLowerCase()}`,
        "Close counts too: beside the gold is $50, and one further $25.",
      ],
      goes: "next",
    },
  ],
};

const ME = "you";
/** Always the same luck, and where it stops is what the lesson wants. */
const rigged = (lands: number): Random => {
  const own = createRandom(11);
  return {
    ...{ next: () => own.next(), pick: (all) => own.pick(all), shuffle: (all) => own.shuffle(all) },
    int: (most) => (most === WEDGES || most === 12 ? lands : own.int(most)),
  };
};
/** The time stands still in a lesson: a swing takes as long as it takes. */
const NOW = 0;

export function opensLesson(mode: Taught): State {
  const config = { ...DEFAULTS, mode, fill: 4 as const, wait: 0 as const };
  const state = game.setup({ players: [ME], config, random: rigged(1), now: NOW });
  if (state.stay) state.stay.wedges = [...WHEEL];
  if (state.hand) {
    state.hand.gold = 15;
    // Alone: there is nobody to wait for.
    state.chairs = state.chairs.slice(0, 1);
    for (const key of ["money", "gains", "missed"] as const) state[key] = [0];
    [state.ready, state.hand.rolls, state.hand.ends] = [[false], [null], [null]];
  }
  state.deadline = null;
  return state;
}
export const seesLesson = (state: State): View => game.view(state, ME);
export const lessonNames = (state: Pick<State, "chairs">): string[] =>
  state.chairs.map((c) => (c.guest === null ? "You" : (CREW[c.guest]?.name ?? "")));

/** Does it with the real rules, on a copy. */
export function doesInLesson(state: State, action: Action, step: Step): State {
  const next = structuredClone(state);
  const random = rigged(step.lands ?? 0);
  try {
    // What somebody taps is always for now.
    const now = "step" in action ? { ...action, step: next.step } : action;
    game.apply(next, now, { actor: ME, random, now: NOW });
  } catch {
    return state;
  }
  return next;
}
/** By hand you may swing again, from where it stopped. In a game there is another gold after every swing. */
export function throwsAgain(state: State): State {
  const next = structuredClone(state);
  const roll = next.hand?.rolls[0];
  if (!next.hand || !roll) return state;
  next.hangs = roll.end;
  next.hand.rolls = [null];
  next.phase = "swing";
  next.step++;
  return next;
}
/** The wheel stands, and everybody saw it: the room goes on. */
export function goesOn(state: State, step: Step): State {
  // There it only has to be said how far off it was.
  if (state.hand) return state;
  const next = structuredClone(state);
  const kinds: Kind[] = ["bell", "pig", "snow"];
  game.onDeadline?.(next, { random: rigged(step.lands ?? 0), now: 1e9 });
  if (next.stay && next.phase === "choose" && step.others) {
    const { others } = step;
    next.stay.chosen = next.stay.chosen.map((_, s) => (s === 0 ? null : (others[s] ?? false)));
  }
  const own = next.owns?.[0];
  if (own?.offers) own.offers = kinds;
  return next;
}
