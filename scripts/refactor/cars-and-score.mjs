// Part Q5 of the refactor of Crime or Die: `drive/vehicles.ts` and `score/score.ts` go out in parts. Whole statements only, with the move and
// the proof of `shared/`.
//
//   node scripts/refactor/cars-and-score.mjs <vehicles | score>                 makes the move. A second time it writes nothing
//   node scripts/refactor/cars-and-score.mjs <vehicles | score> --verify <ref>  proves that since that commit the code only moved
//
// Of the vehicles the proof is about the run as it comes out of this program. After it `vehicles.ts` hands on what over a hundred files take
// from it, by hand, and those files go back to how they were.
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const CARS = "src/drive/vehicles";
const SCORE = "src/score/score";

/** What was private, and another file needs it now. */
const shown = (file, names, why) => names.map((name) => ({ file, name, why }));
const part = (from, to, about, names) => ({ from, to, about, names });

const STEPS = {
  vehicles: {
    name: "Q5, the vehicles",
    moves: [
      part(
        CARS,
        `${CARS}/drives`,
        "How every vehicle drives. The numbers come from research 28 and 29.",
        [...["Drive", "drive", "floats", "DRIVES"]],
      ),
      part(
        CARS,
        `${CARS}/kind`,
        "What a vehicle is: its family, its size and its colours, and what makes one. And the trailers.",
        [
          ...["Rgb", "C", "ColourName", "FAMILIES", "Family", "Vehicle", "make", "TRAILERS"],
          ...["TrailerName", "HITCH"],
        ],
      ),
      part(
        CARS,
        `${CARS}/cars`,
        "The cars of `VEHICLES`, in `drive/vehicles.ts`. The order counts: read there why nobody can add one.",
        ["TOWN", "RICH", "CARS"],
      ),
      part(
        CARS,
        `${CARS}/working`,
        "What works for its living, of `VEHICLES` in `drive/vehicles.ts`. The order counts: read there why nobody can add one.",
        ["LAND", "WORKING"],
      ),
      part(
        CARS,
        `${CARS}/biketotank`,
        "The mixed end of `VEHICLES`, in `drive/vehicles.ts`, from a scooter to a tank. The order counts: read there why nobody can add one.",
        ["BIKE_TO_TANK"],
      ),
      part(
        CARS,
        `${CARS}/boats`,
        "Everything that floats. Each list is a group of `FLEET` in `drive/vehicles.ts`, and the order counts.",
        ["FLOATS", "SHIPS", "LOUD", "RACERS", "YACHTS", "FERRIES"],
      ),
    ],
    exports: [
      ...shown(`${CARS}/kind`, ["ColourName", "make"], "The lists are in other files."),
      ...shown(`${CARS}/cars`, ["CARS"], "`VEHICLES` joins them."),
      ...shown(`${CARS}/working`, ["WORKING"], "`VEHICLES` joins them."),
      ...shown(`${CARS}/biketotank`, ["BIKE_TO_TANK"], "`VEHICLES` joins them."),
    ],
  },
  score: {
    name: "Q5, how good a map is",
    moves: [
      part(
        SCORE,
        "src/score/common",
        "What every check of a map is, and what it needs of an island.",
        [
          ...[
            "Spot",
            "Check",
            "Score",
            "round",
            "hypot",
            "min",
            "max",
            "abs",
            "percent",
            "mean",
            "median",
          ],
          ...["within", "far", "nearest", "Land", "EMPTY", "landOf", "at", "Finding", "apart"],
        ],
      ),
      part(SCORE, "src/score/musts", "What a map must have, or it is no good.", [
        ...["whole", "joined", "zones", "rivers", "basics"],
      ]),
      part(SCORE, "src/score/roads", "How good the roads of a map are to drive on.", [
        ...["detours", "PACE", "junctions", "sidesOf", "straights", "corners", "order", "waysOut"],
      ]),
      part(SCORE, "src/score/land", "How good the land, its zones and its buildings are.", [
        ...["shares", "riverNear", "richView", "deadZones", "toEdge", "repeats", "landmarks"],
      ]),
      part(SCORE, "src/score/places", "How far everything is, and how long a trip takes.", [
        ...["closestTo", "speedOn", "reach", "trips"],
      ]),
    ],
    exports: [
      ...shown(
        "src/score/common",
        // `round` is one statement with `hypot`, `min`, `max` and `abs`.
        ["round", "percent", "mean", "median", "far", "nearest", "Land", "EMPTY", "landOf", "at"],
        "The checks are in other files.",
      ),
      ...shown("src/score/common", ["Finding", "apart"], "The checks are in other files."),
      ...shown(
        "src/score/musts",
        ["whole", "joined", "zones", "rivers", "basics"],
        "`scoreMap` asks it.",
      ),
      ...shown(
        "src/score/roads",
        ["detours", "junctions", "straights", "corners", "order", "waysOut"],
        "`scoreMap` asks it.",
      ),
      ...shown(
        "src/score/land",
        ["shares", "riverNear", "richView", "deadZones", "repeats", "landmarks"],
        "`scoreMap` asks it.",
      ),
      ...shown("src/score/places", ["reach", "trips"], "`scoreMap` asks it."),
    ],
  },
};

const [, , step] = process.argv;
if (!STEPS[step]) throw new Error(`Which one? There is: ${Object.keys(STEPS).join(", ")}`);
// `run` reads what stands behind it.
process.argv.splice(2, 1);
await run(planOf(STEPS[step]));
