// Part Q1 of the refactor of Crime or Die: the lists of `shops/streets.ts` go to a file each in `shops/streets/`. What stays is the
// one list of all of them, in the same order: which shop stands where is a roll over it.
//
//   node scripts/refactor/shops-streets.mjs                 makes the move. Then the formatter, as a commit of its own
//   node scripts/refactor/shops-streets.mjs --verify <ref>  proves that the code of that commit only moved: README.md in this folder
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const FROM = "src/shops/streets";
const to = (file, about, names) => ({ from: FROM, to: `${FROM}/${file}`, about, names });
const opened = (file, name) => ({
  file: `${FROM}/${file}`,
  name,
  why: "It was private, and now another file uses it.",
});

export const PLAN = planOf({
  name: "Q1, the shops of real streets",
  moves: [
    to("parts", "How the shops in this folder are written, and the colours that they share.", [
      ...["Zones", "Short", "FEW", "TABLES", "things", "shop"],
      ...["WHITE", "CREAM", "INK", "GOLD", "tiles", "check", "planks", "eat"],
    ]),
    to(
      "daily",
      "Post offices, and errands: papers, medicine, a house, a journey, glasses and more.",
      ["POST", "DAILY"],
    ),
    to("goods", "Things to buy: meat, fish, flowers, clothes, books, bicycles and more.", [
      "GOODS",
    ]),
    to("levels", "Twelve restaurants, each a level more expensive than the one before.", [
      "LEVELS",
    ]),
    to(
      "restaurants",
      "All places where you sit down to eat. The first twelve are in `levels.ts`.",
      ["RESTAURANTS"],
    ),
    to("quick", "Small counters with something to eat in your hand.", ["quick", "QUICK"]),
  ],
  exports: [
    ...["Zones", "Short", "FEW", "shop"].map((name) => opened("parts", name)),
    ...["WHITE", "CREAM", "INK", "GOLD"].map((name) => opened("parts", name)),
    ...["tiles", "check", "planks", "eat"].map((name) => opened("parts", name)),
    ...["POST", "DAILY"].map((name) => opened("daily", name)),
    opened("goods", "GOODS"),
    opened("levels", "LEVELS"),
    opened("restaurants", "RESTAURANTS"),
    opened("quick", "QUICK"),
  ],
  edits: [
    {
      file: FROM,
      in: "top",
      was: " * colours of its own.\n",
      is: ` * colours of its own.
 *
 * The shops are in \`streets/\`, a file for each sort. Which shop stands where is a roll over this list in its order: \`kinds.ts\`.\n`,
      why: "The shops are no longer in this file.",
    },
  ],
});

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(PLAN);
