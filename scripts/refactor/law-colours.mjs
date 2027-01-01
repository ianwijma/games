// Part X14 of the refactor of Crime or Die: the helicopters go out of `draw/law.ts` into a file of their own, and the colours that they
// share with the police and the army into a small one. How to run it, and what the proof looks at: README.md in this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const LAW = "src/draw/law";
const COLOURS = "src/draw/lawcolours";

export const PLAN = planOf({
  name: "X14, the helicopters out of the drawing of the police",
  moves: [
    {
      from: LAW,
      to: COLOURS,
      about: "The colours that the police, the army and their helicopters have in common.",
      names: ["RED", "BLUE", "LAW", "ARMED", "RUBBER", "STEEL", "AMBER"],
    },
    {
      from: LAW,
      to: "src/draw/helicopters",
      about:
        "The helicopter of the police and that of the army: its light, its gun, and how it comes down.",
      names: [
        ...["HULL", "PANE", "WHITE", "PALE", "drawLight", "patrols"],
        ...["OLIVE", "MOSS", "KHAKI", "SMOKED", "gunship", "drawGun", "drawChopper"],
      ],
    },
  ],
  exports: [
    {
      file: COLOURS,
      name: "RED",
      why: "Both the lights of a car and the lamps of a helicopter have it",
    },
  ],
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
