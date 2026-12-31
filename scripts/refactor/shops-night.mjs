// Part Q1 of the refactor of Crime or Die: arcades, casinos and clubs leave `shops/games.ts` for a file each in `shops/games/`, and who
// works in the headquarters of the police leaves `shops/stationbig.ts` for a file for each floor. The one list of all places at night
// stays, in the same order: which shop stands where is a roll over it.
//
//   node scripts/refactor/shops-night.mjs                 makes the move. Then the formatter, as a commit of its own
//   node scripts/refactor/shops-night.mjs --verify <ref>  proves that the code of that commit only moved: README.md in this folder
import { fileURLToPath } from "node:url";
import { planOf } from "./shared/plan.mjs";
import { run } from "./shared/run.mjs";

const [NIGHT, STATION] = ["src/shops/games", "src/shops/stationbig"];
const place = (file, about, names) => ({ from: NIGHT, to: `${NIGHT}/${file}`, about, names });
const floor = (file, about, names) => ({ from: STATION, to: `${STATION}${file}`, about, names });
const opened = (file, name) => ({
  file,
  name,
  why: "It was private, and now another file uses it.",
});

export const PLAN = planOf({
  name: "Q1, places at night and the headquarters",
  moves: [
    place("parts", "How the places in this folder are written, and what they share.", [
      ...["Zones", "Count", "Short", "things", "RARE", "FEW", "SOME"],
      ...["Place", "place", "LOUD", "Style", "all"],
    ]),
    place("played", "The games that every arcade and every casino has at least one of.", [
      ...["PLAYED", "DEALT", "ALONE", "BETS", "one", "more", "first"],
    ]),
    place("arcades", "Arcades, from six cabinets in a black room to a hall full of them.", [
      ...["COINS", "arcade", "ARCADES"],
    ]),
    place("casinos", "Casinos, from a back room below bare lamps to a palace.", [
      ...["CLOTHS", "casino", "SEAT", "CAGE", "CASINOS"],
    ]),
    place("clubs", "Clubs. Everybody in there is an adult and wears clothes.", ["CLUBS"]),
    { from: STATION, to: "src/shops/stationkit", names: ["each"] },
    floor("ground", "Who is on the ground floor of the headquarters, and what they do there.", [
      ...["ARREST", "GROUND"],
    ]),
    floor("first", "Who is one floor up in the headquarters, and what they do there.", ["FIRST"]),
    floor("cellar", "Who is in the cellar of the headquarters, and what they do there.", [
      ...["shooter", "CELLAR"],
    ]),
  ],
  exports: [
    ...["Short", "RARE", "FEW", "SOME", "place", "LOUD", "Style", "all"].map((name) =>
      opened(`${NIGHT}/parts`, name),
    ),
    ...["DEALT", "ALONE", "one", "more", "first"].map((name) => opened(`${NIGHT}/played`, name)),
    opened(`${NIGHT}/arcades`, "ARCADES"),
    opened(`${NIGHT}/casinos`, "CASINOS"),
    opened(`${NIGHT}/clubs`, "CLUBS"),
    opened("src/shops/stationkit", "each"),
    opened(`${STATION}ground`, "GROUND"),
    opened(`${STATION}first`, "FIRST"),
    opened(`${STATION}cellar`, "CELLAR"),
  ],
  edits: [
    {
      file: NIGHT,
      in: "top",
      was: " * Everybody in a club is an adult and wears clothes.\n",
      is: ` * Everybody in a club is an adult and wears clothes.
 *
 * The places are in \`games/\`, a file for each sort. Which shop stands where is a roll over this list in its order: \`kinds.ts\`.\n`,
      why: "The places are no longer in this file.",
    },
    {
      file: `${NIGHT}/played`,
      in: "DEALT",
      was: "see `fill` in `casino.ts`",
      is: "see `fill` in `shops/casino.ts`",
      why: "It is no longer beside that file.",
    },
    {
      file: STATION,
      in: "top",
      was: "/** The headquarters of the police: a ground floor, one above it, and a cellar. The signs are in `stationplans.ts`. */",
      is: `/**
 * The headquarters of the police: a ground floor, one above it, and a cellar. The signs are in \`stationplans.ts\`, and who is there in
 * \`stationbigground.ts\`, \`stationbigfirst.ts\` and \`stationbigcellar.ts\`.
 */`,
      why: "Who is there is no longer in this file.",
    },
    {
      file: "src/shops/stationkit",
      in: "top",
      was: "/** What the signs on the drawing of a police station stand for, what it looks like, and what you find in its racks. */",
      is: `/**
 * What the signs on the drawing of a police station stand for, what it looks like, and what you find in its racks. At the end how more
 * people get the same work.
 */`,
      why: "It got `each`.",
    },
  ],
});

if (process.argv[1] === fileURLToPath(import.meta.url)) await run(PLAN);
