// The pieces of `play/patrol.ts` that `part-out.mjs` moves, as functions that get the `unit` first: one patrol car with its officers. What is
// in a plan: the top of that file. Part X13 owns this one.
//
// **Everything a patrol remembers stays a field of `Patrol`.** The army drives in the same class, and a fingerprint has those fields. What
// another piece, the class itself or the army calls keeps its line in the class, and what moved goes on calling that line: tests listen to
// `unit.follows`, `strolls`, `taken` and `leaveCar`. What only its own piece calls has no line.
import { HELPERS } from "./part-others.mjs";

/** A test of a page listens to fields and lists by name, and to no method of a patrol: a page has no patrols. */
const HEARD = "listens to fields of a page and to its lists, and to no method of a patrol";
/** Lines that `part-out.mjs` stops at for every piece. Those of the police meet them too. */
export const OTHERS = [
  ...HELPERS,
  [
    "?",
    "draw/testview.ts",
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic: no patrol is in there, and state stays where it is",
  ],
  [
    "?",
    "room/round/hits.ts",
    "own[id] = list;",
    "the list of one player in the head of a round, by who they are, and no patrol",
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
const ABOARD = [
  "?",
  "play/town/aboard.ts",
  'const unit = own && "shotAt" in own ? own : null;',
  "asks only for `shotAt`, and that one stays in the class",
];

/**
 * `seen`: those of the names that keep their line. `takes`: what the line of such a one calls its parameters, for one that takes one of them
 * apart.
 */
const piece = ({ seen, takes = {}, ...plan }) => ({
  ...{ from: "play/patrol.ts", of: "Patrol", self: "unit", as: "functions" },
  ...{ through: seen, others: [...OTHERS, ABOARD] },
  stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
  ...plan,
});

export const PLANS = {
  "patrol-foot": piece({
    to: "play/patrol/onfoot.ts",
    about: `/**
 * The officers of a patrol on their feet in the street, or soldiers: what each of them does first, whom they run after and for how long, where
 * they look around, and how they get past what stands in between. Every look, so ten times a second. In a shop: \`inside.ts\`. No screen.
 */`,
    names: [
      ...["walks", "nears", "hunts", "sprints", "guards", "wanders", "runs", "breathes"],
      ...["returns", "goes"],
    ],
    seen: ["walks", "sprints", "breathes", "returns", "goes"],
    head: "  // --- On foot: see `patrol/onfoot.ts` ---",
    outside: ["POSTED", "LEASH", "STROLL", "ON_FOOT"],
  }),
  "patrol-inside": piece({
    to: "play/patrol/inside.ts",
    about: `/**
 * The officers of a patrol in a shop or a station: in after somebody, looking for who is not in sight, and out on the street again. How a place
 * is for them, such as where its doors are, is in \`floor.ts\` and \`stationfloor.ts\`. No screen.
 */`,
    names: ["enters", "steps", "indoors", "through"],
    seen: ["enters", "steps", "indoors"],
    takes: { steps: ["o", "w", "to"] },
    head: "  // --- In a shop or a station: see `patrol/inside.ts` ---",
    outside: ["PEEKS", "[INDOORS, THINKS]", "[STAIR, ACROSS]"],
  }),
  "patrol-shoots": piece({
    to: "play/patrol/shooting.ts",
    about: `/**
 * How the officers of a patrol shoot, and soldiers: on their feet, past each other into a shop, and out of the window of their car. At whom
 * says \`police.ts\`, and with what \`army.ts\`. No screen.
 */`,
    names: ["shoots", "makesRoom", "leansOut"],
    seen: ["shoots", "leansOut"],
    head: "  // --- With a gun: see `patrol/shooting.ts` ---",
    outside: ["ELBOWS", "ROCKET", "BESIDE"],
  }),
  "patrol-drives": piece({
    to: "play/patrol/driving.ts",
    about: `/**
 * At the wheel of a patrol car: where its driver steers to and how fast, when they stop and everybody gets out, and which way they take. The
 * police and the army share this, each with a distance of their own. What the hands do is in \`chase.ts\`. No screen.
 */`,
    names: ["taken", "drives", "follows", "strolls"],
    seen: ["taken", "drives", "follows", "strolls"],
    head: "  // --- At the wheel: see `patrol/driving.ts` ---",
    outside: ["[RAMS, RUN_UP]", "ASIDE", "[OUT_CAR, OUT_FOOT]"],
  }),
};
