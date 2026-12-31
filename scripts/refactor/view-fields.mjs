// Part S3 of the refactor of Crime or Die, its first step: how each kind of list lies on the graphics card goes from `draw/view.ts` to a
// small file. The pieces of the view that move out next all need some of these. How to run it, and what to look at after: README.md in
// this folder.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const [VIEW, FIELDS] = ["src/draw/view", "src/draw/viewfields"];
const NAMES = [
  ...["GROUND_FIELDS", "ROAD_FIELDS", "BOX_FIELDS", "BUILDING_FIELDS", "SQUARE_FIELDS"],
  ...["SPRITE_FIELDS", "SOLID_FIELDS", "TILTED_FIELDS", "SPORT_FIELDS", "GLOW_FIELDS"],
  ...["SIGN_FIELDS", "GLOW_BYTES"],
];

export const PLAN = planOf({
  name: "S3, the fields of the lists",
  moves: [
    {
      from: VIEW,
      to: FIELDS,
      about:
        "How each kind of list that a view draws lies on the graphics card. `place` is the `location` in `shaders.ts`.",
      names: NAMES,
    },
  ],
  exports: NAMES.map((name) => ({ file: FIELDS, name, why: "the view takes it from here now" })),
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
