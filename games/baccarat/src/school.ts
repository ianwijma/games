/**
 * A lesson of about a minute for every way to play. Each is a real round with the real rules, at the real table: only the
 * cards and what the computer players do are chosen, so that what the words are about really happens. The last words say
 * so. Time stands still as long as there is something to read. Every number in the words is worked out, and the tests
 * check what they claim. Pure.
 */
import { bankChoice, CELLS } from "@games/cards/baccarat";
import { createRandom } from "@games/game";
import { BANCO } from "./bank";
import { DEFAULTS, type Mode, unitOf } from "./config";
import { type Action, CREW, game, type State, type View } from "./game";
import { ALL, LINE } from "./nines";
import { chancesFor, moreWins, worthNow } from "./squeeze";
import type { Tap } from "./Table";
import { dollars, percent } from "./words";

/** You, on the page of a lesson. Your seat is the first one. */
export const YOU = "you";
/** What there is to see, and why that matters. */
export type Words = readonly [says: string, why: string];
export interface Step {
  /** When it is said: as soon as the page shows this. */
  when(view: View): boolean;
  /**
   * What the words are about: `hand` (the card in it), `tiles`, `told`, `pot` (your chips on the bank), `row 0`, `column 0`,
   * `cell 4`, `total 1`, `third 0`, or the name of a button. Nothing: no place at all.
   */
  at: readonly string[];
  /** What stays light too. */
  lit?: readonly string[];
  words: Words | ((view: View) => Words);
  goes: "next" | Tap;
  /** `bend`: how few things the card can be before it goes on. */
  until?: number;
  /** Why something else that they tap is not it now. */
  not?(tap: Tap, view: View): Words | null;
  /** All that they learned, to take along. */
  rules?: boolean;
}
export interface Lesson {
  mode: Mode;
  /** The computer players at the table, by their place in `CREW`. They sit behind you, in this order. */
  crew: readonly number[];
  /** What every card is worth that comes out of the shoe, one after the other. */
  cards: readonly number[];
  /** How far the round is when you come in. */
  begins?(state: State): void;
  /** bank: what the others bet against it, time after time. */
  dares?: readonly (readonly number[])[];
  steps: readonly Step[];
}
const nameOf = (guest: number) => CREW[guest]?.name ?? "Somebody";
const END: Omit<Step, "when"> = {
  ...{ at: [], goes: "next", rules: true },
  words: [
    "Now you can play",
    "Here the cards fell as the lesson needs. In the game nobody can know.",
  ],
};
/** A card of this worth. Where it does not matter, no two suits after each other are the same. */
export const cardOf = (worthOf: number, k: number): number =>
  (worthOf === 0 ? ([11, 12, 10, 9][k % 4] ?? 11) : worthOf - 1) + 13 * ((k * 7 + 1) % 4);

// ---- nine cards

/** The square when you come in. Two places are free: the lower left one, and the middle. */
export const BEGUN: readonly (number | null)[] = [4, 7, 8, 7, null, 7, null, 8, 3];
const [CORNER, MIDDLE] = [6, 4] as const;
/**
 * The bank's first two cards, then yours: a 7 that looks like a 6, 7 or 8, and a 4 for the last place. And the third one of
 * the bank.
 */
const NINES = [2, 1, 7, 4, 3] as const;
const [FIRST, SECOND, , , LAST_OF_BANK] = NINES;

