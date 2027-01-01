// The sections of `traffic/people.ts` and `traffic/flow.ts` that `part-out.mjs` moves, as functions that get the `people` or the `flow`
// first. What is in a plan: the top of that file. Part Q3 owns this one.
//
// **What runs for everybody in every step stays in the class:** `move`, `walk`, `along` and `head` of the people, `drive`, `scan`, `put` and
// `extend` of the cars. All state stays there too: a guest's page fills those fields.
//
// What only the class itself called becomes a function without a line. What others call keeps its line, and what moved goes on calling that
// line: tests listen to `people.hit` and `people.alarm`.
import { HELPERS } from "./part-others.mjs";

/** The names it is called with stand in that same test: fields, and things of a list or a map. None of them is a method of the traffic. */
const HEARD = "listens to fields of a page and to its lists, and to no method of the traffic";
/** Lines that `part-out.mjs` stops at for every section here. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "draw/testview.ts",
    "if (!Object.is(Reflect.get(of, name), v)) Object.assign(of, { [name]: v });",
    "puts back numbers and words in fields of the traffic: only state, and that stays where it is",
  ],
  [
    "?",
    "room/round/hits.ts",
    "own[id] = list;",
    "the list of one player in the head of a round, by who they are, and no traffic",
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
/** A copy like that has only the fields, today too: no method was ever in it. */
const COPY = "copies the fields of the traffic of a test, and those stay. A map only reads them";
const COPIES = [
  ["?", "designer/marks.test.tsx", "...worldOf().flow,", COPY, 2],
  [
    "?",
    "designer/marks.test.tsx",
    "const flow = { ...worldOf().flow, rounds: { ships: (t: number) => (t === 7 ? ships : []) } };",
    COPY,
  ],
  [
    "?",
    "designer/marks.test.tsx",
    "const flow = { ...worldOf().flow, rounds: { ships: () => [at(5)] } };",
    COPY,
  ],
];
/** Things with the name of a method of the people, that are about something else. */
const NAMESAKES = [
  ["run", "slots/show.ts", "timer.run();", "the clock of a slot machine in `packages/wheels`"],
  ["run", "save.ts", "const run = readRun(e.run);", "a round in a save, in `packages/game`"],
  ["run", "room/game.ts", '} else if (e.k === "run") head.run = e.run;', "a round, in its head"],
  ...["shotgun", "fists"].map((arm, k) => [
    "fight",
    "designer/comfort.test.ts",
    `own.fight = { blows: ${k + 2}, armed: numberOfArm("${arm}") };`,
    "how a player fights, for a phone that shakes",
  ]),
];

/**
 * `seen`: those of the names that others call. `takes`: what the line of such a one calls its parameters, for one that takes the first of
 * them apart.
 */
const section = ({ seen, takes = {}, others = [], ...plan }) => ({
  ...{ as: "functions", through: seen, others: [...OTHERS, ...others] },
  stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
  ...plan,
});
const people = (plan) =>
  section({ from: "traffic/people.ts", of: "People", self: "people", ...plan });
const flow = (plan) =>
  section({ from: "traffic/flow.ts", of: "Flow", self: "flow", others: COPIES, ...plan });

export const PLANS = {
  "people-hurt": people({
    to: "traffic/hurting.ts",
    about: `/**
 * What people on the street do when somebody hurts or scares them: they fall, fly, run, stare, or go after who did it. \`people.ts\` calls
 * this for whoever is in such a state.
 */`,
    names: [
      ...["provoke", "reacts", "anyWay", "flails", "faces", "fight", "run", "corners", "topple"],
      ...["fly", "hit", "stagger", "minds", "panic", "alarm", "scare", "dodge"],
    ],
    seen: ["provoke", "hit", "stagger", "panic", "alarm"],
    others: NAMESAKES,
    head: "  // --- Hurt and scared: see `hurting.ts` ---",
    outside: [
      ...["GRAVITY", "HARD", "CRASH", "noticed", "HORN"],
      ...["[CHASES, LOSES]", "[BESIDE, IN_IT]", "OUTRUN", "AHEAD", "BLINDLY"],
    ],
  }),
  "people-come": people({
    to: "traffic/joining.ts",
    about: `/**
 * Somebody who was not on the pavement gets there: out of a car, off a ship, out of a door, or from where nobody sees them on their way
 * to one.
 */`,
    names: ["pair", "lands", "bursts", "reaches", "turnOff", "comes", "sends"],
    seen: ["pair", "lands", "bursts", "reaches", "turnOff", "comes", "sends"],
    takes: { reaches: ["w", "x", "y"] },
    head: "  // --- Onto the pavement, and off it to a door: see `joining.ts` ---",
    outside: [],
  }),
  "people-belong": people({
    to: "traffic/belonging.ts",
    about: `/**
 * Who belongs where: how many people a block has, which ones, and at which zebras they cross. By the seed, so everybody finds the same.
 */`,
    names: ["settle", "stroll", "expected", "zebrasOf", "populate", "enter"],
    head: "",
    seen: [],
    outside: [],
  }),
  "flow-trams": flow({
    to: "traffic/boarding.ts",
    about: `/**
 * Trams and buses that come near leave the timetable and drive for real: where they begin, over which junctions they come, and what is
 * next. How they drive is in \`flow.ts\`.
 */`,
    names: ["board", "launch", "wayOf", "layWay", "enterLeg", "join", "nextPhase"],
    head: "  // --- Trams and buses: see `boarding.ts` too ---",
    seen: [],
    outside: [],
  }),
  "flow-cars": flow({
    to: "traffic/filling.ts",
    about: `/**
 * Which cars there are: every place in a lane has one by the seed, and out of sight the number of them is kept right.
 */`,
    names: ["zoneOf", "populate", "enter", "topOf", "fill"],
    head: "",
    seen: [],
    outside: [],
  }),
  "flow-sent": flow({
    to: "traffic/sending.ts",
    about: `/**
 * Cars with a way of their own: one with a siren, a lorry that turns in at a gate, somebody who drives off from where they stood.
 */`,
    names: ["dispatch", "detour", "turnOff", "joins"],
    seen: ["dispatch", "detour", "turnOff", "joins"],
    head: "  // --- With a way of their own: see `sending.ts` ---",
    takes: { dispatch: ["name", "route"], joins: ["what", "way", "s", "then"] },
    outside: [],
  }),
};
