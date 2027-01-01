// Part X13 of the refactor of Crime or Die, the first half of the cut of `play/patrol.ts`: what stands outside of its class and more than one
// piece of it needs. How to run it, and what to look at after: README.md in this folder. The pieces themselves are in `part-plans-patrol.mjs`.
//
// - `play/officer.ts`: one of them, as every file around a patrol knows them, and the guest that stands for whoever drives one of their cars.
//   Four files ask only for that one: the boats of the police, who goes in with a hose, the shots, and what a page hears of them.
// - `play/patrol/numbers.ts`: the numbers that two or more of the pieces share. The others go along with the piece that asks them.
// - `play/keptout.ts`: out of walls and cars. Who goes into a shop with a hose asks it too. It could stand in `afoot.ts`, but that one is in no
//   circle of types, and it would be.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const OFFICER = "src/play/officer";
const NUMBERS = "src/play/patrol/numbers";
const SHARED = [
  ...["FAST", "SPRINT", "TIRED", "JOG", "LOST", "SEARCHES", "FROM", "ROUNDS"],
  ...["LOOKS", "STEPS", "ROUND", "NEVER", "AWAY"],
];

export const PLAN = planOf({
  name: "X13, one officer, and the numbers of a patrol",
  moves: [
    {
      from: "src/play/patrol",
      to: OFFICER,
      about:
        "One officer of a patrol, or a soldier: what there is to know about them, on the street and in the car. And who drives one of their cars, for a town that wants to know who did it. No screen.",
      names: ["PUFF", "REST", "PATROL", "Officer", "OUTSIDE", "recruit"],
    },
    {
      from: "src/play/patrol",
      to: NUMBERS,
      about:
        "The numbers of a patrol that more than one piece of it asks: how fast they drive and run, how long they look, and when they give up. Each is a first guess, to be tuned by playing.",
      names: SHARED,
    },
    {
      from: "src/play/patrol",
      to: "src/play/keptout",
      about:
        "Who walks where they want to go, such as an officer, a soldier or somebody with a hose, is kept out of what stands there. No screen.",
      names: ["free"],
    },
  ],
  // One name of each statement is enough: `SPRINT` stands for `[SPRINT, TIRED, JOG]`.
  exports: [
    ...["PUFF", "OUTSIDE", "recruit"].map((name) => ({
      ...{
        file: OFFICER,
        name,
        why: "`patrol.ts` and its pieces make an officer and let one breathe",
      },
    })),
    ...["FAST", "SPRINT", "LOST", "LOOKS", "NEVER"].map((name) => ({
      ...{ file: NUMBERS, name, why: "`patrol.ts` and more than one of its pieces ask it" },
    })),
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
