// Part Q4 of the refactor of Crime or Die: `draw/vehicles.ts` goes out in parts.
//
//   node scripts/refactor/draw-vehicles.mjs split          first the big table becomes a few lists, in the same file
//   node scripts/refactor/draw-vehicles.mjs                then everything goes to its own file. `--verify <ref>` as in `shared/run.mjs`
//   node scripts/refactor/draw-vehicles.mjs entries <ref>  every entry of the table of that commit is there, word for word
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";
import { sameEntries, split } from "./table-parts.mjs";

const GAME = "games/crime-or-die";
const FILE = "src/draw/vehicles";

const LISTS = [
  {
    name: "CARS",
    keys: [
      ...["rossante", "furioso", "fulmine", "vantaggio", "pipkin", "nubbin", "tamsin", "merrow"],
      ...["merrow-long", "oxbow", "cab", "skarn", "zephrel", "thrumm", "aldermere", "stretch"],
      ...["halcyne", "marquessa", "tinrod"],
    ],
  },
  {
    name: "TRUCKS",
    keys: [
      ...["ramptruck", "tinker", "packhorse", "breadbox", "mulligan", "mudlark", "hookjaw"],
      ...["cratewell", "flatbed", "goliard", "drippys"],
    ],
  },
  {
    name: "SERVICES",
    keys: [
      ...["patrol", "patrol-fbi", "patrol-van", "patrol-riot", "army-carrier", "army-tank"],
      ...["ambulance", "fire-engine", "gulper", "whiskers", "roadcrew", "vaultline"],
    ],
  },
  {
    name: "MACHINES",
    keys: [
      ...["earthmaw", "slurry-sue", "longreach", "scrabbler", "quayhopper", "boxgrabber"],
      ...["prongs", "moleclaw", "steelbox1", "steelbox2", "steelbox3", "snaketrain"],
      ...["wingfeeder", "slosher", "clodhopper", "chaffinch"],
    ],
  },
  { name: "BUSES", keys: ["farhaven", "tramcar", "cheesewagon", "citybus"] },
  { name: "BIKES", keys: ["fairway-robbery", "zizzer", "gravelgrin"] },
];

const shown = (file, names, why) =>
  names.map((name) => ({ file: `${FILE}/${file}`, name, why }));
const part = (file, about, names) => ({ from: FILE, to: `${FILE}/${file}`, about, names });

const PLAN = {
  name: "Q4, what the vehicles look like",
  moves: [
    part(
      "dress",
      "What else decides how a vehicle looks: its colour, its damage, who sits on it. And the colours that all of them share.",
      [
        ...["Sitter", "Dress", "Draw", "GLASS", "SCREEN", "TYRE", "FRAME", "CHROME", "LAMP"],
        ...["BRAKE", "TAIL", "AMBER", "WHITE", "WOOD", "SKIN", "dark", "pale"],
      ],
    ),
    part("parts", "What more than one vehicle is made of: lamps, tyres, a cab, a whole saloon.", [
      ...["lamps", "tyres", "Car", "saloon", "cab", "frame", "box", "supplies", "pickup"],
    ]),
    part("cheese", "The giant cheese on the roof of the school bus, and how it melts.", [
      ...["CHEESE", "THICK", "ON_FIRE", "MOLTEN", "SHINE", "DRIPS", "molten", "cheese"],
    ]),
    part("cars", "What cars look like, from a city car to a supercar.", ["wedge", "CARS"]),
    part("trucks", "What pickups, vans and lorries look like.", ["TRUCKS"]),
    part(
      "services",
      "What the police, the army, the ambulance, the fire engine and the cars of the city look like.",
      ["SERVICES"],
    ),
    part(
      "machines",
      "What works on a building site, in the harbour, at the airport and on a farm. And the containers.",
      ["steelbox", "pile", "MACHINES"],
    ),
    part("buses", "What buses and a tram beside its rails look like.", ["BUSES"]),
    part("bikes", "What you sit on or in without a door: bikes, and the golf cart.", [
      ...["BARS", "rider", "lampBike", "BIKES"],
    ]),
    part("trailers", "What the trailers look like, each with its load.", ["LOADS", "drawTrailer"]),
  ],
  exports: [
    ...shown(
      "dress",
      // `BRAKE` is one statement with `TAIL`, and `WHITE` with `WOOD` and `SKIN`.
      [
        ...["Draw", "GLASS", "SCREEN", "TYRE", "FRAME", "CHROME", "LAMP", "BRAKE"],
        ...["AMBER", "WHITE", "dark", "pale"],
      ],
      "Vehicles in other files use it.",
    ),
    ...shown(
      "parts",
      ["lamps", "tyres", "saloon", "cab", "frame", "box", "supplies", "pickup"],
      "Vehicles in other files are made of it.",
    ),
    ...shown("cheese", ["cheese"], "The bus is in another file."),
    ...shown("cars", ["CARS"], "`SHAPES` joins them."),
    ...shown("trucks", ["TRUCKS"], "`SHAPES` joins them."),
    ...shown("services", ["SERVICES"], "`SHAPES` joins them."),
    ...shown("machines", ["MACHINES"], "`SHAPES` joins them."),
    ...shown("buses", ["BUSES"], "`SHAPES` joins them."),
    ...shown("bikes", ["BIKES"], "`SHAPES` joins them."),
  ],
};

const [, , how, ref] = process.argv;
if (how === "split") {
  split(`${GAME}/${FILE}.ts`, "SHAPES", LISTS, { type: "Record<string, Draw>" });
} else if (how === "entries") {
  const old = execFileSync("git", ["show", `${ref}:${GAME}/${FILE}.ts`], { encoding: "utf8" });
  const news = LISTS.map(({ name }) =>
    fs.readFileSync(`${GAME}/${FILE}/${name.toLowerCase()}.ts`, "utf8"),
  );
  sameEntries(
    old,
    "SHAPES",
    news,
    LISTS.map(({ name }) => name),
  );
} else await run(planOf(PLAN));