const nines: Lesson = {
  mode: "nines",
  crew: [0, 1],
  cards: NINES,
  begins(state) {
    const card = (n: number, k: number) => ({ id: 100 + k, card: cardOf(n, k) });
    state.nines.squares = state.nines.squares.map((_, s) =>
      BEGUN.map((n, k) => (n === null ? null : card(n, k + s))),
    );
    state.nines.n = CELLS - 1;
  },
  steps: [
    {
      ...{ when: ({ nines: { n }, phase }) => phase === "lay" && n === 8, at: ["row 0"] },
      goes: "next",
      words: [
        "This is your square",
        "Every row and every column is a hand. 4, 7 and 8 is 19, so this row is 9. The number stands beside it.",
      ],
    },
    {
      ...{ when: ({ phase }) => phase === "lay", at: ["hand"], goes: "bend", until: 3 },
      words: [
        "What is this card? Look!",
        "Put your thumb on its side, and pull to the middle. Or tap it twice.",
      ],
    },
    {
      ...{ when: ({ phase }) => phase === "lay", at: ["tiles"], lit: ["hand"], goes: "next" },
      words: [
        "Three pips: a 6, a 7 or an 8",
        "What it can still be stays light here. You only see it all when it lies in its place.",
      ],
    },
    {
      ...{ when: ({ phase }) => phase === "lay", at: [`cell ${CORNER}`], lit: ["hand"] },
      goes: `cell ${CORNER}`,
      words: ["Tap this place", "Then its row and its column both end on 7, 8 or 9."],
      not: (tap) =>
        tap === `cell ${MIDDLE}`
          ? [
              "In the middle?",
              "Then its row and its column end on 3 or less. The corner is better.",
            ]
          : null,
    },
    {
      ...{ when: ({ nines: { n } }) => n === CELLS, at: ["row 2", "column 0"], goes: "next" },
      words: [
        "It is a 7: both are 8!",
        "Everybody gets the same cards. They open when all of you have chosen.",
      ],
    },
    {
      ...{ when: ({ phase }) => phase === "lay", at: [`cell ${MIDDLE}`], lit: ["hand"] },
      goes: `cell ${MIDDLE}`,
      words: ["One place is left", "Look at the card if you want, and tap the place."],
    },
    {
      ...{ when: ({ phase, nines: { opened } }) => phase === "bend" && opened === 0 },
      ...{ at: ["hand"], goes: "open" },
      words: [
        "Now you play against the bank",
        "Every line that is higher than its hand wins. Open its card: pull an edge until it falls open, or tap three times.",
      ],
    },
    {
      ...{ when: ({ nines: { opened } }) => opened === 1, at: ["hand"], goes: "open" },
      words: [`A ${FIRST}. Low is good!`, "Open the second one."],
    },
    {
      ...{ when: ({ nines: { opened } }) => opened === 2, at: ["hand"], goes: "open" },
      words: [
        `${FIRST} and ${SECOND} is ${FIRST + SECOND}: one more card`,
        "With 5 or less the bank gets a third one. With 6 or more it does not.",
      ],
    },
    {
      ...{ when: ({ phase }) => phase === "told", at: ["told"], goes: "next" },
      words: [
        `The bank has ${FIRST + SECOND + LAST_OF_BANK}: all six are higher`,
        `A line wins ${dollars(LINE)}. All six of them together win ${dollars(ALL)}.`,
      ],
    },
    { ...END, when: ({ phase }) => phase === "told" },
  ],
};

// ---- hold the bank

const [ROSA, BAS] = [4, 5] as const;
const STAKE = 2 * unitOf(DEFAULTS);
/** Against you and yours, one by one: 5 against 4. Then their third card and yours: 7 against 9. And then a 9 at once. */
const BANKS = [...[2, 3, 3, 1], 2, 5, ...[1, 5, 4, 5]] as const;
const [HAD, THIRD, GOT] = [4, 2, 5] as const;
const more = bankChoice(HAD, THIRD);

const bank: Lesson = {
  mode: "bank",
  crew: [ROSA, BAS],
  cards: BANKS,
  dares: [
    [BANCO, 0],
    [STAKE, STAKE],
  ],
  steps: [
    {
      ...{ when: ({ phase }) => phase === "stake", at: ["stake 1"], goes: "stake 1" },
      words: [
        "You are the bank",
        `There is no casino here: you play against each other. Put ${dollars(STAKE)} in, and the others bet against it.`,
      ],
      not: (tap) =>
        tap.startsWith("stake")
          ? ["Another amount?", `In the game, yes. Here: ${dollars(STAKE)}.`]
          : null,
    },
    {
      ...{ when: ({ phase }) => phase === "look", at: ["hand"], goes: "open" },
      words: [
        `${nameOf(ROSA)} calls banco!`,
        "That is: alone against all of it. Now open your two cards. Pull an edge until it falls open, or tap three times.",
      ],
    },
    {
      ...{ when: ({ phase, bank: b }) => phase === "choose" && b.asks === 1, at: ["third 0"] },
      goes: "next",
      words: [
        `${nameOf(ROSA)} took a card: a ${THIRD}`,
        "So she had 5 or less. Who has 6 or 7 stays. That is all you know.",
      ],
    },
    {
      ...{ when: ({ phase, bank: b }) => phase === "choose" && b.asks === 1, at: ["card"] },
      ...{ goes: "card", lit: ["total 1"] },
      words: [
        `You have ${HAD}. Take one more`,
        `Then you win ${percent(more.card.win)} of the time, and with what you have ${percent(more.stay.win)}.`,
      ],
      not: (tap) =>
        tap === "stay"
          ? [
              "Stay with 4?",
              `That wins ${percent(more.stay.win)}. One more card ${percent(more.card.win)}.`,
            ]
          : null,
    },
    {
      ...{ when: ({ phase }) => phase === "bend", at: ["hand"], goes: "open" },
      words: ["Bend it open", "A third card is for all to see. You want a 4 or a 5."],
    },
    {
      ...{ when: ({ phase, bank: b }) => phase === "hold" && b.wins === 1, at: ["on"], goes: "on" },
      lit: ["pot"],
      words: [
        `${HAD + GOT} against 7: you win!`,
        `Now your bank has ${dollars(STAKE * 2)}. Go on, and about half of the time it doubles. The other half all of it is gone. Go on this once.`,
      ],
      not: (tap) =>
        tap === "takes"
          ? ["Good thinking!", `Then ${dollars(STAKE * 2)} is yours. But go on this once.`]
          : null,
    },
    {
      ...{
        when: ({ phase, bank: b }) => phase === "look" && b.wins === 1,
        at: ["hand"],
        goes: "open",
      },
      words: ["Now both of them are in", "Look at your cards again."],
    },
    {
      ...{ when: ({ phase, bank: b }) => phase === "hold" && b.wins === 2, at: ["takes"] },
      ...{ goes: "takes", lit: ["pot"] },
      words: [
        `A 9 at once: now it is ${dollars(STAKE * 4)}!`,
        "With 8 or 9 all cards open, and nobody gets a third one. Now tap Take.",
      ],
      not: (tap) =>
        tap === "on"
          ? ["Brave!", "It is just as good as taking it, and a lot more exciting. But take it now."]
          : null,
    },
    { ...END, when: ({ phase }) => phase === "told" },
  ],
};

