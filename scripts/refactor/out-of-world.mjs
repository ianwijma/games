// Part X7 of the refactor of Crime or Die: what somebody wants goes out of `play/world.ts` to a file of its own, and nobody takes the cars,
// the effects and the keys through that file any more. `world.ts` still handed those on from before part U1.
//
//   node scripts/refactor/out-of-world.mjs --dry             only says what it would do
//   node scripts/refactor/out-of-world.mjs                   writes, and then the formatter on what it names
//   node scripts/refactor/out-of-world.mjs --verify <ref>    proves that only imports and `Wish` moved since that commit
//
// The lines in `world.ts` that handed those on go by hand, in a commit after it: the proof counts them as they were.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const WORLD = "src/play/world";

export const PLAN = planOf({
  name: "X7, out of world.ts",
  moves: [
    {
      from: WORLD,
      to: "src/play/wish",
      about:
        "What somebody wants in one step: how they steer, walk and aim, and which keys they hold. The page makes it out of fingers, keys or a controller, and `World.move` does it.",
      names: ["Wish"],
    },
  ],
  // No file begins like this, so it counts for all of them.
  barrel: { file: WORLD, keeps: "-" },
});

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) run(PLAN);
