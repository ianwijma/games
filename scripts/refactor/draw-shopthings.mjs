// Part Q4 of the refactor of Crime or Die: `draw/shopthings.ts` goes out in parts.
//
//   node scripts/refactor/draw-shopthings.mjs split          first the big table becomes four lists, in the same file
//   node scripts/refactor/draw-shopthings.mjs                then everything goes to its own file. `--verify <ref>` as in `shared/run.mjs`
//   node scripts/refactor/draw-shopthings.mjs entries <ref>  every entry of the table of that commit is there, word for word
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";
import { sameEntries, split } from "./table-parts.mjs";

const GAME = "games/crime-or-die";
const FILE = "src/draw/shopthings";

/** What comes out of other files. These stay in the table, and first: see `split`. */
const STAY = ["...FUN", "...HOTEL", "...BANK", "...POLICE", "...HOSPITAL", "smallstage"];
const LISTS = [
  {
    name: "SHELVES",
    keys: [
      ...["shelf", "wallshelf", "pallet", "rack", "gunwall", "glasscase", "rail", "wallrail"],
      ...["goods", "dummy", "trolleys", "stall", "parcels", "rope", "cloth", "boards", "linen"],
      ...["shoewall", "books", "crates", "barrel", "pills", "bottles", "ammoisle", "fitting"],
      ...["woodpile", "timber", "paint", "sacks", "tapes", "figures", "laptops", "headphones"],
      "consoles",
    ],
  },
  {
    name: "FOOD",
    keys: [
      ...["fridge", "freezer", "fruit", "booth", "cafe", "stool", "highbar", "fryer", "oven"],
      ...["worktop", "drinks", "icecase", "hams", "traybar", "grilltable", "longtable"],
      ...["slushies", "coffee", "icebox", "popcorn", "samples", "burger", "rooster"],
    ],
  },
  {
    name: "SERVICE",
    keys: [
      ...["washer", "dryer", "chairs", "barberchair", "mirrors", "bed", "screen", "sofa"],
      ...["plant", "tyres", "engine", "tvwall", "desk", "cage", "aquarium", "arcadegame", "atm"],
      ...["safe", "toilet", "lockers", "wheels", "coffin", "copier", "basins", "crane"],
      ...["ballpit", "escalator", "fountain", "forklift", "playpen"],
    ],
  },
  { name: "WARES", rest: true },
];
const COLOURS = [
  ...["WOOD", "DARK", "STEEL", "IRON", "WHITE", "BLACK", "CARD", "GREEN", "GLASS", "GOLD"],
  "SKIN",
];
const HELPERS = ["roll", "by", "goods", "table", "chair", "steam"];

const shown = (file, names, why) =>
  names.map((name) => ({ file: `${FILE}/${file}`, name, why }));
const part = (file, about, names) => ({ from: FILE, to: `${FILE}/${file}`, about, names });

const PLAN = {
  name: "Q4, what stands in the shops",
  moves: [
    part("parts", "What the things in the shops share: colours, dice, goods on a board, a table.", [
      ...COLOURS,
      ...HELPERS,
    ]),
    part(
      "shelves",
      "What goods lie, hang and stand on: shelves, racks, cases and piles.",
      ["SHELVES"],
    ),
    part("food", "What you find where there is something to eat or to drink.", ["FOOD"]),
    part(
      "service",
      "What is used in a shop and not sold: chairs, machines, counters, the escalator, the play corner.",
      ["SERVICE"],
    ),
    part("wares", "What is sold in one piece: a tent, a piano, a whole kitchen to look at.", [
      "room",
      "WARES",
    ]),
  ],
  exports: [
    ...shown("parts", [...COLOURS, ...HELPERS], "The lists are in other files now."),
    ...shown("shelves", ["SHELVES"], "`DRAW` joins them."),
    ...shown("food", ["FOOD"], "`DRAW` joins them."),
    ...shown("service", ["SERVICE"], "`DRAW` joins them."),
    ...shown("wares", ["WARES"], "`DRAW` joins them."),
  ],
};

const [, , how, ref] = process.argv;
if (how === "split") {
  split(`${GAME}/${FILE}.ts`, "DRAW", LISTS, {
    fits: "Partial<Record<ThingName, Drawing>>",
    stay: STAY,
  });
} else if (how === "entries") {
  const old = execFileSync("git", ["show", `${ref}:${GAME}/${FILE}.ts`], { encoding: "utf8" });
  const names = LISTS.map(({ name }) => name);
  const news = names.map((name) =>
    fs.readFileSync(`${GAME}/${FILE}/${name.toLowerCase()}.ts`, "utf8"),
  );
  sameEntries(old, "DRAW", news, names, STAY);
} else await run(planOf(PLAN));