// ---- the squeeze

/** Player and Bank: 2 and 3 against 3 and 4. And then the third card of the Player. */
const SQUEEZED = [2, 3, 3, 4, 4] as const;
const CHIP = unitOf(DEFAULTS);
const BANK_HAS = SQUEEZED[2] + SQUEEZED[3];
const PLAYER_HAS = SQUEEZED[0] + SQUEEZED[1];
const squeezePrice = (view: View) => {
  const bet = view.squeeze.bets[0];
  const now = chancesFor(view, 0);
  return {
    win: percent(now.win),
    price: dollars(bet ? worthNow(bet, now) : 0),
    wins: dollars(bet ? (moreWins(bet, now) ?? 0) : 0),
  };
};

const squeeze: Lesson = {
  mode: "squeeze",
  crew: [0, 1],
  cards: SQUEEZED,
  steps: [
    {
      ...{ when: ({ phase }) => phase === "bet", at: ["box 0"], goes: "box 0" },
      words: [
        "Two sides: Player and Bank",
        `Which one gets closest to 9? They are just names: both win as often. Tap Player, and ${dollars(CHIP)} is on it.`,
      ],
      not: (tap) =>
        tap === "box 1" ? ["The Bank?", "Just as good. But here we take Player."] : null,
    },
    {
      ...{ when: ({ phase }) => phase === "bet", at: ["deal"], goes: "deal" },
      words: [
        "Tap Ready",
        `Win, and you get ${dollars(CHIP)} for your ${dollars(CHIP)}. Both sides get two cards, and the Bank opens first.`,
      ],
      not: (tap) =>
        tap.startsWith("box") ? ["More money?", "In the game, yes. Now tap Ready."] : null,
    },
    {
      ...{ when: ({ squeeze: s, bend }) => s.opened[1] === 2 && bend !== null, at: ["total 1"] },
      goes: "next",
      words: [`The Bank has ${BANK_HAS}`, "That is a good hand. So you need an 8 or a 9 to win."],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 0, at: ["hand"], goes: "open" },
      words: [
        "Open your first card",
        "Put your thumb on an edge, and pull until it falls open. Or tap three times.",
      ],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 1, at: ["hand"], goes: "open" },
      words: [`It is a ${SQUEEZED[0]}`, "And open the second one."],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 2, at: ["total 0"], goes: "next" },
      words: [
        `${PLAYER_HAS}: you get one more card`,
        `That is the rule, for both sides. With 5 or less you get a third card. The Bank has ${BANK_HAS}, so it gets none.`,
      ],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 2, at: ["hand"], goes: "bend", until: 3 },
      words: [
        "Now slowly. Only look at the side",
        "Pull the long side to the middle, but do not open it yet. Or tap twice.",
      ],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 2, at: ["tiles"], lit: ["hand", "take"] },
      goes: "next",
      words: (view) => [
        "Two pips: a 4 or a 5",
        `A 4 makes 9. But a 5 makes 10, and that is 0! So you win ${squeezePrice(view).win}, and your ${dollars(CHIP)} is worth ${squeezePrice(view).price}. You may take that.`,
      ],
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 2, at: ["more"], goes: "more" },
      words: (view) => [
        `Or dare: tap ${dollars(CHIP)} more`,
        `It wins ${squeezePrice(view).wins} extra. These prices change with every pip that you see, and they are always fair.`,
      ],
      not: (tap, view) =>
        tap === "take"
          ? [
              "Safe!",
              `${squeezePrice(view).price} is exactly what it is worth. But be brave this once.`,
            ]
          : null,
    },
    {
      ...{ when: ({ squeeze: s }) => s.opened[0] === 2, at: ["hand"], goes: "open" },
      words: ["And now open it", "Please, a 4!"],
    },
    {
      ...{ when: ({ phase }) => phase === "told", at: ["told"], goes: "next" },
      words: [
        `9 against ${BANK_HAS}: you win`,
        "One more thing: when a side has 8 or 9 with its first two cards, it is over at once.",
      ],
    },
    { ...END, when: ({ phase }) => phase === "told" },
  ],
};

