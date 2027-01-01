// Part Q2 of the refactor of Crime or Die: the big files of `map/` go out in parts, one step for each. Whole statements only, with the move
// and the proof of `shared/`.
//
//   node scripts/refactor/map-parts.mjs <step>                 makes the move. A second time it writes nothing
//   node scripts/refactor/map-parts.mjs <step> --dry           only says what it would do
//   node scripts/refactor/map-parts.mjs <step> --verify <ref>  proves that since that commit the code only moved: see `shared/run.mjs`
//                                                              `--also <file>`: what else changed, and is read by hand
//
// The proof says that the code is the same. That the cities are is for `same-cities.mjs`.
import path from "node:path";
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

/** What was private, and another file needs it now. */
const shown = (file, names, why) => names.map((name) => ({ file, name, why }));

const HARBOUR = "src/map/harbour";
const YARDS = "src/map/yards";
const LANDMARKS = "src/map/landmarks";
const DESIGNS = "src/map/designs";
const SETTINGS = "src/map/settings";
const QUAYS = "src/map/quays";
const LOTS = "src/map/lots";
const TRANSIT = "src/map/transit";
const transit = (file, about, names) => ({
  ...{ from: TRANSIT, to: `${TRANSIT}/${file}`, about, names },
});
const AIR = "src/map/airplans";
/** One plan of an airport, in a file of its own. */
const airport = (file, about, names) => ({ from: AIR, to: `${AIR}/${file}`, about, names });

