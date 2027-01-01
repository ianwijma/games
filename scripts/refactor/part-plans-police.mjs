// The pieces of `play/police.ts` that `part-out.mjs` moves, as functions that get the `police` first: those of one town. What is in a plan: the
// top of that file. Part X13 owns this one.
//
// **Everything the police remember stays a field of `Police`,** because a fingerprint has those fields. What somebody outside calls keeps its
// line in the class, and what moved goes on calling that line: tests put something in the place of `accuse`, `sends`, `holds`, `sees` and
// `watches`. What only the class and other pieces call is a function that they take from each other.
//
// **They move in this order,** so a piece only takes from one that went before it: inside, sees, calls, goes, aims, crimes, looks, arrests.
import { OTHERS as PATROL } from "./part-plans-patrol.mjs";

const PIECES = {
  from: "play/police.ts",
  of: "Police",
  self: "police",
  as: "functions",
  // The class is in `police.ts`, and that one takes every piece: so a piece knows it by what is in here.
  host: { name: "Office", from: "play/police/office" },
};
/** Lines that `part-out.mjs` stops at for every piece. */
const OTHERS = [
  ...PATROL,
  [
    "?",
    "play/police.ts",
    "Object.assign(this, kinds);",
    "puts each kind of police in its own field, `blocks` to `army`, when they are made: nothing that moves is called that",
  ],
];

/**
 * `seen`: those of the names that keep their line. `takes`: what the line of such a one calls its parameters, for one that takes one of them
 * apart.
 */
const piece = ({ seen, takes = {}, others = [], ...plan }) => ({
  ...PIECES,
  ...{ through: seen, others: [...OTHERS, ...others] },
  stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
  ...plan,
});

export const PLANS = {
  "police-inside": piece({
    to: "play/police/premises.ts",
    about: `/**
 * Where the police can go in after somebody: which shops and stations, whether one of them sees somebody in there, and for how many there is
 * room. How such a place is for them, such as where its doors are, is in \`floor.ts\` and \`stationfloor.ts\`. No screen.
 */`,
    names: ["stationOf", "floorOf", "inDen", "watches", "hasRoom"],
    // Nothing but tests calls `floorOf` from outside: they ask it where somebody is.
    seen: ["floorOf", "watches", "hasRoom"],
    takes: { floorOf: ["who"], watches: ["floor", "w", "who"], hasRoom: ["file"] },
    head: "  // --- In a shop or a station: see `police/premises.ts` ---",
    outside: ["DIGS"],
  }),
  "police-sees": piece({
    to: "play/police/eyes.ts",
    about: `/**
 * Who of the police can see something now, and what stands in between: from how far, in which direction, in the dark, down in a channel, through
 * the window of a shop and in a bin. And whether they know somebody from afar. No screen.
 */`,
    names: ["bareIn", "recognises", "eyes", "spies", "hides", "sees", "clear"],
    seen: ["recognises", "hides", "sees", "clear"],
    at: "recognises",
    head: "  // --- Seeing: see `police/eyes.ts` ---",
    // `const eyes = this.eyes()` would ask itself.
    named: { eyes: "allEyes" },
    outside: ["BELOW"],
    others: [
      ["eyes", "room/wire/casino.ts", "gambling.eyes = watched;", "the cameras of a casino"],
    ],
  }),
  "police-calls": piece({
    to: "play/police/calls.ts",
    about: `/**
 * Somebody calls the police: who on the street does that and how long it takes, who ran out of a shop, who was told to by who works in one, and
 * where a car has to go then. Who stops them in time stops the call. No screen.
 */`,
    names: ["witness", "ranOut", "phones", "reported", "heldUp", "seeks"],
    seen: ["ranOut", "reported", "heldUp"],
    takes: { reported: ["place", "heavy"] },
    head: "  // --- Somebody calls: see `police/calls.ts` ---",
    outside: ["QUIET", "HURRY", "SAME", "HELD", "NOT_THEM"],
  }),
  "police-goes": piece({
    to: "play/police/sending.ts",
    about: `/**
 * Who of the police goes where: how many cars for whom, which one is close already, who walks there, who comes from out of sight, and who comes
 * out of a station after somebody. Which car comes at which heat says \`policecars.ts\`. No screen.
 */`,
    names: ["sends", "alerts", "hears", "joins", "dispatch", "raided", "follows", "comeOut"],
    seen: ["sends", "dispatch", "raided"],
    takes: { dispatch: ["to", "name"] },
    head: "  // --- Who goes where: see `police/sending.ts` ---",
    outside: ["JOINS", "WALKS_TO"],
    others: [
      ...["play/patrolsteps.test.ts", "play/patrolwheel.test.ts"].map((test) => [
        "follows",
        test,
        'const follows = vi.spyOn(inner, "follows").mockReturnValue({ ...HANDS_OFF, gas: 0.11 });',
        "that of one patrol car",
      ]),
      [
        "follows",
        "room/pagesystems.test.ts",
        "...{ follows() {}, forgets() {}, overnight() {} },",
        "a system of a page that the test makes up",
      ],
    ],
  }),
  "police-aims": piece({
    to: "play/police/aims.ts",
    about: `/**
 * At whom the police shoot and how well, and who of them drives into a car. An officer, a patrol car, a boat and the army all ask it here, so they
 * take turns. No screen.
 */`,
    names: ["fires", "targetFor", "rams", "rammed"],
    seen: ["fires", "targetFor", "rams", "rammed"],
    head: "  // --- With a gun, or with their car: see `police/aims.ts` ---",
    outside: ["TURN"],
  }),
  "police-crimes": piece({
    to: "play/police/crimes.ts",
    about: `/**
 * What somebody does wrong, and how much the police want them for it: whether anybody saw it, how it adds up, and what becomes worse when they
 * hit one of them or take one of their cars. And how somebody is no longer known. No screen.
 */`,
    names: [
      ...["crime", "bares", "accuse", "provoked", "enraged", "handed", "stolen", "forgets"],
      "forgetsLooks",
    ],
    seen: [
      ...["crime", "bares", "accuse", "provoked", "enraged", "handed", "stolen", "forgets"],
      "forgetsLooks",
    ],
    head: "  // --- What somebody does wrong: see `police/crimes.ts` ---",
    outside: ["FIRST_STRIP"],
  }),
  "police-looks": piece({
    to: "play/police/search.ts",
    about: `/**
 * Whom the police look for: whether they see them now, where they look when they do not, when they give up, and what somebody earns who lasts.
 * Every look, so ten times a second. No screen.
 */`,
    names: ["search", "pays", "patience", "lost", "clears", "forgives"],
    seen: ["forgives"],
    head: "  // --- Whom they look for: see `police/search.ts` ---",
    outside: [],
    others: [
      "if (opts.ended && gameOver) gameOver.lost = true;",
      "gameOver.lost = true;",
      "if (gameOver && gameOver.runId === bound.runId && !gameOver.landed) gameOver.lost = true;",
    ].map((line) => ["lost", "world-controller.ts", line, "the end of a round"]),
  }),
  "police-arrests": piece({
    to: "play/police/arrest.ts",
    about: `/**
 * Whether an officer has somebody, a bit more with every look, and where they go then: in the back of a car, or straight to a cell. And when they
 * get out of that again. No screen.
 */`,
    names: ["holds", "arrests", "jails", "frees"],
    seen: ["holds", "jails", "frees"],
    head: "  // --- The arrest: see `police/arrest.ts` ---",
    outside: ["SEATS"],
  }),
};
