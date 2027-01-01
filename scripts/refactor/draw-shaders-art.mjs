// Part Q4 of the refactor of Crime or Die: `draw/shaders.ts` and `draw/art.ts` go out in parts.
//
//   node scripts/refactor/draw-shaders-art.mjs split          first the big table of `art.ts` becomes four lists, in the same file
//   node scripts/refactor/draw-shaders-art.mjs                then everything goes to its own file. `--verify <ref>` as in `shared/run.mjs`
//   node scripts/refactor/draw-shaders-art.mjs entries <ref>  every entry of the table of that commit is there, word for word
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";
import { sameEntries, split } from "./table-parts.mjs";

const GAME = "games/crime-or-die";
const ART = "src/draw/art";
const SHADERS = "src/draw/shaders";
const PAINT = "src/draw/paint";

/** The same lists as `map/designs/`, so who knows where a building is made finds its colours under the same name. */
const LISTS = [
  { name: "USUAL", rest: true },
  {
    name: "BUSIER",
    keys: [
      ...["crown-tower", "blade-tower", "stack-tower", "plaza-tower", "pencil-row"],
      ...["karaoke-tower", "screen-corner", "theatre", "casino", "grand-hotel"],
      ...["shopping-arcade", "shop-row", "night-club", "garage-shops", "news-tower", "food-hall"],
      ...["drugstore", "capsule-hotel", "gas-station", "drive-through", "big-box"],
      ...["warehouse-club", "furniture-store", "corner-shop", "wash-block", "tyre-shop"],
      ...["bowling-hall", "beach-club", "brewery", "gallery", "garden-centre", "roadhouse"],
      ...["lantern-block", "column-hall", "garden-tower", "row-houses", "painted-houses"],
      ...["step-flats", "round-flats"],
    ],
  },
  {
    name: "SPECIAL",
    keys: [
      ...["terminal", "concourse", "hangar", "control-tower", "bank", "safehouse", "hospital"],
      ...["hospital-tower", "hospital-cross", "hospital-park"],
      ...["prison", "prison-gate", "prison-wall", "prison-tower"],
      ...["school-comb", "school-wing", "school-high", "school-old"],
      ...["police-station", "chop-shop", "respray", "store"],
      ...["mall", "mall-grand", "mall-low", "mall-flats"],
    ],
  },
  {
    name: "MANSIONS",
    keys: [
      ...["glass-bar", "court-of-palms", "old-money", "little-palace", "driftwood", "step-house"],
      ...["quarry-block", "long-roof", "white-liner", "black-barns", "fools-fort", "guest-house"],
      ...["pool-house", "gate-lodge", "car-gallery", "garden-temple", "plant-house", "stables"],
      ...["country-club", "palm-house"],
    ],
  },
];

const shown = (file, names, why) => names.map((name) => ({ file, name, why }));
const shader = (file, about, names) => ({ from: SHADERS, to: `${SHADERS}/${file}`, about, names });
const paint = (file, about, names) => ({ from: ART, to: `${PAINT}/${file}`, about, names });

const PLAN = {
  name: "Q4, the programs of the graphics card, and what buildings and the ground look like",
  moves: [
    shader(
      "shared",
      "What the programs of the graphics card share, as text. The camera hangs straight above the map at `uEye.z` metres. A point at height z is drawn as if\n * seen from there, so tall buildings lean away from the middle of the screen by themselves.",
      ["COMMON", "SHEER", "LIGHT", "S", "BOX_INPUT"],
    ),
    shader("ground", "The program that draws the ground and the water.", [
      "GROUND_VERTEX",
      "GROUND_FRAGMENT",
    ]),
    shader("field", "The program that draws sports fields, car parks, runways and the like.", [
      "FIELD_VERTEX",
      "FIELD_FRAGMENT",
    ]),
    shader("road", "The program that draws the lines on a road.", ["ROAD_VERTEX", "ROAD_FRAGMENT"]),
    shader("building", "The programs that draw buildings, and their shadows.", [
      ...["AWNING_SKIN", "BUILDING_INPUT", "MOST_BITES", "BITES", "BUILDING_VERTEX"],
      ...["BUILDING_FRAGMENT", "SHADOW_VERTEX", "SHADOW_FRAGMENT"],
    ]),
    shader("solid", "The programs that draw boxes and beams, and their shadows: see `solids.ts`.", [
      ...["DEEP", "SOLID_INPUT", "SOLID_VERTEX", "SOLID_FRAGMENT", "SOLID_SHADOW_VERTEX"],
    ]),
    shader("flat", "The programs that draw what lies flat: pictures, signs and light.", [
      ...["SPRITE_VERTEX", "SPRITE_FRAGMENT", "GLOW_VERTEX", "SIGNS_VERTEX", "SIGNS_FRAGMENT"],
      "GLOW_FRAGMENT",
    ]),
    {
      from: ART,
      to: "src/draw/surfaces",
      about:
        "What the ground looks like: the kinds of ground with their colours, and which of them lies where. Colours are as seen at dusk; the\n * time of day tints them. **A kind of ground is a number, its place in `SURFACES`,** in the meshes and in the text of the programs.",
      names: [
        ...["Rgb", "SURFACES", "SurfaceName", "SURFACE", "SURFACE_COLOURS", "surfaces"],
        ...["LOT_SURFACE", "PARK_SURFACE", "PATH_SURFACE", "ZONE_COLOURS"],
      ],
    },
    paint("plain", "What a building can look like, and the looks that most of them begin with.", [
      ...["Look", "base", "brick", "harbour", "pale", "home", "works", "seaside", "farm", "one"],
    ]),
    paint("usual", "What the buildings of `map/designs/usual.ts` look like.", ["USUAL"]),
    paint("busier", "What the buildings of `map/designs/busier.ts` look like.", ["BUSIER"]),
    paint("special", "What the buildings of `map/designs/special.ts` look like.", [
      "prison",
      "SPECIAL",
    ]),
    paint("mansions", "What the mansions of `map/mansiondesigns.ts` look like.", [
      "mansion",
      "MANSIONS",
    ]),
  ],
  exports: [
    ...shown("src/draw/surfaces", ["Rgb"], "Buildings have colours of the same type."),
    ...shown(`${SHADERS}/shared`, ["COMMON", "LIGHT", "S", "BOX_INPUT"], "Every program has them."),
    ...shown(
      `${PAINT}/plain`,
      ["base", "brick", "harbour", "pale", "home", "works", "seaside", "farm", "one"],
      "The lists are in other files now.",
    ),
    ...shown(`${PAINT}/usual`, ["USUAL"], "`PAINT` joins them."),
    ...shown(`${PAINT}/busier`, ["BUSIER"], "`PAINT` joins them."),
    ...shown(`${PAINT}/special`, ["SPECIAL"], "`PAINT` joins them."),
    ...shown(`${PAINT}/mansions`, ["MANSIONS"], "`PAINT` joins them."),
  ],
};

const [, , how, ref] = process.argv;
if (how === "split") {
  split(`${GAME}/${ART}.ts`, "PAINT", LISTS, { type: "Record<string, Look>" });
} else if (how === "entries") {
  const old = execFileSync("git", ["show", `${ref}:${GAME}/${ART}.ts`], { encoding: "utf8" });
  const news = ["usual", "busier", "special", "mansions"].map((one) =>
    fs.readFileSync(`${GAME}/${PAINT}/${one}.ts`, "utf8"),
  );
  sameEntries(old, "PAINT", news, LISTS.map(({ name }) => name));
} else await run(planOf(PLAN));
