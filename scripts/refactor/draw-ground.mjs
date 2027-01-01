// Part Q4 of the refactor of Crime or Die: the coast and the roads go out of `draw/ground.ts`, and the triangles that all of it is made of.
//
//   node scripts/refactor/draw-ground.mjs                 makes the move. `--verify <ref>` proves it: see `shared/run.mjs`
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const GROUND = "src/draw/ground";

await run(
  planOf({
    name: "Q4, the coast and the roads",
    moves: [
      {
        from: GROUND,
        to: `${GROUND}/triangles`,
        about: "How a flat piece of ground becomes triangles, also where it lies over a hill.",
        names: [
          ...["NO_ZONE", "POINT", "triangle", "isRound", "HILL_STEP", "drape", "fill"],
          ...["trianglesOf", "quad"],
        ],
      },
      {
        from: GROUND,
        to: `${GROUND}/coast`,
        about: "The edge of an island as triangles: beach, quay, cliff and shallow water.",
        names: ["PROMENADE", "minus", "SHORE_LOOK", "coastMesh"],
      },
      {
        from: GROUND,
        to: `${GROUND}/roads`,
        about: "The lines on the roads, on the crossings and on the road along the coast.",
        names: [
          ...["LINE_POINT", "middles", "OVER", "roadTiles", "crossingLines", "bankLines"],
          "coastRoadMesh",
        ],
      },
    ],
  }),
);