export const STEPS = {
  airplans: {
    name: "Q2, the plans of the airports",
    moves: [
      // The types went to `airplans/kinds.ts` by hand before this: the shared move cannot give a file its first import.
      airport("airfield", "A grass airfield for small planes.", ["AIRFIELD"]),
      airport("strip", "One runway with a curved terminal, and the same again for a small town.", [
        "STEP",
        "ring",
        "steps",
        "STRIP_ROAD",
        "STRIP",
        "SHORT_STRIP",
      ]),
      airport("crossed", "Two runways that cross.", ["CROSSED"]),
      airport("sea", "An airport with its runway in the sea.", ["SEA"]),
      airport("hub", "The big hub, and an even bigger one on the same ground.", ["HUB", "BIG_HUB"]),
    ],
    exports: [
      ...["airfield AIRFIELD", "strip STRIP", "strip SHORT_STRIP", "crossed CROSSED"],
      ...["sea SEA", "hub HUB", "hub BIG_HUB"],
    ].flatMap((one) => {
      const [file, name] = one.split(" ");
      return shown(`${AIR}/${file}`, [name], "It was private, and the list of all plans stays.");
    }),
    edits: [
      {
        file: AIR,
        in: "top",
        was: "six plans, drawn by hand after 80 real ones. Only numbers, no code.",
        is: "seven plans in `airplans/`, drawn by hand after 80 real ones. Only numbers, no code.",
        why: "Where they went. There were seven already.",
      },
    ],
  },
  harbour: {
    name: "Q2, the harbour",
    moves: [
      {
        from: HARBOUR,
        to: `${HARBOUR}/berth`,
        about: "One straight quay with the land behind it, and how things are put there.",
        names: ["Way", "EDGE", "SIDE", "Berth"],
      },
      {
        from: HARBOUR,
        to: `${HARBOUR}/quayside`,
        about:
          "What more than one kind of terminal has: light, a gate, a train and ships at the quay.",
        names: ["masts", "gates", "railway", "moor"],
      },
      {
        from: HARBOUR,
        to: `${HARBOUR}/cargo`,
        about:
          "The terminals for goods, one function for each. `TERMINALS` in `map/harbour.ts` says which comes where.",
        names: ["containers", "stack", "oldPiers", "sheds", "bulk", "oil", "newCars"],
      },
      {
        from: HARBOUR,
        to: `${HARBOUR}/ships`,
        about:
          "The terminals that are about the ships themselves: where they fish from, where they are built and where they end, and the white ones.",
        names: ["fish", "shipyard", "scrapyard", "cruise"],
      },
    ],
    exports: [
      ...shown(`${HARBOUR}/berth`, ["Berth"], "It was private, and every terminal stands on one."),
      ...shown(
        `${HARBOUR}/quayside`,
        ["masts", "gates", "railway", "moor"],
        "It was private, and the terminals are in other files now.",
      ),
      ...shown(
        `${HARBOUR}/cargo`,
        ["containers", "oldPiers", "sheds", "bulk", "oil", "newCars"],
        "It was private, and the list of terminals stays.",
      ),
      ...shown(
        `${HARBOUR}/ships`,
        ["fish", "shipyard", "scrapyard", "cruise"],
        "It was private, and the list of terminals stays.",
      ),
    ],
  },
  yards: {
    name: "Q2, the yards",
    moves: [
      {
        from: YARDS,
        to: `${YARDS}/yard`,
        about:
          "One lot, and how things are put on it: for what stands round a building, and for a lot without one.",
        names: ["Walls", "Area", "Yard", "containers"],
      },
      {
        from: YARDS,
        to: `${YARDS}/open`,
        about: "What a lot without a building is used for.",
        names: [
          ...["Use", "USES", "fillLot", "scrap", "areaOf", "carPark", "buildingSite", "square"],
          ...["market", "junkyard", "playground", "streetCourt", "tennis", "allotments"],
          ...["containerYard", "filling", "cropField"],
        ],
      },
    ],
    exports: shown(
      `${YARDS}/yard`,
      ["Area", "containers"],
      "It was private. Lots with and without a building both use it.",
    ),
    edits: [
      {
        file: YARDS,
        in: "top",
        was: "crops on the land. And what an open lot is used for.",
        is: "crops on the land. What an open lot is used for is in `yards/open.ts`.",
        why: "Where it went.",
      },
    ],
  },
  // Before this each `DESIGNS.push(…)` became a list with a name by hand, and `DESIGNS` joins them.
  designs: {
    name: "Q2, the designs of the buildings",
    moves: [
      {
        from: DESIGNS,
        to: `${DESIGNS}/boxes`,
        about:
          "What a design is drawn with: a box, something small on the roof, and where a terrace fits.",
        names: ["deck", "box", "roof"],
      },
      {
        from: DESIGNS,
        to: `${DESIGNS}/usual`,
        about:
          "The designs of every zone. Their place in `DESIGNS` of `map/designs.ts` never changes.",
        names: ["USUAL"],
      },
      {
        from: DESIGNS,
        to: `${DESIGNS}/busier`,
        about:
          "The designs that came later, for the zones and for the themes. Their place in `DESIGNS` of `map/designs.ts` never changes.",
        names: ["shop", "BUSIER", "rowOf", "KNOWN_FOR"],
      },
      {
        from: DESIGNS,
        to: `${DESIGNS}/special`,
        about:
          "The designs that stand in no zone, because something else puts them up. Their place in `DESIGNS` of `map/designs.ts` never changes.",
        names: ["SIGNED", "PUT_UP", "CAMPUS", "PRISON"],
      },
    ],
    exports: [
      ...shown(
        `${DESIGNS}/boxes`,
        ["deck", "box", "roof"],
        "It was private, and the lists are in other files now.",
      ),
      ...["usual USUAL", "busier BUSIER", "busier KNOWN_FOR", "special SIGNED"]
        .concat(["special PUT_UP", "special CAMPUS", "special PRISON"])
        .flatMap((one) => {
          const [file, name] = one.split(" ");
          return shown(`${DESIGNS}/${file}`, [name], "`designs.ts` joins them all.");
        }),
    ],
  },
  landmarks: {
    name: "Q2, the plot of a landmark",
    moves: [
      {
        from: LANDMARKS,
        to: `${LANDMARKS}/plot`,
        about:
          "One whole block with the directions of its longest side, and how things are put on it. For landmarks, malls, schools and hospitals.",
        names: ["Plot"],
      },
    ],
  },
  quays: {
    name: "Q2, the harbours in the sea and the ferries",
    moves: [
      {
        from: QUAYS,
        to: `${QUAYS}/kinds`,
        about:
          "What `map/quays.ts` adds to a finished city: a harbour, a small pier and a ferry with its landings.",
        names: ["QuayKind", "Berth", "Quay", "Pier", "Landing", "Ferry"],
      },
      {
        from: QUAYS,
        to: `${QUAYS}/coastline`,
        about: "Where there is room to build out into the sea.",
        names: [
          ...["Room", "GOOD", "STRIP", "BENDS", "HIGH", "HULLS", "Frame", "spotIn", "gapOf"],
          ...["lengthOf", "Coastline", "frameAt"],
        ],
      },
      {
        from: QUAYS,
        to: `${QUAYS}/builder`,
        about: "What lays the decks of a harbour, and puts things on them and boats beside them.",
        names: ["Builder", "SIZES", "Moored", "Mix", "BESIDE", "HALF"],
      },
      {
        from: QUAYS,
        to: `${QUAYS}/harbours`,
        about:
          "The three harbours and the small pier, metre by metre. `s` runs along the coast, `d` out to sea.",
        names: [
          ...["Plan", "boatHarbour", "raceCorner", "LAP", "yachtMarina", "PIER", "smallPier"],
          "PLANS",
        ],
      },
      {
        from: QUAYS,
        to: `${QUAYS}/ferries`,
        about: "The ferry lines of a city: which routes, where they land, and what stands there.",
        names: [
          ...["LANDING", "APRON", "ARMS", "NEXT", "OFF_QUAY", "OFF_PIER", "CROSSING", "SHIFTS"],
          ...["BIG", "SHARP", "SHARPEST", "BENT", "QUEUE", "ferryLanding", "sizeOf"],
          ...["APART_LINES", "LANE", "Fits", "TIGHT", "spotsOn", "isCrossed", "cutsLand", "HULL"],
          ...["SERVED", "DRIVE_COUNTS", "ferriesFor"],
        ],
      },
    ],
    exports: [
      ...shown(
        `${QUAYS}/coastline`,
        ["Room", "GOOD", "STRIP", "Frame", "spotIn", "gapOf", "lengthOf", "Coastline", "frameAt"],
        "It was private. The harbours, the piers and the ferries all look for room with it.",
      ),
      ...shown(
        `${QUAYS}/builder`,
        ["Builder", "Moored", "Mix", "BESIDE"],
        "It was private. The harbours, the piers and the ferries are all built with it.",
      ),
      ...shown(
        `${QUAYS}/harbours`,
        ["Plan", "smallPier", "PLANS"],
        "It was private, and `quays.ts` still picks the place.",
      ),
      ...shown(`${QUAYS}/ferries`, ["ferriesFor"], "It was private, and `quays.ts` still asks it."),
    ],
  },
  // After this `buildLots` itself is cut by hand.
  lots: {
    name: "Q2, what stands beside buildLots",
    moves: [
      {
        from: LOTS,
        to: `${LOTS}/rules`,
        about: "The rules of each zone for its lots, and how wide its pavement is.",
        names: ["ZoneRules", "rulesFor", "withTheme", "pavementOf", "SHOPPING"],
      },
      {
        from: LOTS,
        to: `${LOTS}/house`,
        about: "One building on a lot, and what stands around it.",
        names: ["Room", "roomIn"],
      },
    ],
    exports: [
      ...shown(
        `${LOTS}/rules`,
        ["ZoneRules", "rulesFor", "withTheme"],
        "It was private, and `lots.ts` still asks it.",
      ),
      ...shown(`${LOTS}/house`, ["roomIn"], "It was private, and `lots.ts` still asks it."),
    ],
  },
  // Before this `planner-functions.mjs` made functions of the sections of the class.
  transit: {
    name: "Q2, trams, trains, the metro and buses",
    moves: [
      transit(
        "drive",
        "How each system drives: how fast, how long a stop is, and how far from a crossing.",
        [...["DRIVE", "OnRoad", "topOf", "rideTime", "rideAt", "STOP_LONG", "OFF_CROSSING"]],
      ),
      transit("input", "What an island gives its transit, and which systems it has.", [
        ...["MIXES", "systemsOf", "Input", "timetable"],
      ]),
      transit(
        "paths",
        "Sums on a line that is a list of points: how long it is, a piece of it, and one that flows.",
        [...["near", "lengthOf", "facing", "pieceOf", "STRAIGHT", "WIDE", "tightest", "flowing"]],
      ),
      transit(
        "names",
        "The name of every stop, and the letter of every exit with where it leads.",
        [...["compass", "STREETS", "CHANGE", "nameStops"]],
      ),
      transit(
        "planner",
        "All that the systems of one island share while their lines are laid, and the questions that each of them asks.",
        ["USUAL", "END", "Pavement", "Exits", "Known", "Planner"],
      ),
      transit("ways", "The best way over the roads for a tram, an elevated train or a bus.", [
        ...["BENDS", "TIGHTEST", "TASTE", "ROOM", "costOf", "wayThrough", "driven", "smooth"],
      ]),
      transit(
        "line",
        "A way over the roads becomes a line: its stops, the road under it and the legs that carry it.",
        [...["SWAY", "addLine", "splits", "legsUnder", "inStairs", "lastPlan"]],
      ),
      transit("overground", "Trams and elevated trains: from one side of the city to the other.", [
        "layOverground",
      ]),
      transit("train", "The railway to another island.", ["layRailway"]),
      transit(
        "straits",
        "The water between this island and the next ones, for lines that go on over there.",
        ["straitsOf"],
      ),
      transit("metro", "The metro: its lines, its stations, and the tunnel to the next island.", [
        ...["PAST", "layMetro", "digStations", "junctionNear", "tunnel", "entrances"],
      ]),
      transit("buses", "Buses, until nearly everybody has one close by.", [
        ...["SERVED", "WALK", "RIDERS", "layBuses"],
      ]),
    ],
    exports: [
      ...["drive OnRoad", "input Input", "input timetable", "paths near", "paths lengthOf"],
      ...["paths flowing", "names nameStops", "planner USUAL", "planner Pavement", "planner Exits"],
      ...["planner Planner", "ways wayThrough", "ways driven", "ways smooth", "line addLine"],
      ...["overground layOverground", "train layRailway", "straits straitsOf", "metro layMetro"],
      "buses layBuses",
    ].flatMap((one) => {
      const [file, name] = one.split(" ");
      return shown(`${TRANSIT}/${file}`, [name], "It was private, and another section uses it.");
    }),
  },
  // Before this the types and the zones went to `settings/kinds.ts` by hand. `settings.ts` hands those on, because 363 files take them.
  // So did `settings/look.ts`: `map/index.ts` takes the whole of `settings.ts`, and then this moves nothing that is exported.
  settings: {
    name: "Q2, the settings of the zones",
    moves: [
      {
        from: SETTINGS,
        to: `${SETTINGS}/zones`,
        about:
          "The settings that every zone has, and those of the parks and the countryside. `MAP_SETTINGS` says where they come.",
        names: [
          ...["Shared", "isShared", "ZONE_START", "PARK_SETTINGS", "SPORT_SETTINGS", "wild"],
          ...["FARM_SETTINGS", "zoneSettings"],
        ],
      },
    ],
    exports: shown(
      `${SETTINGS}/zones`,
      ["isShared", "zoneSettings"],
      "It was private, and `MAP_SETTINGS` still asks it.",
    ),
  },
};

const [, , name] = process.argv;
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (!STEPS[name]) throw new Error(`Which one? There is: ${Object.keys(STEPS).join(", ")}`);
  // `run` reads what stands behind it.
  process.argv.splice(2, 1);
  await run(planOf(STEPS[name]));
}
