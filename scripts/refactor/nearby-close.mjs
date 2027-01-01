// Part Q5 of the refactor of Crime or Die: what `play/nearby.ts` and the two files that are cut out of it all need goes to a small file, or
// they would take values from each other in a circle. The two files themselves: `part-plans-nearby.mjs`.
//
//   node scripts/refactor/nearby-close.mjs                 makes the move
//   node scripts/refactor/nearby-close.mjs --verify <ref>  proves that since that commit the code only moved
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const why = "It was private, and the sections of `Stands` in other files use it.";

await run(
  planOf({
    name: "Q5, what the files of nearby share",
    moves: [
      {
        from: "src/play/nearby",
        to: "src/play/nearby/close",
        about:
          "How far anybody looks round a spot, and what a building is called: `nearby.ts` and the files beside this one share it.",
        names: ["CLOSE", "STILL", "STRIP", "idOf"],
      },
    ],
    exports: ["STILL", "idOf"].map((name) => ({ file: "src/play/nearby/close", name, why })),
  }),
);
