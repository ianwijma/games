// The pieces of `room/mirror.ts` that `part-out.mjs` moves: what a guest's page holds of single features. What is in a plan: the top of
// that file. Part N3 owns this one.
//
// **What replaces a rule of the town stays in `Mirror`.** The parts of the features take those later, each into the class that a page has
// of its system: `room/pagesystems.ts`. And no piece knows `Mirror`: it gets a `ThisPage`, see `room/mirror/piece.ts`.
import { HELPERS } from "./part-others.mjs";

/** Lines that `part-out.mjs` stops at for every piece of the page: see the top of `part-others.mjs`. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "room/hear.test.ts",
    "Object.assign(all, more);",
    "what the town of the owner's device answers there, by the names in `ASKED`, and no page",
  ],
  [
    "?",
    "room/pageevents.test.ts",
    "vi.spyOn(o, name as never).mockImplementation(((...given: unknown[]) => {",
    "the names stand below it, and none of those moves",
  ],
];
const MIRROR = { from: "room/mirror.ts", of: "Mirror", self: "page", others: OTHERS };
/** Without state of their own: functions that get the page first. */
const functions = {
  ...{ ...MIRROR, as: "functions", host: { name: "ThisPage", from: "room/mirror/piece" } },
  ...{ stays: {}, outside: [], head: "" },
};

export const PLANS = {
  "mirror-events": {
    ...functions,
    to: "room/mirror/events.ts",
    about: `/**
 * What a page does with something that happened. The owner's device says that once, to everybody: see \`TownEvent\`. Whom it is for and in
 * which shop it was each page finds out by itself, and whoever did it saw it already.
 */`,
    names: ["happened", "within"],
    stays: { happened: "" },
    through: ["happened"],
    head: "  // --- What happened: see `mirror/events.ts` ---",
  },
  "mirror-decks": {
    ...functions,
    to: "room/mirror/decks.ts",
    about: `/**
 * What a message says about something on a deck, for a page where that ship is somewhere else by now.
 */`,
    names: ["deckOf", "afloat"],
  },
};