export const LESSONS: Readonly<Record<Mode, Lesson>> = { nines, bank, squeeze };

const LONG = "None: 1 to 3. Two: 4, 5. Three: 6 to 8. Four: 9, 10";
/** All that they learned, to take along. */
export const RULES: Readonly<
  Record<Mode, readonly (readonly [when: string, what: string, why: string])[]>
> = {
  nines: [
    ["The long side", "Counts pips", LONG],
    ["A place", "Where it can be 9", "7 and 8 are good too"],
    ["The bank", "Ends on 6 to 9", "more than half of the time"],
  ],
  // The bank has seen their third card, and then a 3 or a 4 stays now and then: so not "always".
  bank: [
    ["4 or less", "Take a card", "nearly always"],
    ["5", "Read the buttons", "they say how often each wins"],
    ["6 or 7", "Stay", "nearly always too"],
    ["Go on?", "About half", "both are fair: it is about who dares"],
  ],
  squeeze: [
    ["Player or Bank", "Just as good", "both pay 1 to 1"],
    ["5 or less", "One more card", "6 and 7 stay, and 8 or 9 ends it"],
    ["The long side", "Counts pips", LONG],
  ],
};

// ---- the round itself

/** Cards come as the lesson wants them. After those it is luck, as always. */
const context = (now: number, state: () => State | null, { cards }: Lesson) => {
  const random = createRandom(7);
  return {
    now,
    random: {
      ...random,
      get state() {
        return random.state;
      },
      int(most: number) {
        // The card that is dealt now is counted already.
        const k = (state()?.dealt ?? 0) - 1;
        const next = most === 52 ? cards[k] : undefined;
        return next === undefined ? random.int(most) : cardOf(next, k);
      },
      // Whoever may doubt takes the card: that is what the story needs.
      next: () => 0.5,
    },
  };
};
/** What the others bet against your bank, this time. */
function stage(state: State, { dares, crew }: Lesson): State {
  const now = dares?.[state.bank.wins];
  if (state.phase === "dare" && now) {
    for (const k of crew.keys()) state.bank.dares[k + 1] = now[k] ?? 0;
  }
  return state;
}
/** You come in. */
export function opensLesson(lesson: Lesson, now: number): State {
  const { mode, crew, begins } = lesson;
  const config = { ...DEFAULTS, mode, end: "never", fill: 0 } as const;
  const players = [YOU, ...crew.map(nameOf)];
  // The first cards come while it is set up: so they are put right after it.
  const state = game.setup({ ...context(now, () => null, lesson), players, config });
  state.chairs = [{ player: YOU, guest: null }, ...crew.map((guest) => ({ player: null, guest }))];
  state.deadline = null;
  begins?.(state);
  if (mode === "nines") {
    const { nines: own } = state;
    own.bank = own.bank.map(({ id }, k) => ({ id, card: cardOf(lesson.cards[k] ?? 0, k) }));
    if (own.card) own.card.card = cardOf(lesson.cards[2] ?? 0, 2);
    // The others have chosen: where you do, so their squares are full with yours.
    own.places = state.chairs.map((_, s) => (s === 0 ? null : CORNER));
    state.ready = state.chairs.map((_, s) => s !== 0);
  }
  if (mode === "squeeze") {
    state.squeeze.bets = [
      null,
      { side: 0, much: CHIP, more: null, took: null },
      { side: 1, much: CHIP, more: null, took: null },
    ];
    state.ready = state.chairs.map((_, s) => s !== 0);
  }
  return state;
}
/** You do something, by the rules of the game. It throws when that is not allowed. */
export function doesInLesson(before: State, lesson: Lesson, action: Action, now: number): State {
  const state = structuredClone(before);
  game.apply(state, action, { ...context(now, () => state, lesson), actor: YOU });
  return stage(state, lesson);
}
/** The time of this phase is over. */
export function goesOnInLesson(before: State, lesson: Lesson, now: number): State {
  const state = structuredClone(before);
  game.onDeadline?.(
    state,
    context(now, () => state, lesson),
  );
  return stage(state, lesson);
}
export const seesLesson = (state: State): View => game.view(state, YOU);
export const wordsOf = ({ words }: Step, view: View): Words =>
  typeof words === "function" ? words(view) : words;
