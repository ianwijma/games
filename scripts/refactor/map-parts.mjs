// Part Q2 of the refactor of Crime or Die: the big files of `map/` go out in parts, one step for each. Whole statements only, with the move
// and the proof of `shared/`.
//
//   node scripts/refactor/map-parts.mjs <step>                 makes the move. A second time it writes nothing
//   node scripts/refactor/map-parts.mjs <step> --dry           only says what it would do
//   node scripts/refactor/map-parts.mjs <step> --verify <ref>  proves that since that commit the code only moved: see `shared/run.mjs`
//                                                              `--also <file>`: what else changed, and is read by hand
//
// The proof says that the code is the same. That the cities are is for `same-cities.mjs`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

/** What was private, and another file needs it now. */
const shown = (file, names, why) => names.map((name) => ({ file, name, why }));

const AIR = "src/map/airplans";
/** One plan of an airport, in a file of its own. */
const airport = (file, about, names) => ({ from: AIR, to: `${AIR}/${file}`, about, names });

export const STEPS = {
  airplans: {
    name: "Q2, the plans of the airports",
    moves: [
      // The types went to `airplans/kinds.ts` by hand before this: the shared move cannot give a file its first import.
      airport("airfield", "A grass airfield for small planes.", ["AIRFIELD"]),
      airport("strip", "One runway with a curved terminal, and the same again for a small town.", [
        "STEP",
        "ring",
        "steps",
        "STRIP_ROAD",
        "STRIP",
        "SHORT_STRIP",
      ]),
      airport("crossed", "Two runways that cross.", ["CROSSED"]),
      airport("sea", "An airport with its runway in the sea.", ["SEA"]),
      airport("hub", "The big hub, and an even bigger one on the same ground.", ["HUB", "BIG_HUB"]),
    ],
    exports: [
      ...["airfield AIRFIELD", "strip STRIP", "strip SHORT_STRIP", "crossed CROSSED"],
      ...["sea SEA", "hub HUB", "hub BIG_HUB"],
    ].flatMap((one) => {
      const [file, name] = one.split(" ");
      return shown(`${AIR}/${file}`, [name], "It was private, and the list of all plans stays.");
    }),
    edits: [
      {
        file: AIR,
        in: "top",
        was: "six plans, drawn by hand after 80 real ones. Only numbers, no code.",
        is: "seven plans in `airplans/`, drawn by hand after 80 real ones. Only numbers, no code.",
        why: "Where they went. There were seven already.",
      },
    ],
  },
};

const [, , name] = process.argv;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!STEPS[name]) throw new Error(`Which one? There is: ${Object.keys(STEPS).join(", ")}`);
  // `run` reads what stands behind it.
  process.argv.splice(2, 1);
  await run(planOf(STEPS[name]));
}
