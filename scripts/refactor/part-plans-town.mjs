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

export const PLANS = {};
