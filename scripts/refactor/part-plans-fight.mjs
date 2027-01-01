// The pieces of `play/fight.ts` that `part-out.mjs` moves, as functions that get the `fight` first: that of one player. What is in a plan: the top
// of that file. Part X19 owns this one.
//
// **All state stays a field of `Fight`.** A fingerprint has those fields, and the order of a step is in the class. What another piece or a test
// asks keeps its line in the class, and a piece asks that line: `fight.sight(…)`. What only its own piece or a step asks has none.
import { HELPERS } from "./part-others.mjs";

/** A test of a page listens to fields and lists by name, and to nothing that somebody does who fights. */
const HEARD = "listens to fields of a page and to its lists, and to nothing of a fight";
/** The test of these very lines: it listens to each that stays in the class, and asks that what moved comes by there. */
const EARS =
  "an ear on the lines that stay in the class, and nothing else: all of those are in `through`";
const LOAD = "what hangs on somebody's hook, in a message";
/** Lines that `part-out.mjs` stops at for every piece. */
const OTHERS = [
  ...HELPERS,
  ["?", "play/fight/lines.test.ts", "vi.spyOn(own, name).mockImplementation((...given) => {", EARS],
  ["?", "play/fight/lines.test.ts", "Object.defineProperty(fight, name, {", EARS],
  [
    "?",
    "play/fight/lines.test.ts",
    "const { get } = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(fight), name) ?? {};",
    EARS,
  ],
  [
    "?",
    "features/hitlist/round.ts",
    "own[id] = list;",
    "the hit list of one player in the head of a round, by who they are, and nobody who fights",
  ],
  [
    "?",
    "draw/testview.ts",
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic: nobody who fights is in there, and state stays where it is",
  ],
  ...["room/pagehears.test.ts", "room/pagebreaks.test.ts"].flatMap((test) => [
    ["?", test, "Object.defineProperty(o, name, {", HEARD],
    [
      "?",
      test,
      "vi.spyOn(o, name as never).mockImplementation(function (this: unknown, ...given: unknown[]) {",
      HEARD,
    ],
  ]),
  [
    "?",
    "room/pagebreaks.test.ts",
    "Object.defineProperty(o, name, { configurable: true, value: list });",
    HEARD,
  ],
];

/**
 * `seen`: those of the names that keep their line, and that what moved goes on asking there. `takes`: what the line of such a one calls its
 * parameters, for one that takes one of them apart. `more`: lines that only this one meets, because something else has the same name.
 */
const piece = ({ seen, takes = {}, more = [], ...plan }) => ({
  ...{ from: "play/fight.ts", of: "Fight", self: "fight", as: "functions", outside: [] },
  ...{ through: seen, others: [...OTHERS, ...more] },
  stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
  ...plan,
});

export const PLANS = {
  "fight-bullets": piece({
    to: "play/fight/bullets.ts",
    about: `/**
 * The bullets of somebody who fights: for every weapon how many they have, with one pocket for those that use the same ones. What they came in
 * with, a gun they get, a box, and the cheat with which nothing runs out. What is in their hands is in \`fight.ts\`. No screen.
 */`,
    names: ["wear", "pocket", "put", "never", "load", "give", "refill"],
    seen: ["wear", "put", "never", "give", "refill"],
    head: "  // --- Bullets: see `fight/bullets.ts` ---",
    more: [
      ["load", "room/wire/player.ts", "near.load = load?.id ?? 0;", LOAD],
      [
        ...["load", "room/wire/player.ts"],
        ...["[near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];", LOAD],
      ],
    ],
  }),
  "fight-trigger": piece({
    to: "play/fight/trigger.ts",
    about: `/**
 * When a blow or a shot begins: as long as they hold the button, for every tap, when they let go of what they throw, and out of a tank once its
 * turret points there. What it does where it lands is in the files beside this one. No screen.
 */`,
    names: ["shooting", "mans", "winding", "throwsTo", "begin"],
    seen: [],
    head: "  // --- The button: see `fight/trigger.ts` ---",
    outside: ["LATE", "TURRET"],
  }),
  "fight-around": piece({
    to: "play/fight/around.ts",
    about: `/**
 * Who is there to hit for somebody who fights, on the street, in a shop, in a station and through a window, and whom they mean: who stands in
 * front of them when they do not aim, and who is closest to where a thumb points. Nothing in here changes anything. No screen.
 */`,
    names: ["mates", "rivals", "outdoors", "rim", "folk", "targets", "facing", "helped"],
    seen: ["mates", "rivals", "outdoors", "rim", "folk", "targets", "facing", "helped"],
    head: "  // --- Who is there, and whom they mean: see `fight/around.ts` ---",
    outside: ["STANDS", "Somebody", "AHEAD"],
  }),
  "fight-hitting": piece({
    to: "play/fight/hitting.ts",
    about: `/**
 * What a blow does: fists and a bat on people, a car, and what stands there. What a bullet and a flame share with that is in here too: who gets
 * hurt, what breaks in a shop, and who of all who are there is in reach. And a blow or a flame of somebody else on whoever this is. No screen.
 */`,
    names: ["harm", "smashes", "wreck", "among", "land", "beats", "scalded", "beaten"],
    seen: ["harm", "smashes", "wreck", "among", "scalded", "beaten"],
    takes: { harm: ["who", "much", "blow"], smashes: ["from", "dir", "panes"] },
    head: "  // --- What it lands on: see `fight/hitting.ts` ---",
    heads: ["Fists and a bat"],
    more: [
      [
        ...["land", "score/land.ts"],
        "spots: [...new Set(tops.filter((t) => t.part > 0.4).map((t) => t.land.island))],",
        "an island in the score of a map",
      ],
    ],
  }),
  "fight-shooting": piece({
    to: "play/fight/shooting.ts",
    about: `/**
 * A shot with bullets: which way each of them goes, what it does to what it meets, who hears it, and what others see of it. The dice are a row
 * of their own for everybody who fights, one throw for each bullet. How a bullet flies is in \`shots.ts\` and \`ways.ts\`. No screen.
 */`,
    names: ["seen", "ways", "trail", "shoot", "upTo", "bang"],
    seen: ["seen", "shoot", "upTo", "bang"],
    takes: { upTo: ["from", "reach"] },
    head: "  // --- Bullets on their way: see `fight/shooting.ts` ---",
    outside: ["isSomebody"],
  }),
  "fight-sending": piece({
    to: "play/fight/sending.ts",
    about: `/**
 * What leaves their hands and flies on by itself, such as a rocket or a bottle, and the flame of a flamethrower. What happens once it flies is
 * in \`shells.ts\`. No screen.
 */`,
    names: ["send", "spew"],
    seen: ["send"],
    takes: { send: ["blow"] },
    head: "  // --- What flies out of their hands, and a flame: see `fight/sending.ts` ---",
  }),
};
