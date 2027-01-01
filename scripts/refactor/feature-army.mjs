// Part X15 of the refactor of Crime or Die: the army goes to its folder, with its tank and its tests, all layers in one run. How to run it,
// and what to look at after: README.md in this folder. What a feature is, and what stays where it is:
// docs/crime-or-die/refactor/moving-a-feature.md.
//
// What many files ask about a soldier or a tank stays in `play/army.ts`. The numbers that only the army itself asks go along.
//
// By hand, in the commits after it: the paths in comments, `structure.json`, `test-times.json` and the documents, which the run lists.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const HOME = "src/features/army";

export const PLAN = planOf({
  name: "X15, the army",
  files: [
    ["src/play/armyrules", `${HOME}/rules`],
    ["src/play/turret", `${HOME}/rules-turret`],
    ["src/draw/lasers", `${HOME}/draw`],
    ["src/draw/mapmarks/army", `${HOME}/marks`],
    // The tests, and their helper: a carrier with its squad.
    ["src/play/testsquad", `${HOME}/testsquad`],
    ["src/play/armysteps.test", `${HOME}/rules.test`],
    ["src/play/turret.test", `${HOME}/rules-turret.test`],
    ["src/draw/lasers.test", `${HOME}/draw.test`],
    // Whole fights in a real street, and about more than one layer.
    ["src/play/army.test", `${HOME}/squads.test`],
    ["src/play/tanks.test", `${HOME}/tanks.test`],
  ],
  moves: [
    {
      from: "src/play/turret",
      to: `${HOME}/types`,
      about:
        "What a patrol knows of the army: the gun that it has, which only turns when it came in a tank.",
      names: ["Gun"],
    },
    {
      from: "src/play/army",
      to: `${HOME}/rules-numbers`,
      about:
        "The numbers that only the army itself asks: who sits in a carrier, how many come and when, and from how far. All are first guesses.",
      names: [
        ...["SQUAD", "CARRIER", "NEXT_SQUAD", "TANKS", "FIRST_TANK", "NEXT_TANK"],
        ...["STANDS_OFF", "ROLLS", "CALLED", "MENDS", "WAR_ZONE"],
      ],
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
