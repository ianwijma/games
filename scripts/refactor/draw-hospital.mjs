// Part Q4 of the refactor of Crime or Die: `draw/hospitalthings.ts` goes out in parts.
//
//   node scripts/refactor/draw-hospital.mjs split          first the big table becomes three lists, in the same file
//   node scripts/refactor/draw-hospital.mjs                then everything goes to its own file. `--verify <ref>` as in `shared/run.mjs`
//   node scripts/refactor/draw-hospital.mjs entries <ref>  every entry of the table of that commit is there, word for word
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";
import { sameEntries, split } from "./table-parts.mjs";

const GAME = "games/crime-or-die";
const FILE = "src/draw/hospitalthings";

const LISTS = [
  {
    name: "WARD",
    keys: [
      ...["hospitalbed", "stretcher", "dripstand", "medcart", "crashcart", "wardmachine"],
      ...["baycurtain", "wardcounter", "wheelchair", "goldbed"],
    ],
  },
  {
    name: "TREATMENT",
    keys: [
      ...["optable", "optools", "carm", "basin", "xraytable", "ctscanner", "sterileshelf"],
      ...["analyser", "bloodfridge", "pillrobot", "skeleton", "magnet", "oprobot", "treadmill"],
      ...["walkbars", "eyechart"],
    ],
  },
  { name: "HOUSE", rest: true },
];
const COLOURS = [
  ...["WHITE", "LINEN", "STEEL", "DULL", "IRON", "DARK", "BLUE", "GREEN", "RED", "YELLOW"],
  ...["WATER", "LIT", "GLOW", "GLASS", "SCREENS", "CAPS"],
];
const HELPERS = ["roll", "pick", "by", "wheels", "dish"];

const shown = (file, names, why) =>
  names.map((name) => ({ file: `${FILE}/${file}`, name, why }));
const part = (file, about, names) => ({ from: FILE, to: `${FILE}/${file}`, about, names });

const PLAN = {
  name: "Q4, what stands in a hospital",
  moves: [
    part("parts", "What the things in a hospital share: colours, dice, small wheels and a dish.", [
      ...COLOURS,
      ...HELPERS,
    ]),
    part("ward", "What stands where the patients lie: beds, carts, a machine beside the bed.", [
      ...["bed", "stretcher", "cart", "machine", "WARD"],
    ]),
    part(
      "treatment",
      "What they are helped with: the theatres, the scanners, the laboratory, the pharmacy and the gym.",
      ["TREATMENT"],
    ),
    part(
      "house",
      "What a hospital needs besides: the laundry, the kitchen, the morgue, the garden, the gift shop and the staff.",
      ["AMBULANCE", "steam", "doors", "washer", "HOUSE"],
    ),
  ],
  exports: [
    ...shown("parts", [...COLOURS, ...HELPERS], "The lists are in other files now."),
    ...shown("ward", ["WARD"], "`HOSPITAL` joins them."),
    ...shown("treatment", ["TREATMENT"], "`HOSPITAL` joins them."),
    ...shown("house", ["HOUSE"], "`HOSPITAL` joins them."),
  ],
};

const [, , how, ref] = process.argv;
if (how === "split") {
  split(`${GAME}/${FILE}.ts`, "HOSPITAL", LISTS, { fits: "Record<string, Drawing>" });
} else if (how === "entries") {
  const old = execFileSync("git", ["show", `${ref}:${GAME}/${FILE}.ts`], { encoding: "utf8" });
  const names = LISTS.map(({ name }) => name);
  const news = names.map((name) =>
    fs.readFileSync(`${GAME}/${FILE}/${name.toLowerCase()}.ts`, "utf8"),
  );
  sameEntries(old, "HOSPITAL", news, names);
} else await run(planOf(PLAN));
