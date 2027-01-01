// Part Q4 of the refactor of Crime or Die: the holes that you see from the street go out of `draw/room/broken.ts`. Part X23 takes that file
// along as a whole. It could not take the function alone: that needs three things of the file that it would leave, and a move refuses that.
//
// For the same reason it goes the other way round, in two steps: first all that stays goes out, and the file with the holes gets its new
// name. Then what went out gets the old name back.
//
//   node scripts/refactor/draw-holes.mjs out            and then `back`, each a commit of its own
//   node scripts/refactor/draw-holes.mjs out --verify <ref>
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const ROOM = "src/draw/room";
const STEPS = {
  out: {
    name: "Q4, the holes in the front of a building",
    files: [[`${ROOM}/broken`, `${ROOM}/holes`]],
    moves: [
      {
        from: `${ROOM}/broken`,
        to: `${ROOM}/left`,
        about: "What is left of a piece of a building: rubble and pieces of glass.",
        names: ["BITS", "ASH", "rubble", "PANE", "shards"],
      },
    ],
  },
  back: {
    name: "Q4, what is left of a piece gets its old name back",
    files: [[`${ROOM}/left`, `${ROOM}/broken`]],
  },
};

const [step] = process.argv.splice(2, 1);
if (!STEPS[step]) throw new Error(`Which one? There is: ${Object.keys(STEPS).join(", ")}`);
await run(planOf(STEPS[step]));
