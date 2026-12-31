// The sections of `play/town.ts` that `part-out.mjs` moves, as functions that get the `town` first. What is in a plan: the top of that file.
// Part H1 owns this one, and then each of H2 to H8 for its own sections.
//
// **What moved goes on calling the town:** `town.crush(car, hard)`, and never the function behind it. A guest's page is a `Mirror`, a
// town that replaces about a hundred of these methods by nothing, or by a report to the host. `OpenTown` of the host replaces some more,
// and the next page may replace another one. So here every name keeps its line in the class, and goes `through` the town. Only what is
// `hidden`, because nobody outside of its section can call it, becomes a function without a line.
//
// The lists and the state of a section stay fields of `Town`: half of the game reads them, and a page fills them. What is `private` and
// used by code that moved becomes visible, and the proof names it.
import { HELPERS } from "./part-others.mjs";

/** `hears` in `play/townstep.test.ts` replaces these by a name that only runs there. So they keep their line, also what is private today. */
const HEARD = ["waves", "rampsNear", "roll", "slide", "burn", "empties", "blaze", "dirty", "tell"];
/** Lines that `part-out.mjs` stops at for every section of the town: see the top of `part-others.mjs`. */
const OTHERS = [
  ...HELPERS,
  [
    "?",
    "map/towns.ts",
    "if (best) out.push({ ...best, rich });",
    "a town on the map, that is only called the same",
  ],
  [
    "?",
    "play/townstep.test.ts",
    "own[name] = (...given) => {",
    "`hears` listens to a method of the town, and `section` lets nobody hide one of those",
  ],
  [
    "?",
    "room/reports.test.ts",
    "const spy = vi.spyOn(on, name).mockReturnValue(answer);",
    "what the host calls for a report: it can only call what has a line in the class",
  ],
];

/**
 * The plan of a section. `names`: all that moves, in the order of the class. `hidden`: those of them that nobody else calls.
 * `takes`: for a method that takes one of its parameters apart, what the line in the class calls them: `{ slots: ["seat", "by"] }`.
 */
export function section({ names, hidden = [], takes = {}, others = [], ...plan }) {
  for (const name of [...hidden, ...Object.keys(takes)]) {
    if (!names.includes(name)) throw new Error(`${name} does not move`);
  }
  for (const name of hidden) {
    if (HEARD.includes(name)) throw new Error(`${name} has to keep its line: a test listens to it`);
  }
  const seen = names.filter((name) => !hidden.includes(name));
  return {
    ...{ from: "play/town.ts", of: "Town", as: "functions", self: "town" },
    ...plan,
    names,
    stays: Object.fromEntries(seen.map((n) => [n, takes[n] ? { takes: takes[n] } : ""])),
    through: seen,
    others: [...OTHERS, ...others],
  };
}

export const PLANS = {
  "town-cars": section({
    to: "play/town/cars.ts",
    about: `/**
 * Cars and boats that come loose: out of a parking space, out of the traffic, off a field, a yard, a round or a timetable. From then on
 * they are in \`town.loose\`, each with a number of its own. Also who jumps off a boat, and what of the traffic is close by. No screen.
 */`,
    names: [
      ...["number", "free", "stays", "again", "leaveAgain", "add", "remove", "unpark", "boards"],
      ...["refOf", "outOfTraffic", "batter", "derail", "tractors", "offField", "floaters"],
      ...["offRound", "offLine", "overboard", "allJump", "fallsIn", "haulers", "outOfYard"],
      "planes",
    ],
    hidden: ["add"],
    outside: ["MOST_LOOSE", "FALLS_IN", "ALL_OFF"],
    head: "  // --- Cars that come loose: see `town/cars.ts` ---",
  }),
  "town-lifting": section({
    to: "play/town/lifting.ts",
    about: `/**
 * What the hook of a crane or the fork of a truck takes: a parked car, one out of the traffic, or the top one of a pile of containers. And
 * what is below it when it comes down. No screen.
 */`,
    names: ["liftable", "unstack", "crush"],
    outside: ["overlap", "touches"],
    head: "  // --- What a hook or a fork takes: see `town/lifting.ts` ---",
  }),
  "town-trailers": section({
    to: "play/town/trailers.ts",
    about: `/**
 * Trailers: leaving one behind, backing onto one that stands there, and another kind on the same spot. Those that nobody pulls are in
 * \`town.trailers\`. No screen.
 */`,
    names: ["uncouple", "hangs", "couple", "fits"],
    outside: ["TOW"],
    head: "  // --- Trailers: see `town/trailers.ts` ---",
  }),
  "town-aboard": section({
    to: "play/town/aboard.ts",
    about: `/**
 * Who sits in a car: they get out, run from it, are pulled out by who takes it, or are shot in their seat and fall out of it. Also what is
 * done to the car itself: a garage mends it, and it gets another colour. No screen.
 */`,
    names: [
      ...["floorBeside", "joins", "letOut", "shootsInto", "fallsOut", "empties", "flee"],
      ...["board", "mend", "respray", "hasSiren", "heal", "crewed"],
    ],
    hidden: ["floorBeside", "joins", "fallsOut"],
    outside: [],
    head: "  // --- Who sits in them: see `town/aboard.ts` ---",
  }),
  "town-lawmen": section({
    to: "play/town/lawmen.ts",
    about: `/**
 * The police in the air and on the road, as the town has them: what hides somebody from their helicopter, what hits it and what comes down
 * from it, a patrol car out of nowhere, and who drives over spikes. What they think is in \`police.ts\`. No screen.
 */`,
    names: ["flying", "covered", "hitAir", "rains", "patrolCar", "spikes"],
    takes: { covered: ["who", "x", "y", "h"] },
    outside: ["CROWN"],
    heads: ["What the police put on the road"],
    head: "  // --- The police in the air and on the road: see `town/lawmen.ts` ---",
  }),
};
