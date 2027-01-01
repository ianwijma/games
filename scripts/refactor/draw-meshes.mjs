// Part Q4 of the refactor of Crime or Die: the ways into a building go out of `draw/meshes.ts`.
//
//   node scripts/refactor/draw-meshes.mjs                 makes the move. `--verify <ref>` proves it: see `shared/run.mjs`
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const MESHES = "src/draw/meshes";
const DOORWAYS = `${MESHES}/doorways`;
const CALLED = [
  ...["shopFront", "wayIn", "hotelDoorway", "bankDoorways", "warehouseDoors", "civicDoorways"],
  ...["canopy", "mallDoors"],
];

await run(
  planOf({
    name: "Q4, the ways into a building",
    moves: [
      {
        from: MESHES,
        to: DOORWAYS,
        about: "The ways into a building, as you see them from the street.",
        names: [
          ...["shopFront", "wayIn", "hotelDoorway", "bankDoorways", "warehouseDoors"],
          ...["civicDoorways", "along", "steelDoors", "CANOPY", "canopy", "mallDoors"],
          ...["entrance", "CARPET"],
        ],
      },
    ],
    exports: CALLED.map((name) => ({
      file: DOORWAYS,
      name,
      why: "`layPatch` is in another file now.",
    })),
  }),
);
