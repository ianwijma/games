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
    others: [
      ...HELPERS,
      [
        "save",
        "feedback/context.tsx",
        "else files.save = save;",
        "the file with a save in a report of a player, and no city",
      ],
      [
        "load",
        "room/wire/player.ts",
        "[near.car, near.along, near.load] = [r.u16(), r.u16(), r.u16()];",
        "what hangs on somebody's crane, in the message for a page",
      ],
      ["load", "room/city.ts", "load: load?.id ?? 0,", "the same, where that message is made"],
      [
        "?",
        "room/hear.test.ts",
        "Object.assign(all, more);",
        "what the town of a test answers, by the names in `ASKED` there, and no city",
      ],
      [
        "?",
        "scenes/kit.ts",
        'if (!("round" in room.live))',
        "asks for one name that is not of the city, and both stay there",
      ],
    ],
  },
};
