// The save of `room/city.ts`, that `part-out.mjs` moves as functions that get the city first. What is in a plan: the top of that file.
// Part N2 owns this one.
import { HELPERS } from "./part-others.mjs";

export const PLANS = {
  "city-save": {
    from: "room/city.ts",
    of: "LiveCity",
    as: "functions",
    to: "room/saving.ts",
    about: `/**
 * Puts a city into a save, and goes on from one. What is in a save, and the check of one that comes in: \`saved.ts\`.
 */`,
    names: ["save", "load"],
    named: { save: "saveOf", load: "loadInto" },
    outside: ["MOST_GONE", "isTrailer", "savedCar"],
    stays: { save: "", load: { takes: ["world"] } },
    head: "  // --- A save: see `saving.ts` ---",
    others: HELPERS,
  },
};
