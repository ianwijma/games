// Part Q4 of the refactor of Crime or Die: the holes that you see from the street go out of `draw/room/broken.ts`. Part X23 takes that file
// along as a whole. It could not take the function alone: that needs three things of the file that it would leave.
//
//   node scripts/refactor/draw-holes.mjs                 makes the move. `--verify <ref>` proves it: see `shared/run.mjs`
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

await run(
  planOf({
    name: "Q4, the holes in the front of a building",
    moves: [
      {
        from: "src/draw/room/broken",
        to: "src/draw/room/holes",
        about: "The holes in the front of a building, as you see them from the street.",
        names: ["drawHoles"],
      },
    ],
  }),
);
